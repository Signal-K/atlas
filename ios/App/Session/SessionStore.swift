import Foundation
import Observation
import AtlasCore
import SwiftUI

@Observable @MainActor
final class SessionStore {
    enum State: Equatable {
        case launching
        case signedOut
        case guest
        case signedIn(email: String)
    }

    enum Mode: String, CaseIterable { case signIn = "Sign in", register = "Create account" }

    private(set) var state: State = .launching
    /// 0 = still sky, 1 = full hyperspace streaks. Driven around sign-in so the same star field
    /// that frames the welcome screen carries the user into Tonight.
    private(set) var warp: Double = 0

    private let service: AuthService
    private var restoreAttempt: UUID?
    private var entitlementCheckedAt: Double?
    private let tokenKey = "pb.token", emailKey = "pb.email", userKey = "pb.uid", entitledKey = "pb.entitled"

    private let entitlementCheckedKey = "pb.entitlementChecked"

    /// Bound the existing cached account entitlement when it cannot be rechecked.
    var offlineSkyPassEligible: Bool {
        guard userID != nil, isEntitled,
              let checked = entitlementCheckedAt else { return false }
        let age = Date().timeIntervalSince1970 - checked
        return age >= 0 && age < 7 * 24 * 60 * 60
    }

    /// The Atlas account id (PocketBase `users` id); nil for guests.
    private(set) var userID: String?
    private(set) var paidEntitled = false
    private var christmasExpiry: Date?
    private var christmasExpiryTask: Task<Void, Never>?
    var isEntitled: Bool {
        paidEntitled || (christmasExpiry.map { $0 > Date() } ?? false)
    }

    /// Temporary access is held only in memory and never stored as paid status.
    /// A foreground or signed-in refresh obtains the independent server expiry.
    func refreshChristmasGrant() async {
        guard let account = userID, let token = bearerToken else { return }
        do {
            var request = URLRequest(url: Config.pocketBaseURL.appending(path: "entitlement/christmas"))
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            let (data, response) = try await URLSession.shared.data(for: request)
            guard userID == account, bearerToken == token,
                  (response as? HTTPURLResponse)?.statusCode == 200 else { return }
            struct Reply: Decodable { let expiresAt: String? }
            let reply = try JSONDecoder().decode(Reply.self, from: data)
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            let expiry = reply.expiresAt.flatMap { formatter.date(from: $0) }
            christmasExpiryTask?.cancel()
            christmasExpiry = expiry.flatMap { $0 > Date() ? $0 : nil }
            if let expiry = christmasExpiry {
                christmasExpiryTask = Task { [weak self] in
                    try? await Task.sleep(for: .seconds(max(0, expiry.timeIntervalSinceNow)))
                    guard !Task.isCancelled else { return }
                    self?.christmasExpiry = nil
                }
            }
        } catch { /* Do not extend an existing server-verified expiry. */ }
    }

    init(service: AuthService) { self.service = service }

    var email: String? { if case .signedIn(let e) = state { e } else { nil } }

    /// Resume a stored session. A rejected token returns to the welcome screen; a network failure
    /// keeps the user signed in so Tonight still opens on a plane.
    func restore() async {
        guard state == .launching else { return }
        // `-AtlasGuest`: skip the welcome screen (testing / screenshots).
        if ProcessInfo.processInfo.arguments.contains("-AtlasGuest") { state = .guest; return }
        // `-AtlasFixtureSignedIn`: a signed-in fixture account without the welcome flow.
        if ProcessInfo.processInfo.arguments.contains("-AtlasFixtureSignedIn") {
            userID = "fixture-user"
            Keychain.write("fixture", for: tokenKey)
            state = .signedIn(email: "stargazer@atlas.test")
            return
        }
        guard let token = Keychain.read(tokenKey) else { state = .signedOut; return }
        let cachedEmail = Keychain.read(emailKey) ?? ""
        // Offline launches keep what the account last said, so a paid user isn't locked out on a plane.
        userID = Keychain.read(userKey)
        paidEntitled = userID != nil && Keychain.read(entitledKey) == "1"
        entitlementCheckedAt = Keychain.read(entitlementCheckedKey).flatMap { Double($0) }
        service.useToken(token)
        state = .signedIn(email: cachedEmail)
        let attempt = UUID()
        restoreAttempt = attempt
        defer { if restoreAttempt == attempt { restoreAttempt = nil } }

        do {
            let id = try await service.restore(token: token)
            guard restoreAttempt == attempt, Keychain.read(tokenKey) == token else { return }
            persist(id)
            state = .signedIn(email: id.email)
        } catch AuthFailure.expired {
            guard restoreAttempt == attempt, Keychain.read(tokenKey) == token else { return }
            signOut()
        } catch {
            // The cached session is already on screen. Temporary errors do not sign it out.
        }
    }

    func authenticate(mode: Mode, email: String, password: String) async throws {
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let id = mode == .signIn
            ? try await service.signIn(email: address, password: password)
            : try await service.register(email: address, password: password)
        persist(id)
        await enter(.signedIn(email: id.email))
    }

    func continueAsGuest() async { await enter(.guest) }

    func signOut() {
        restoreAttempt = nil
        clearStored()
        service.useToken(nil)
        userID = nil
        paidEntitled = false
        christmasExpiryTask?.cancel()
        christmasExpiry = nil
        entitlementCheckedAt = nil
        state = .signedOut
    }

    /// Deletes the account on the server, then forgets everything on this device. Throws (and keeps
    /// the session) if the server refuses, so a failed deletion is never reported as done.
    func deleteAccount() async throws {
        guard let id = userID, let token = Keychain.read(tokenKey) else { throw AuthFailure.expired }
        try await service.deleteAccount(userID: id, token: token)
        signOut()
    }

    /// Accelerate the stars, swap the screen at peak speed, then settle into the new one.
    private func enter(_ next: State) async {
        withAnimation(.easeIn(duration: 0.7)) { warp = 1 }
        try? await Task.sleep(for: .milliseconds(700))
        withAnimation(.smooth(duration: 0.5)) { state = next }
        withAnimation(.easeOut(duration: 1.6)) { warp = 0 }
    }

    private func persist(_ id: AuthIdentity) {
        service.useToken(id.token)
        Keychain.write(id.token, for: tokenKey)
        Keychain.write(id.email, for: emailKey)
        Keychain.write(id.userID, for: userKey)
        Keychain.write(id.entitled ? "1" : "0", for: entitledKey)
        userID = id.userID
        paidEntitled = id.entitled
        recordEntitlementCheck()
    }

    private func recordEntitlementCheck() {
        let checked = Date().timeIntervalSince1970
        entitlementCheckedAt = checked
        Keychain.write(String(checked), for: entitlementCheckedKey)
    }

    private func clearStored() {
        for key in [tokenKey, emailKey, userKey, entitledKey, entitlementCheckedKey] { Keychain.delete(key) }
    }
}

extension SessionStore: SkyPassAccount {
    /// Read fresh each time: `restore()` rotates the token.
    var bearerToken: String? { Keychain.read(tokenKey) }

    func markEntitled() {
        paidEntitled = true
        Keychain.write("1", for: entitledKey)
        recordEntitlementCheck()
    }
}
