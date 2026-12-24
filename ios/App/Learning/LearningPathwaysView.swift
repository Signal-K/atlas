import AtlasCore
import SwiftUI

enum LearningExperience: String, CaseIterable, Identifiable, Equatable, Hashable, Sendable {
    case new
    case someNights
    case regular

    var id: String { rawValue }
    var title: String {
        switch self {
        case .new: "I’m new to this"
        case .someNights: "I’ve been out a few times"
        case .regular: "I observe regularly"
        }
    }
    var detail: String {
        switch self {
        case .new: "Start with simple, easy-to-find objects."
        case .someNights: "Build confidence and learn what to look for."
        case .regular: "Spend more time on detail and technique."
        }
    }
}

enum LearningInterest: String, CaseIterable, Identifiable, Equatable, Hashable, Sendable {
    case moon, planets, meteors, constellations, deepSky, satellites

    var id: String { rawValue }
    var title: String {
        switch self {
        case .moon: "The Moon"
        case .planets: "Planets"
        case .meteors: "Meteors"
        case .constellations: "Constellations and stars"
        case .deepSky: "Nebulae and galaxies"
        case .satellites: "Satellites"
        }
    }
    var detail: String {
        switch self {
        case .moon: "Phases, craters and lunar events"
        case .planets: "Bright worlds and close approaches"
        case .meteors: "Meteor showers and dark-sky watching"
        case .constellations: "Star patterns and navigation"
        case .deepSky: "Clusters, nebulae and galaxies"
        case .satellites: "ISS passes and satellites"
        }
    }
    var symbol: String {
        switch self {
        case .moon: "moon"
        case .planets: "globe.americas"
        case .meteors: "sparkles"
        case .constellations: "star"
        case .deepSky: "binoculars"
        case .satellites: "antenna.radiowaves.left.and.right"
        }
    }
}

enum LearningAction {
    case tonight, dictionary, capture
}

struct LearningTask: Identifiable {
    let id: String
    let date: Date?
    let title: String
    let detail: String
    let symbol: String
    let cloudCoverPct: Double?
    let precipitationPct: Double?
    let action: LearningAction
    let actionTitle: String
}

enum LearningPathwayPlanner {
    static func build(forecast: ViewingForecast?, equipment: Equipment, experience: LearningExperience,
                      interests: [LearningInterest], now: Date, timeZone: TimeZone) -> [LearningTask] {
        let interests = interests.isEmpty ? [.moon] : interests
        let nights = Array((forecast?.nights ?? []).prefix(7))
        guard !nights.isEmpty else {
            let interest = interests[0]
            return [LearningTask(id: "forecast-unavailable-\(interest.rawValue)", date: nil,
                                 title: "Start with \(interest.title.lowercased())", detail: "The weekly forecast isn’t available yet. Open Tonight to see current conditions and choose a comfortable first look.",
                                 symbol: interest.symbol, cloudCoverPct: nil, precipitationPct: nil, action: .tonight, actionTitle: "Open Tonight")]
        }

        let dated = nights.compactMap { night -> (NightAdvisory, Date)? in
            guard let date = date(for: night.date, timeZone: timeZone) else { return nil }
            return (night, date)
        }
        guard !dated.isEmpty else { return [] }

        let prepNight = dated.first(where: { $0.0.cloudCoverPct >= 60 || $0.0.precipitationChancePct >= 45 }) ?? dated[0]
        let prepInterest = interests[0]
        var tasks = [LearningTask(
            id: "prepare-\(prepNight.0.date)-\(prepInterest.rawValue)", date: prepNight.1,
            title: "Get ready for \(prepInterest.title.lowercased())",
            detail: prepDetail(interest: prepInterest, equipment: equipment),
            symbol: prepInterest.symbol, cloudCoverPct: prepNight.0.cloudCoverPct,
            precipitationPct: prepNight.0.precipitationChancePct, action: .dictionary, actionTitle: "Browse sky dictionary")]

        let clearer = dated.filter { $0.0.cloudCoverPct < 65 && $0.0.precipitationChancePct < 45 }
            .sorted { score($0.0) < score($1.0) }
        for (index, night) in clearer.prefix(2).enumerated() {
            let interest = interests[index % interests.count]
            tasks.append(LearningTask(
                id: "observe-\(night.0.date)-\(interest.rawValue)", date: night.1,
                title: "Observe \(interest.title.lowercased())",
                detail: observingDetail(interest: interest, equipment: equipment, experience: experience),
                symbol: interest.symbol, cloudCoverPct: night.0.cloudCoverPct,
                precipitationPct: night.0.precipitationChancePct,
                action: interest == .moon || interest == .planets ? .capture : .tonight,
                actionTitle: interest == .moon || interest == .planets ? "Open Capture" : "Open Tonight"))
        }

        if clearer.isEmpty {
            let second = dated.sorted { score($0.0) > score($1.0) }.dropFirst().first ?? dated[0]
            let interest = interests[min(1, interests.count - 1)]
            tasks.append(LearningTask(
                id: "practice-\(second.0.date)-\(interest.rawValue)", date: second.1,
                title: "Practice indoors: \(interest.title.lowercased())",
                detail: "Clouds or rain make this a good night to learn the pattern and plan what you’ll look for when the sky clears.",
                symbol: interest.symbol, cloudCoverPct: second.0.cloudCoverPct,
                precipitationPct: second.0.precipitationChancePct, action: .dictionary, actionTitle: "Browse sky dictionary"))
        }
        return tasks.sorted { ($0.date ?? now) < ($1.date ?? now) }
    }

    private static func score(_ night: NightAdvisory) -> Double {
        night.cloudCoverPct * 0.7 + night.precipitationChancePct * 0.3
    }

    private static func date(for key: String, timeZone: TimeZone) -> Date? {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.date(from: key)
    }

    private static func prepDetail(interest: LearningInterest, equipment: Equipment) -> String {
        switch interest {
        case .moon: "Check your \(equipment.label.lowercased()), then learn which lunar features are easiest to spot."
        case .planets: "Get your \(equipment.label.lowercased()) ready and learn where the bright planets are this week."
        case .meteors: "Choose a darker place, check the shower timing and plan a comfortable 20-minute watch."
        case .constellations: "Pick one star pattern to learn, then find it on the Sky chart."
        case .deepSky: "Choose a bright cluster or nebula suited to your \(equipment.label.lowercased())."
        case .satellites: "Check pass times and choose a spot with a wide, unobstructed view."
        }
    }

    private static func observingDetail(interest: LearningInterest, equipment: Equipment, experience: LearningExperience) -> String {
        let time = experience == .new ? "10 minutes" : experience == .someNights ? "20 minutes" : "30 minutes"
        return switch interest {
        case .moon: "Spend \(time) finding a crater or bright feature with your \(equipment.label.lowercased())."
        case .planets: "Use Tonight to find a bright planet, then notice its colour and steady light."
        case .meteors: "Let your eyes adapt, look away from bright lights and watch a broad patch of sky for \(time)."
        case .constellations: "Find the pattern from Tonight, then use its brightest star to orient yourself."
        case .deepSky: "Try a bright target with your \(equipment.label.lowercased()); use averted vision for a faint glow."
        case .satellites: "Watch the predicted pass and distinguish the moving satellite from fixed stars."
        }
    }
}

struct LearningPathwaysView: View {
    let session: SessionStore
    let settings: AppSettings
    let tonight: TonightModel
    let router: NotificationRouter
    let open: (LearningAction) -> Void

    @State private var tasks: [LearningTask] = []
    @State private var isLoading = true
    @State private var completed = Set<String>()

    private var timeZone: TimeZone { tonight.place?.timeZone ?? .current }
    private var profileKey: String {
        let weather = (tonight.forecast?.nights ?? []).map { "\($0.date):\($0.cloudCoverPct):\($0.precipitationChancePct)" }.joined(separator: ",")
        return "\(session.userID ?? "guest")-\(settings.equipment?.rawValue ?? "phone")-\(settings.learningExperience?.rawValue ?? "new")-\(settings.learningInterests.map(\.rawValue).joined(separator: ","))-\(weather)-\(timeZone.identifier)"
    }
    private var progressKey: String { "atlas.learning.completed.\(session.userID ?? "guest")" }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    AtlasPageHeader(
                        title: settings.learningExperience == .new ? "Your first week under the sky" : "A week made for your sky",
                        eyebrow: "This week’s pathway",
                        subtitle: "Built around your interests, your \((settings.equipment ?? .phone).label.lowercased()), and the nights that look clearest."
                    )

                    ChristmasChallengeCard(session: session).id(session.userID)

                    if isLoading {
                        ProgressView("Reading this week’s forecast…").frame(maxWidth: .infinity, minHeight: 100)
                    } else {
                        HStack {
                            Label("\(completed.intersection(Set(tasks.map(\.id))).count) of \(tasks.count) done", systemImage: "checkmark.circle")
                            Spacer()
                            if tonight.forecast?.nights.isEmpty == false {
                                Text("\(min(tonight.forecast?.nights.count ?? 0, 7))-night forecast").foregroundStyle(Brand.muted)
                            }
                        }
                        .font(.system(size: 14, weight: .medium)).foregroundStyle(Brand.ink)

                        ForEach(tasks) { task in
                            LearningTaskCard(task: task, timeZone: timeZone, isDone: completed.contains(task.id),
                                             markDone: { toggle(task) }, open: { open(task.action) })
                        }
                    }
                }
                .padding(.horizontal, 16).padding(.bottom, 28)
                .frame(maxWidth: 640).frame(maxWidth: .infinity)
            }
            .background(Brand.bg.ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .task(id: profileKey) {
                isLoading = true
                completed = Set(UserDefaults.standard.stringArray(forKey: progressKey) ?? [])
                tasks = LearningPathwayPlanner.build(forecast: tonight.forecast, equipment: settings.equipment ?? .phone,
                                                     experience: settings.learningExperience ?? .new,
                                                     interests: settings.learningInterests, now: Date(), timeZone: timeZone)
                isLoading = false
            }
            .task { _ = router.consumePendingChallengeRoute() }
        }
    }

    private func toggle(_ task: LearningTask) {
        if completed.contains(task.id) { completed.remove(task.id) } else { completed.insert(task.id) }
        UserDefaults.standard.set(Array(completed), forKey: progressKey)
    }
}

private struct LearningTaskCard: View {
    let task: LearningTask
    let timeZone: TimeZone
    let isDone: Bool
    let markDone: () -> Void
    let open: () -> Void

    private var dayLabel: String {
        guard let date = task.date else { return "Forecast pending" }
        return date.formatted(Date.FormatStyle(date: .complete, time: .omitted, timeZone: timeZone))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: task.symbol).font(.system(size: 18, weight: .medium)).foregroundStyle(Brand.violet)
                    .frame(width: 42, height: 42).background(Brand.violetWash, in: RoundedRectangle(cornerRadius: 13))
                VStack(alignment: .leading, spacing: 4) {
                    Text(dayLabel.uppercased()).font(.system(size: 11, weight: .semibold)).tracking(1).foregroundStyle(Brand.muted)
                    Text(task.title).font(.serif(20)).foregroundStyle(Brand.ink)
                }
                Spacer(minLength: 0)
                Button(action: markDone) {
                    Image(systemName: isDone ? "checkmark.circle.fill" : "circle")
                        .font(.system(size: 23)).foregroundStyle(isDone ? Brand.green : Brand.line2)
                }
                .accessibilityLabel(isDone ? "Mark task incomplete" : "Mark task complete")
            }
            Text(task.detail).font(.system(size: 14)).foregroundStyle(Brand.muted).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 12) {
                if let cloud = task.cloudCoverPct { Label("\(Int(cloud.rounded()))% cloud", systemImage: cloud < 35 ? "moon.stars" : "cloud") }
                if let rain = task.precipitationPct, rain >= 15 { Label("\(Int(rain.rounded()))% rain", systemImage: "drop") }
                Spacer(minLength: 0)
                Button(task.actionTitle, action: open).font(.system(size: 14, weight: .semibold)).tint(Brand.violet)
            }
            .font(.system(size: 13, weight: .medium)).foregroundStyle(Brand.muted)
        }
        .padding(15).brandCard(accent: isDone ? Brand.green.opacity(0.65) : Brand.violet.opacity(0.4))
    }
}

private struct ChristmasChallengeState: Decodable {
    struct Activity: Decodable, Identifiable { let id: String; let title: String; let detail: String }
    let start: String
    let end: String
    let now: String
    let tasks: [Activity]
    let completed: [String]
    let candidate: Bool
    let grantExpiresAt: String?

    var isOpen: Bool { now >= start && now < end }
    var dates: String {
        let parser = ISO8601DateFormatter()
        parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let first = parser.date(from: start), let last = parser.date(from: end) else { return "25 December – 1 January (UTC)" }
        return "\(first.formatted(date: .abbreviated, time: .shortened)) – \(last.formatted(date: .abbreviated, time: .shortened))"
    }
}

private struct ChristmasChallengeCard: View {
    let session: SessionStore
    @State private var progress: ChristmasChallengeState?
    @State private var selected: String?
    @State private var note = ""
    @State private var confirmed = false
    @State private var busy = false
    @State private var error: String?
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Seven Christmas skies").font(.serif(23)).foregroundStyle(Brand.ink)
            Text("Seven activities, any order. Wait for clear skies rather than guessing. Progress is saved to your Atlas account.")
                .font(.system(size: 14)).foregroundStyle(Brand.muted)
            if let progress {
                Text("\(progress.completed.count)/7 complete · \(progress.dates)").font(.system(size: 13)).foregroundStyle(Brand.muted)
                if progress.candidate {
                    Text(progress.grantExpiresAt == nil ? "First finisher recorded; reward fulfillment is pending review." : "Your complimentary SkyPass week is active.").font(.system(size: 14)).foregroundStyle(Brand.ink)
                }
                ForEach(progress.tasks) { activity in
                    VStack(alignment: .leading, spacing: 8) {
                        Label(activity.title, systemImage: progress.completed.contains(activity.id) ? "checkmark.circle.fill" : "circle").foregroundStyle(Brand.ink)
                        Text(activity.detail).font(.system(size: 14)).foregroundStyle(Brand.muted)
                        if progress.isOpen && !progress.completed.contains(activity.id) {
                            Button("Record activity") { selected = activity.id; note = ""; confirmed = false }
                                .disabled(busy).tint(Brand.violet)
                        }
                        if selected == activity.id {
                            TextField("What did you actually observe or save?", text: $note, axis: .vertical)
                                .textFieldStyle(.roundedBorder).lineLimit(2...5)
                            Toggle("I actually completed this activity.", isOn: $confirmed).font(.system(size: 13))
                            Button("Save to challenge journal") {
                                Task { await request(task: activity.id) }
                            }.disabled(busy || !confirmed || note.trimmingCharacters(in: .whitespacesAndNewlines).count < 10 || note.count > 1000)
                        }
                    }
                    Divider()
                }
                if !progress.isOpen { Text("Activities can only be recorded during the challenge window.").font(.footnote) }
            }
            if let error { Text(error).font(.footnote).foregroundStyle(Brand.muted) }
            if session.userID == nil { Text("Sign in to join the challenge.").font(.footnote) }
            if busy { ProgressView() }
        }
        .padding(15).brandCard(accent: Brand.violet.opacity(0.4))
        .task(id: session.userID) { await request() }
        .onChange(of: scenePhase) { _, phase in if phase == .active { Task { await request() } } }
    }

    @MainActor private func request(task: String = "") async {
        guard !busy, let token = session.bearerToken, let user = session.userID else { return }
        busy = true
        defer { busy = false }
        error = nil
        do {
            var req = URLRequest(url: Config.pocketBaseURL.appending(path: "challenge/christmas-2026-seven"))
            req.httpMethod = "POST"
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: ["task": task, "note": note, "attested": confirmed])
            let (data, response) = try await URLSession.shared.data(for: req)
            guard session.userID == user else { return }
            guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
                error = "Couldn’t load or save challenge progress. Try again online."; return
            }
            progress = try JSONDecoder().decode(ChristmasChallengeState.self, from: data)
            if !task.isEmpty { selected = nil; note = ""; confirmed = false; await session.refreshChristmasGrant() }
        } catch {
            if session.userID == user { self.error = "Couldn’t reach Atlas. Try again online." }
        }
    }
}
