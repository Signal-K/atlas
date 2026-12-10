import AtlasCore
import Foundation
import Observation

enum ForecastFailureReason: String, Sendable {
    case timeout
    case networkError = "network_error"
    case serviceResponse = "service_response"
    case invalidResponse = "invalid_response"
    case unknownError = "unknown_error"
}

/// Builds tonight's photography plan from the three things it needs: where you are, the sky-event
/// calendar (PocketBase) and the cloud forecast (Open-Meteo). Stars, darkness and the Moon are
/// computed on the device, so a failure of either network source degrades the plan rather than
/// blanking it.
@Observable @MainActor
final class TonightModel {
    enum Phase: Equatable { case loading, ready }

    private(set) var phase: Phase = .loading
    private(set) var plan: TonightPlan?
    private(set) var place: Place?
    /// Later relevant events (after tonight), for the feed's "Coming up".
    private(set) var upcoming: [SkyEvent] = []
    /// Days the last load looked ahead (14 free, 90 with Sky Pass).
    private(set) var horizonDays = SkyPass.freeHorizonDays
    /// Human-readable notes about sources that failed, shown where their data would have been.
    private(set) var eventsProblem: String?
    private(set) var weatherProblem: String?
    /// Coarse failure category for UI diagnostics and privacy-safe analytics. Never includes URL,
    /// coordinates, or the raw error string.
    private(set) var forecastFailureReason: ForecastFailureReason?
    /// Kept so alerts can be planned from the same data the screen shows.
    private(set) var forecast: ViewingForecast?
    private(set) var allEvents: [SkyEvent] = []

    private let events: EventSource
    private let forecasts: ForecastSource
    private let location: LocationSource

    init(events: EventSource, forecasts: ForecastSource, location: LocationSource) {
        self.events = events; self.forecasts = forecasts; self.location = location
    }

    func load(horizonDays: Int = SkyPass.freeHorizonDays) async {
        self.horizonDays = horizonDays
        if plan == nil { phase = .loading }
        let place = await location.current()
        self.place = place
        let now = Date()
        let end = now.addingTimeInterval(Double(horizonDays) * 86400)

        async let eventResult = Result { try await events.events(from: now, to: end) }
        async let forecastResult = Result { try await forecasts.forecast(latitude: place.latitude, longitude: place.longitude) }
        let (fetchedEvents, fetchedForecast) = await (eventResult, forecastResult)
        if Task.isCancelled { return }

        eventsProblem = { if case .failure(let e) = fetchedEvents { return e.localizedDescription } else { return nil } }()
        weatherProblem = { if case .failure = fetchedForecast { return "Cloud forecast unavailable." } else { return nil } }()
        forecastFailureReason = { if case .failure(let error) = fetchedForecast { Self.forecastFailure(error) } else { nil } }()

        let allEvents = (try? fetchedEvents.get()) ?? []
        self.allEvents = allEvents
        self.forecast = try? fetchedForecast.get()
        if !place.isFallback { PlaceCache.save(place) }
        let built = TonightPlanner.plan(
            events: allEvents, forecast: try? fetchedForecast.get(),
            now: now, latitude: place.latitude, longitude: place.longitude, timeZone: place.timeZone)
        plan = built
        upcoming = TonightPlanner.upcoming(allEvents, after: built.nightEnd, latitude: place.latitude, longitude: place.longitude)
        phase = .ready
    }

    private static func forecastFailure(_ error: Error) -> ForecastFailureReason {
        if let urlError = error as? URLError {
            return urlError.code == .timedOut ? .timeout : .networkError
        }
        if let serviceError = error as? PocketBaseError, case .http = serviceError { return .serviceResponse }
        if error is DecodingError { return .invalidResponse }
        return .unknownError
    }
}

private extension Result where Failure == Error {
    init(_ body: () async throws -> Success) async {
        do { self = .success(try await body()) } catch { self = .failure(error) }
    }
}

extension TonightModel {
    /// Alerts for the data on screen; empty until a load has produced a forecast.
    func plannedAlerts(preferences: AlertPreferences, now: Date = Date()) -> [PlannedAlert] {
        guard let forecast, let place else { return [] }
        return AlertPlanner.plan(forecast: forecast, events: allEvents, now: now, latitude: place.latitude, longitude: place.longitude,
                                 timeZone: place.timeZone, preferences: preferences)
    }
}

/// The last real location, so a background refresh can reschedule alerts without asking for a fix.
enum PlaceCache {
    private static let key = "atlas.lastPlace"

    static func save(_ place: Place) {
        let value: [String: Any] = ["lat": place.latitude, "lon": place.longitude, "name": place.name, "tz": place.timeZone.identifier]
        UserDefaults.standard.set(value, forKey: key)
    }

    static func load() -> Place? {
        guard let v = UserDefaults.standard.dictionary(forKey: key), let lat = v["lat"] as? Double, let lon = v["lon"] as? Double,
              let name = v["name"] as? String, let tz = (v["tz"] as? String).flatMap(TimeZone.init(identifier:)) else { return nil }
        return Place(latitude: lat, longitude: lon, name: name, timeZone: tz, isFallback: false)
    }
}
