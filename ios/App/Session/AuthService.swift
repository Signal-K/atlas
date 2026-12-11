import AtlasCore
import Foundation

struct AuthIdentity: Equatable, Sendable {
    let userID: String
    let email: String
    let token: String
    /// `users.entitled` on the shared Atlas account: true for Sky Pass bought through any
    /// processor (Apple on iOS, Polar on web), so a web purchase unlocks the app and vice versa.
    var entitled = false
}

protocol AuthService: Sendable {
    func signIn(email: String, password: String) async throws -> AuthIdentity
    func register(email: String, password: String) async throws -> AuthIdentity
    /// Validates a stored token; throws `AuthFailure.expired` when it is no longer good.
    func restore(token: String) async throws -> AuthIdentity
    func useToken(_ token: String?)
    /// Permanently deletes the signed-in account (App Store guideline 5.1.1(v)).
    func deleteAccount(userID: String, token: String) async throws
}

extension AuthService {
    func useToken(_ token: String?) {}
}

/// User-facing auth failures. Everything shown on the welcome screen comes through here.
enum AuthFailure: LocalizedError, Equatable {
    case badCredentials, invalidDetails, expired, offline

    var errorDescription: String? {
        switch self {
        case .badCredentials: "That email and password don't match."
        case .invalidDetails: "Use a valid email and a password of at least 8 characters, or sign in if you already have an account."
        case .expired: "Your session ended. Sign in again."
        case .offline: "Can't reach Atlas right now. Check your connection."
        }
    }

    static func map(_ error: Error) -> AuthFailure {
        if let pb = error as? PocketBaseError, case .http(let status) = pb {
            switch status {
            case 400: return .badCredentials
            case 401, 403: return .expired
            default: return .offline
            }
        }
        return .offline
    }
}

struct LiveAuthService: AuthService {
    let client: PocketBaseClient

    func signIn(email: String, password: String) async throws -> AuthIdentity {
        do { return try identity(from: try await client.authWithPassword(identity: email, password: password)) }
        catch { throw AuthFailure.map(error) }
    }

    func register(email: String, password: String) async throws -> AuthIdentity {
        do { return try identity(from: try await client.register(email: email, password: password)) }
        catch let error as PocketBaseError {
            if case .http(400) = error { throw AuthFailure.invalidDetails }
            throw AuthFailure.map(error)
        } catch { throw AuthFailure.map(error) }
    }

    func restore(token: String) async throws -> AuthIdentity {
        // Do not mutate the shared client's credentials while an old restore is in flight.
        let validator = PocketBaseClient(baseURL: client.baseURL)
        validator.token = token
        do {
            let record = try await validator.authRefresh()
            guard let refreshed = validator.token else { throw AuthFailure.expired }
            return identity(from: record, token: refreshed)
        } catch let error as AuthFailure { throw error }
        catch { throw AuthFailure.map(error) }
    }

    func useToken(_ token: String?) { client.token = token }

    func deleteAccount(userID: String, token: String) async throws {
        client.token = token
        do { try await client.delete(collection: "users", id: userID) }
        catch { throw AuthFailure.map(error) }
        client.token = nil
    }

    private func identity(from record: PocketBaseRecord) throws -> AuthIdentity {
        guard let token = client.token else { throw AuthFailure.expired }
        return identity(from: record, token: token)
    }

    private func identity(from record: PocketBaseRecord, token: String) -> AuthIdentity {
        AuthIdentity(
            userID: record.id, email: record.fields["email"]?.stringValue ?? "", token: token,
            entitled: record.fields["entitled"]?.boolValue ?? false)
    }
}

/// `-AtlasFixtureAuth`: no backend. Passwords under 8 characters fail validation, "wrong" fails
/// sign-in, and emails containing "taken" can't be registered, so every error path is reachable.
struct FixtureAuthService: AuthService {
    static func fromLaunchArguments(_ args: [String] = ProcessInfo.processInfo.arguments) -> FixtureAuthService? {
        args.contains("-AtlasFixtureAuth") ? FixtureAuthService() : nil
    }

    func signIn(email: String, password: String) async throws -> AuthIdentity {
        try await Task.sleep(for: .milliseconds(700))
        guard password != "wrong" else { throw AuthFailure.badCredentials }
        return AuthIdentity(userID: "fixture-user", email: email, token: "fixture")
    }

    func register(email: String, password: String) async throws -> AuthIdentity {
        try await Task.sleep(for: .milliseconds(700))
        guard password.count >= 8, !email.contains("taken") else { throw AuthFailure.invalidDetails }
        return AuthIdentity(userID: "fixture-user", email: email, token: "fixture")
    }

    func restore(token: String) async throws -> AuthIdentity { AuthIdentity(userID: "fixture-user", email: "stored@atlas.test", token: token) }

    func deleteAccount(userID: String, token: String) async throws { try await Task.sleep(for: .milliseconds(700)) }
}
