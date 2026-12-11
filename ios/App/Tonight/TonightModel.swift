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
    private(set) var showingSavedData = true
    private(set) var lastSavedEventsAt: Date?
    private(set) var lastSavedForecastAt: Date?
    private var loadID = UUID()

    private let events: EventSource
    private let forecasts: ForecastSource
    private let location: LocationSource

    init(events: EventSource, forecasts: ForecastSource, location: LocationSource) {
        self.events = events; self.forecasts = forecasts; self.location = location
    }

    func load(horizonDays: Int = SkyPass.freeHorizonDays, offlineDays: Int = 3) async {
        let id = UUID()
        loadID = id
        let provisional = place ?? PlaceCache.load() ?? Place.fallback()
        let now = Date()
        let initialCache = CitySkySnapshot.read(for: provisional)
        self.horizonDays = offlineDays
        showingSavedData = true
        lastSavedEventsAt = initialCache?.eventsAt
        lastSavedForecastAt = initialCache?.forecastAt
        eventsProblem = initialCache?.eventsAt == nil ? "The sky calendar has not been saved for this city." : nil
        let initialForecast = initialCache?.usableForecast(for: provisional, days: offlineDays, now: now)
        weatherProblem = initialForecast == nil ? "No current cloud forecast saved for this city." : nil
        forecastFailureReason = nil
        show(provisional, now: now, events: initialCache?.usableEvents(for: provisional, days: offlineDays, now: now) ?? [], forecast: initialForecast)

        // The initial plan is available above. A stalled location fix or server cannot block it.
        async let eventResult = Result { try await events.events(from: now, to: CitySkySnapshot.end(after: horizonDays, at: now, in: provisional.timeZone)) }
        let located = await location.current()
        guard !Task.isCancelled, loadID == id else { return }
        let active = located.isFallback || (located.name == "Your location" && !provisional.isFallback) ? provisional : located
        if !active.isFallback { PlaceCache.save(active) }

        var cache = CitySkySnapshot.read(for: active) ?? CitySkySnapshot(place: active)
        async let forecastResult = Result { try await forecasts.forecast(latitude: active.latitude, longitude: active.longitude) }
        let (fetchedEvents, fetchedForecast) = await (eventResult, forecastResult)
        guard !Task.isCancelled, loadID == id else { return }

        let liveEvents = try? fetchedEvents.get()
        let candidateForecast = try? fetchedForecast.get()
        let liveForecast = candidateForecast.flatMap { $0.nights.isEmpty ? nil : $0 }
        if let liveEvents {
            cache.events = CitySkySnapshot.events(liveEvents, for: active, days: offlineDays, now: now)
            cache.eventsAt = now
        }
        if let liveForecast {
            cache.forecast = CitySkySnapshot.limit(liveForecast, for: active, days: offlineDays, now: now)
            cache.forecastAt = now
        }
        if liveEvents != nil || liveForecast != nil { cache.save() }

        let savedForecast = cache.usableForecast(for: active, days: offlineDays, now: now)
        self.horizonDays = liveEvents == nil ? offlineDays : horizonDays
        showingSavedData = liveEvents == nil || liveForecast == nil
        lastSavedEventsAt = liveEvents == nil ? cache.eventsAt : nil
        lastSavedForecastAt = liveForecast == nil ? cache.forecastAt : nil
        eventsProblem = liveEvents == nil && cache.eventsAt == nil ? "The sky calendar couldn't be reached." : nil
        weatherProblem = liveForecast == nil && savedForecast == nil ? "No current cloud forecast saved for this city." : nil
        forecastFailureReason = { if case .failure(let error) = fetchedForecast { Self.forecastFailure(error) } else { nil } }()
        show(active, now: now,
             events: liveEvents ?? cache.usableEvents(for: active, days: offlineDays, now: now),
             forecast: liveForecast ?? savedForecast)
    }

    private func show(_ place: Place, now: Date, events: [SkyEvent], forecast: ViewingForecast?) {
        self.place = place
        allEvents = events
        self.forecast = forecast
        let built = TonightPlanner.plan(events: events, forecast: forecast, now: now,
                                        latitude: place.latitude, longitude: place.longitude, timeZone: place.timeZone)
        plan = built
        upcoming = TonightPlanner.upcoming(events, after: built.nightEnd, latitude: place.latitude, longitude: place.longitude)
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

/// One bounded public observing snapshot. Never stores sign-in, purchase or journal data.
private struct CitySkySnapshot: Codable {
    private static let key = "atlas.citySkySnapshot.v1"
    let city: String
    let zone: String
    let roundedLatitude: Int
    let roundedLongitude: Int
    var events: [SkyEvent] = []
    var eventsAt: Date?
    var forecast: ViewingForecast?
    var forecastAt: Date?

    init(place: Place) {
        city = place.name
        zone = place.timeZone.identifier
        roundedLatitude = Int((place.latitude * 10).rounded())
        roundedLongitude = Int((place.longitude * 10).rounded())
    }

    static func read(for place: Place) -> Self? {
        guard let data = UserDefaults.standard.data(forKey: key),
              let snapshot = try? JSONDecoder().decode(Self.self, from: data),
              snapshot.city == place.name, snapshot.zone == place.timeZone.identifier,
              abs(snapshot.roundedLatitude - Int((place.latitude * 10).rounded())) <= 1,
              abs(snapshot.roundedLongitude - Int((place.longitude * 10).rounded())) <= 1 else { return nil }
        return snapshot
    }

    func save() {
        if let data = try? JSONEncoder().encode(self) { UserDefaults.standard.set(data, forKey: Self.key) }
    }

    static func end(after days: Int, at now: Date, in zone: TimeZone) -> Date {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        return calendar.date(byAdding: .day, value: days, to: calendar.startOfDay(for: now)) ?? now
    }

    static func events(_ events: [SkyEvent], for place: Place, days: Int, now: Date) -> [SkyEvent] {
        let end = end(after: days, at: now, in: place.timeZone)
        return events.filter { $0.endsAt >= now && $0.startsAt < end }
    }

    func usableEvents(for place: Place, days: Int, now: Date) -> [SkyEvent] {
        Self.events(events, for: place, days: days, now: now)
    }

    func usableForecast(for place: Place, days: Int, now: Date) -> ViewingForecast? {
        guard let forecast, let forecastAt, now >= forecastAt,
              now.timeIntervalSince(forecastAt) <= 48 * 60 * 60 else { return nil }
        let result = Self.limit(forecast, for: place, days: days, now: now)
        return result.nights.isEmpty ? nil : result
    }

    static func limit(_ forecast: ViewingForecast, for place: Place, days: Int, now: Date) -> ViewingForecast {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = place.timeZone
        format.dateFormat = "yyyy-MM-dd"
        let start = end(after: 0, at: now, in: place.timeZone)
        let stop = end(after: days, at: now, in: place.timeZone)
        let first = format.string(from: start)
        let last = format.string(from: stop)
        // The last saved observing night includes the following pre-dawn hours.
        let dawn = stop.addingTimeInterval(6 * 3600)
        return ViewingForecast(
            nights: forecast.nights.filter { $0.date >= first && $0.date < last },
            timeZone: place.timeZone.identifier,
            hours: forecast.hours.filter { $0.start >= start && $0.start < dawn }
        )
    }
}
