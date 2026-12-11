import Foundation

/// Stores only stable catalog IDs. Guest and account selections are device-local and separate.
public struct SavedCatalogTargets {
    private let defaults: UserDefaults

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    public func ids(for accountID: String?) -> [String] {
        defaults.stringArray(forKey: key(for: accountID)) ?? []
    }

    public func setSaved(_ saved: Bool, id: String, accountID: String?) {
        var ids = ids(for: accountID).filter { $0 != id }
        if saved { ids.insert(id, at: 0) }
        defaults.set(ids, forKey: key(for: accountID))
    }

    private func key(for accountID: String?) -> String {
        "atlas.savedCatalogTargets.v1." + (accountID.map { "account.\($0)" } ?? "guest")
    }
}

/// An immutable add/remove in the existing owner-only atlas_workspace_state collection.
public struct CatalogTargetOperation: Codable, Equatable, Sendable {
    public static let prefix = "saved-target-op:"
    public let key: String
    public let value: Bool
    public let client_updated_at: String

    public init(key: String, value: Bool, clientUpdatedAt: String) {
        self.key = key
        self.value = value
        self.client_updated_at = clientUpdatedAt
    }

    public var id: String? {
        let parts = key.split(separator: ":", omittingEmptySubsequences: false)
        guard key.hasPrefix(Self.prefix), parts.count == 3, !parts[2].isEmpty else { return nil }
        let id = String(parts[1])
        return Self.validID(id) ? id : nil
    }

    public static func validID(_ id: String) -> Bool {
        id.range(of: "^[A-Za-z0-9][A-Za-z0-9_-]{0,64}$", options: .regularExpression) != nil
    }

    public func wins(over older: Self?) -> Bool {
        guard let older else { return true }
        if client_updated_at == older.client_updated_at { return key > older.key }
        return client_updated_at > older.client_updated_at
    }

    public var timestamp: Date? { Self.formatter().date(from: client_updated_at) }

    public static func stamp(_ date: Date) -> String { formatter().string(from: date) }

    private static func formatter() -> ISO8601DateFormatter {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }
}

public struct CatalogTargetSyncState: Codable, Equatable {
    public var latest: [String: CatalogTargetOperation] = [:]
    public var pending: [String: CatalogTargetOperation] = [:]

    public init(legacy: [String]) {
        for (index, id) in legacy.enumerated() where CatalogTargetOperation.validID(id) {
            let stamp = CatalogTargetOperation.stamp(Date(timeIntervalSince1970: Double(legacy.count - index) / 1000))
            let operation = CatalogTargetOperation(key: CatalogTargetOperation.prefix + id + ":legacy",
                                                   value: true, clientUpdatedAt: stamp)
            pending[id] = operation
            merge([operation])
        }
    }

    public var ids: [String] {
        latest.values.filter(\.value).sorted { $0.wins(over: $1) }.compactMap(\.id)
    }

    public mutating func merge(_ changes: [CatalogTargetOperation]) {
        for operation in changes {
            guard let id = operation.id, operation.wins(over: latest[id]) else { continue }
            latest[id] = operation
        }
    }

    public mutating func edit(id: String, saved: Bool, now: Date = Date()) {
        guard CatalogTargetOperation.validID(id) else { return }
        let afterPrior = latest[id]?.timestamp?.addingTimeInterval(0.002) ?? now
        let operation = CatalogTargetOperation(
            key: CatalogTargetOperation.prefix + id + ":" + UUID().uuidString.lowercased(),
            value: saved, clientUpdatedAt: CatalogTargetOperation.stamp(max(now, afterPrior)))
        pending[id] = operation
        merge([operation])
    }

    public mutating func acknowledge(id: String, key: String) {
        if pending[id]?.key == key { pending[id] = nil }
    }
}

extension SavedCatalogTargets {
    public func syncState(accountID: String) -> CatalogTargetSyncState {
        if let data = defaults.data(forKey: syncKey(accountID)),
           let state = try? JSONDecoder().decode(CatalogTargetSyncState.self, from: data) { return state }
        return CatalogTargetSyncState(legacy: ids(for: accountID))
    }

    public func saveSyncState(_ state: CatalogTargetSyncState, accountID: String) {
        if let data = try? JSONEncoder().encode(state) { defaults.set(data, forKey: syncKey(accountID)) }
    }

    private func syncKey(_ id: String) -> String { "atlas.savedCatalogSync.v1." + id }
}

extension PocketBaseClient {
    public func catalogTargetOperations(accountID: String) async throws -> [CatalogTargetOperation] {
        guard CatalogTargetOperation.validID(accountID) else { return [] }
        let filter = "user = \"\(accountID)\" && key ~ \"\(CatalogTargetOperation.prefix)\""
        var operations: [CatalogTargetOperation] = []
        var page = 1
        while true {
            let batch = try await list(collection: "atlas_workspace_state", page: page, perPage: 100, filter: filter)
            operations += batch.items.compactMap { record in
                guard let key = record.fields["key"]?.stringValue,
                      let value = record.fields["value"]?.boolValue,
                      let stamp = record.fields["client_updated_at"]?.stringValue else { return nil }
                let operation = CatalogTargetOperation(key: key, value: value, clientUpdatedAt: stamp)
                return operation.id == nil || operation.timestamp == nil ? nil : operation
            }
            if batch.items.isEmpty || page * batch.perPage >= batch.totalItems { break }
            page += 1
        }
        return operations
    }

    public func putCatalogTargetOperation(_ operation: CatalogTargetOperation, accountID: String) async throws {
        guard CatalogTargetOperation.validID(accountID), operation.id != nil,
              operation.key.range(of: "^[A-Za-z0-9:_-]+$", options: .regularExpression) != nil
        else { throw PocketBaseError.invalidURL }
        struct Record: Encodable {
            let user: String
            let key: String
            let value: Bool
            let client_updated_at: String
        }

        do {
            _ = try await create(collection: "atlas_workspace_state", body: Record(
                user: accountID, key: operation.key, value: operation.value, client_updated_at: operation.client_updated_at))
        } catch {
            let filter = "user = \"\(accountID)\" && key = \"\(operation.key)\""
            guard let existing = try? await list(collection: "atlas_workspace_state", perPage: 1, filter: filter),
                  existing.items.first?.fields["value"]?.boolValue == operation.value else { throw error }
        }
    }
}
