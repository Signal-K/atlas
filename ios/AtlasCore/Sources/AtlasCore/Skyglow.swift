import Foundation

public struct SkyglowReading: Decodable, Sendable {
    public struct Dataset: Decodable, Sendable {
        public let id: String
        public let year: Int
        public let month: Int
        public let fallbackUsed: Bool
        public let fallbackFrom: String?
        public let fallbackReason: String?
    }
    public struct Quality: Decodable, Sendable {
        public let status: String
        public let method: String
        public let coverageVerified: Bool
        public let flags: [String]
    }
    public let sqm: Double?
    public let bortleClass: Int?
    public let dataset: Dataset
    public let quality: Quality

    public var isReliable: Bool {
        guard let sqm, let bortleClass, sqm.isFinite, sqm > 0, sqm <= 30,
              (1...9).contains(bortleClass), (1...12).contains(dataset.month) else { return false }
        let statuses = ([quality.status] + quality.flags).joined(separator: " ").lowercased()
        return statuses.range(of: "zero|missing|invalid|no[_ -]?data|unavailable", options: .regularExpression) == nil
    }
    public var label: String {
        guard isReliable, let bortleClass else { return "Unavailable" }
        return bortleClass >= 6 ? "Bright city sky" : bortleClass <= 3 ? "Darker sky" : "Some skyglow"
    }
    public var advice: String {
        guard isReliable, let bortleClass else { return "No reliable estimate available." }
        if bortleClass >= 6 { return "On a clear night, start with the Moon or bright planets." }
        if bortleClass <= 3 { return "If the sky is clear and the Moon is dim, try fainter objects." }
        return "Start with bright objects away from streetlights."
    }
}
public enum SkyglowError: Error, Equatable { case unavailable, limited }

public struct SkyglowClient: Sendable {
    public let baseURL: URL
    private let session: URLSession
    public init(baseURL: URL, session: URLSession = .shared) { self.baseURL = baseURL; self.session = session }
    public func reading(latitude: Double, longitude: Double) async throws -> SkyglowReading {
        guard latitude.isFinite, longitude.isFinite, abs(latitude) <= 90, abs(longitude) <= 180,
              var components = URLComponents(url: baseURL.appendingPathComponent("api/atlas/v1/light-pollution"), resolvingAgainstBaseURL: false)
        else { throw SkyglowError.unavailable }
        components.queryItems = [.init(name: "lat", value: String(latitude)), .init(name: "lng", value: String(longitude))]
        guard let url = components.url else { throw SkyglowError.unavailable }
        var req = URLRequest(url: url, timeoutInterval: 9)
        req.httpShouldHandleCookies = false
        let (data, response) = try await session.data(for: req)
        guard let status = (response as? HTTPURLResponse)?.statusCode else { throw SkyglowError.unavailable }
        if status == 429 { throw SkyglowError.limited }
        guard status == 200 else { throw SkyglowError.unavailable }
        return try JSONDecoder().decode(SkyglowReading.self, from: data)
    }
}
