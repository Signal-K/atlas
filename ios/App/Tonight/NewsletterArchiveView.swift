import Foundation
import SwiftUI

private struct NewsletterArchive: Decodable {
    let version: Int
    let issues: [NewsletterIssue]
}

private struct NewsletterIssue: Decodable, Identifiable {
    let slug: String
    let number: Int
    let title: String
    let period: String
    let published: String
    let summary: String
    let sections: [NewsletterSection]
    var id: String { slug }
    var issueLine: String { "Issue \(String(format: "%02d", number)) · \(period)" }
}

private struct NewsletterSection: Decodable, Identifiable {
    let id: String
    let title: String
    let paragraphs: [String]
    let links: [Reference]
    let forecast: [[String]]?

    struct Reference: Decodable {
        let label: String
        let url: String
        var safeURL: URL? {
            guard let parsed = URL(string: url), parsed.scheme == "https", parsed.host != nil,
                  parsed.user == nil, parsed.password == nil else { return nil }
            return parsed
        }
    }
}

struct NewsletterPreferences: Decodable, Sendable {
    struct Alert: Decodable, Identifiable, Sendable {
        let slug: String
        let title: String
        var id: String { slug }
    }

    let revision: Int
    let inApp: Bool
    let emailChoice: String
    let emailState: String
    let verifiedEmail: Bool
    let unread: [Alert]

    var emailStatus: String {
        if !verifiedEmail || emailState == "verification_required" { return "Verify your account email or choose again for your new address." }
        switch emailState {
        case "pending": return "Email choice saved. Waiting for Resend to sync."
        case "suppressed": return "Your email provider preference blocks delivery. Atlas hasn’t overridden it."
        case "error": return "Email choice saved, but it hasn’t synced to Resend."
        case "synced": return emailChoice == "on" ? "Subscribed to Atlas Week Ahead." : "Unsubscribed from Atlas Week Ahead."
        default: return "Existing email subscriptions are unchanged until you make a choice."
        }
    }

    @MainActor static func request(token: String, route: String = "preferences", body: [String: Any]? = nil) async throws -> Self {
        var request = URLRequest(url: Config.pocketBaseURL.appendingPathComponent("atlas").appendingPathComponent("newsletter").appendingPathComponent(route))
        request.setValue(token, forHTTPHeaderField: "Authorization")
        if let body {
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }
        return try JSONDecoder().decode(Self.self, from: data)
    }
}

/// The web app reads the same versioned, public editorial file. Never attach account credentials.
struct NewsletterArchiveView: View {
    let session: SessionStore
    @Binding var preferences: NewsletterPreferences?
    @State private var preferenceError: String?
    @State private var savingPreferences = false
    @Environment(\.dismiss) private var dismiss
    @State private var issues: [NewsletterIssue]?
    @State private var failed = false
    @State private var attempt = 0

    var body: some View {
        NavigationStack {
            List {
                if let preferences, !preferences.unread.isEmpty {
                    Section("New issues") {
                        ForEach(preferences.unread) { alert in
                            if let issue = issues?.first(where: { $0.slug == alert.slug }) {
                                NavigationLink(issue.title) { NewsletterIssueView(issue: issue) }
                            } else {
                                Text(alert.title)
                            }
                            Button("Mark read") { Task { await savePreferences(route: "read", fields: ["slug": alert.slug]) } }
                                .accessibilityLabel("Mark \(alert.title) as read")
                                .disabled(savingPreferences)
                        }
                    }
                }
                Section {
                    DisclosureGroup("Newsletter notifications") { deliverySettings }
                }
                if let issues {
                    if issues.isEmpty {
                        ContentUnavailableView("No issues yet", systemImage: "newspaper")
                    }
                    ForEach(issues) { issue in
                        NavigationLink {
                            NewsletterIssueView(issue: issue)
                        } label: {
                            VStack(alignment: .leading, spacing: 6) {
                                Text(issue.issueLine).font(.caption).foregroundStyle(Brand.muted)
                                Text(issue.title).font(.headline).foregroundStyle(Brand.ink)
                                Text(issue.summary).font(.subheadline).foregroundStyle(Brand.muted)
                            }
                            .padding(.vertical, 6)
                        }
                        .listRowBackground(Brand.surface)
                    }
                } else if failed {
                    ContentUnavailableView {
                        Label("Newsletter unavailable", systemImage: "wifi.slash")
                    } description: {
                        Text("Couldn’t load the issue archive.")
                    } actions: {
                        Button("Try again") {
                            failed = false
                            attempt += 1
                        }
                        .buttonStyle(.bordered)
                    }
                } else {
                    ProgressView("Loading issues…")
                }
            }
            .scrollContentBackground(.hidden)
            .background(Brand.bg)
            .navigationTitle("Atlas Week Ahead")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
            .refreshable { await load(); await refreshPreferences() }
        }
        .task(id: attempt) { await load() }
        .task(id: session.userID) {
            await refreshPreferences()
        }
        .task(id: preferences?.emailState) {
            while !Task.isCancelled && preferences?.emailState == "pending" {
                try? await Task.sleep(for: .seconds(20))
                if !Task.isCancelled { await refreshPreferences() }
            }
        }
    }

    @ViewBuilder
    private var deliverySettings: some View {
        if session.userID == nil {
            Text("Sign in to choose how Atlas tells you about new issues.")
        } else {
            if let preferenceError {
                Text(preferenceError).font(.footnote)
                Button("Reload preferences") { Task { await refreshPreferences() } }
            }
            if let preferences {
                Toggle("In-app notifications", isOn: Binding(
                    get: { preferences.inApp },
                    set: { value in Task { await savePreferences(fields: ["inApp": value]) } }
                ))
                .disabled(savingPreferences)

                Text("New issues appear here and on Tonight, not as device push notifications.").font(.footnote)
                Picker("Email subscription", selection: Binding(
                    get: { preferences.emailChoice },
                    set: { value in
                        guard value == "on" || value == "off" else { return }
                        Task { await savePreferences(fields: ["email": value == "on"]) }
                    }
                )) {
                    if preferences.emailChoice == "unset" { Text("Not chosen here").tag("unset") }
                    Text("Send me each issue").tag("on")
                    Text("Don’t send me issues").tag("off")
                }
                .disabled(savingPreferences || !preferences.verifiedEmail)
                Text(preferences.emailStatus).font(.footnote)
                if preferences.emailState == "error" && preferences.verifiedEmail {
                    Button("Retry email sync") { Task { await savePreferences(fields: ["retryEmail": true]) } }
                        .disabled(savingPreferences)
                }
            } else if preferenceError == nil {
                ProgressView("Loading preferences…")
            }
        }
    }

    private func refreshPreferences() async {
        guard !savingPreferences, let account = session.userID, let token = session.bearerToken else { return }
        do {
            let value = try await NewsletterPreferences.request(token: token)
            guard !Task.isCancelled, !savingPreferences, session.userID == account,
                  value.revision >= (preferences?.revision ?? 0) else { return }
            preferences = value
            preferenceError = nil
        } catch {
            if !Task.isCancelled && session.userID == account {
                preferenceError = "Couldn’t refresh newsletter preferences."
            }
        }
    }

    private func savePreferences(route: String = "preferences", fields: [String: Any]) async {
        guard !savingPreferences, let account = session.userID, let token = session.bearerToken, let preferences else { return }
        savingPreferences = true
        defer { savingPreferences = false }
        var body = fields
        if route == "preferences" { body["revision"] = preferences.revision }
        do {
            let value = try await NewsletterPreferences.request(token: token, route: route, body: body)
            guard session.userID == account else { return }
            self.preferences = value
            preferenceError = nil
        } catch {
            if session.userID == account { preferenceError = "Couldn’t save that change. Reload preferences and try again." }
        }
    }

    private func load() async {
        do {
            let url = URL(string: "https://youratlas.cc/newsletter/archive-v1.json")!
            let config = URLSessionConfiguration.ephemeral
            config.httpShouldSetCookies = false
            config.httpCookieStorage = nil
            config.urlCredentialStorage = nil
            let publisher = URLSession(configuration: config)
            defer { publisher.finishTasksAndInvalidate() }
            let (data, response) = try await publisher.data(from: url)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                  http.url?.scheme == "https", http.url?.host == "youratlas.cc" else {
                throw URLError(.badServerResponse)
            }
            let archive = try JSONDecoder().decode(NewsletterArchive.self, from: data)
            guard archive.version == 1 else { throw URLError(.cannotDecodeContentData) }
            let today = String(ISO8601DateFormatter().string(from: Date()).prefix(10))
            issues = archive.issues.filter { $0.published <= today }.sorted { $0.published > $1.published }
            failed = false
        } catch {
            if !Task.isCancelled { failed = true }
        }
    }
}

private struct NewsletterIssueView: View {
    let issue: NewsletterIssue

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Kicker(text: issue.issueLine)
                    Text(issue.title).font(.serif(32)).accessibilityAddTraits(.isHeader)
                    Text(issue.summary).font(.headline)
                    Text("As published. Check Atlas for current observing conditions.")
                        .font(.footnote).foregroundStyle(Brand.muted)

                    DisclosureGroup("In this issue") {
                        ForEach(issue.sections) { section in
                            Button(section.title) { proxy.scrollTo(section.id, anchor: .top) }
                                .frame(minHeight: 44)
                        }
                    }
                    .tint(Brand.violet)

                    ForEach(issue.sections) { section in
                        VStack(alignment: .leading, spacing: 12) {
                            Divider()
                            Text(section.title).font(.title2.bold()).accessibilityAddTraits(.isHeader)
                            ForEach(section.paragraphs.indices, id: \.self) { index in
                                Text(section.paragraphs[index])
                                    .font(.body)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            if let forecast = section.forecast {
                                ForEach(forecast.indices, id: \.self) { index in
                                    let row = forecast[index]
                                    if row.count == 5 {
                                        VStack(alignment: .leading, spacing: 4) {
                                            Text("\(row[0]) · \(row[4])").font(.headline)
                                            Text("Sunrise / sunset \(row[1]) · Moon \(row[2]) · Cloud \(row[3])")
                                                .font(.subheadline)
                                        }
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                        .padding(10)
                                        .background(Brand.surface, in: RoundedRectangle(cornerRadius: 9))
                                    }
                                }
                            }
                            ForEach(section.links.indices, id: \.self) { index in
                                let link = section.links[index]
                                if let url = link.safeURL {
                                    Link(link.label, destination: url).frame(minHeight: 44)
                                }
                            }
                        }
                        .id(section.id)
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding()
                .frame(maxWidth: .infinity)
            }
            .background(Brand.bg)
        }
        .foregroundStyle(Brand.ink)
        .navigationTitle("Issue \(issue.number)")
        .navigationBarTitleDisplayMode(.inline)
    }
}
