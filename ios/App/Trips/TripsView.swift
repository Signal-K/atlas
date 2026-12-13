import AtlasCore
import Foundation
import Observation
import SwiftUI

// MARK: - Saved trips

/// A trip the person has saved to their plan. `synced` is true only after PocketBase
/// confirmed the write; anything else stays on this device and says so.
struct SavedTrip: Identifiable, Codable, Equatable, Sendable {
    let id: String
    let siteID: String
    let siteName: String
    let mode: String
    let startDate: String
    let endDate: String
    let latitude: Double
    let longitude: Double
    let homeBortle: Int
    let destinationBortle: Int
    let distanceKm: Double
    let travelMinutes: Int
    let synced: Bool

    var travelMode: TravelMode { TravelMode(rawValue: mode) ?? .car }
    var gain: Int { max(0, homeBortle - destinationBortle) }

    var gainLabel: String {
        gain > 0 ? "\(gain) Bortle step\(gain == 1 ? "" : "s") darker than home" : "Similar sky to home"
    }
}

/// The record `atlas_trip_plans` expects, including the `travel_mode` and `origin_json`
/// fields added for trip planning. The web app writes the same fields, so both platforms
/// show up in the same plan. `travel_mode` values are `cycling`, `transit` and `car`.
struct TripPlanPayload: Encodable, Sendable {
    let user: String
    let start_date: String
    let end_date: String
    let legs_json: String
    let equipment_json: String
    let interests_json: String
    let travel_mode: String
    let origin_json: String
}

private struct TripLegPayload: Encodable {
    let id: String
    let cityKey: String
    let cityName: String
    let lat: Double
    let lon: Double
    let timeZone: String
    let startDate: String
    let endDate: String
}

private struct TripOriginPayload: Encodable {
    let label: String
    let lat: Double
    let lon: Double
    let bortle: Int
    let destinationBortle: Int
    let distanceKm: Double
    let travelMinutes: Int
    let source: String
}

enum TripPlanSaveError: LocalizedError {
    case offlineFixture
    case noAccount

    var errorDescription: String? {
        switch self {
        case .offlineFixture: "Fixture runs have no backend."
        case .noAccount: "Sign in to save to your account."
        }
    }
}

protocol TripPlanService: Sendable {
    /// Returns the PocketBase record id. Throws when the server did not confirm the record.
    func save(_ payload: TripPlanPayload) async throws -> String
    func list(userID: String) async throws -> [SavedTrip]
    func delete(id: String) async throws
}

struct LiveTripPlanService: TripPlanService {
    let client: PocketBaseClient

    func save(_ payload: TripPlanPayload) async throws -> String {
        try await client.create(collection: "atlas_trip_plans", body: payload).id
    }

    func list(userID: String) async throws -> [SavedTrip] {
        let records = try await client.list(
            collection: "atlas_trip_plans", page: 1, perPage: 50,
            filter: "user = \"\(userID)\"", sort: "-created")
        return records.items.compactMap(SavedTrip.init(record:))
    }

    func delete(id: String) async throws {
        try await client.delete(collection: "atlas_trip_plans", id: id)
    }
}

/// `-AtlasFixtures` / `-AtlasFixtureSignedIn` runs have no backend: saves fall back to the
/// device, exactly as a network failure would.
struct FixtureTripPlanService: TripPlanService {
    func save(_ payload: TripPlanPayload) async throws -> String {
        try await Task.sleep(for: .milliseconds(350))
        throw TripPlanSaveError.offlineFixture
    }

    func list(userID: String) async throws -> [SavedTrip] { [] }
    func delete(id: String) async throws { throw TripPlanSaveError.offlineFixture }
}

enum TripPlanServiceFactory {
    static func make(client: PocketBaseClient, arguments: [String] = ProcessInfo.processInfo.arguments) -> any TripPlanService {
        if arguments.contains("-AtlasFixtures") || arguments.contains("-AtlasFixtureSignedIn") {
            return FixtureTripPlanService()
        }
        return LiveTripPlanService(client: client)
    }
}

extension SavedTrip {
    init?(record: PocketBaseRecord) {
        guard
            let start = record.fields["start_date"]?.stringValue,
            let end = record.fields["end_date"]?.stringValue,
            let originJSON = record.fields["origin_json"]?.stringValue,
            let origin = SavedTrip.decodeObject(originJSON),
            let siteName = origin["label"] as? String,
            let latitude = origin["lat"] as? Double,
            let longitude = origin["lon"] as? Double
        else { return nil }
        let mode = record.fields["travel_mode"]?.stringValue ?? "car"
        let homeBortle = (origin["bortle"] as? Double).map { Int($0) } ?? 0
        let destinationBortle = (origin["destinationBortle"] as? Double).map { Int($0) } ?? homeBortle
        let siteID = (record.fields["legs_json"]?.stringValue).flatMap(SavedTrip.legSiteName) ?? record.id

        self.init(
            id: record.id,
            siteID: siteID,
            siteName: siteName,
            mode: mode,
            startDate: String(start.prefix(10)),
            endDate: String(end.prefix(10)),
            latitude: latitude,
            longitude: longitude,
            homeBortle: homeBortle,
            destinationBortle: destinationBortle,
            distanceKm: (origin["distanceKm"] as? Double) ?? 0,
            travelMinutes: (origin["travelMinutes"] as? Double).map { Int($0) } ?? 0,
            synced: true)
    }

    private static func decodeObject(_ raw: String) -> [String: Any]? {
        guard let data = raw.data(using: .utf8),
              let object = try? JSONSerialization.jsonObject(with: data),
              let dictionary = object as? [String: Any] else { return nil }
        return dictionary
    }

    private static func legSiteName(_ raw: String) -> String? {
        guard let data = raw.data(using: .utf8),
              let object = try? JSONSerialization.jsonObject(with: data),
              let legs = object as? [[String: Any]] else { return nil }
        return legs.first?["cityName"] as? String
    }
}

// MARK: - Store

@Observable @MainActor
final class TripPlanStore {
    private(set) var saved: [SavedTrip] = []
    private(set) var message: String?
    private(set) var loading = false

    private let service: any TripPlanService
    private let defaults: UserDefaults
    private static let key = "atlas.trips.saved"

    init(service: any TripPlanService, defaults: UserDefaults = .standard) {
        self.service = service
        self.defaults = defaults
        if let data = defaults.data(forKey: Self.key),
           let trips = try? JSONDecoder().decode([SavedTrip].self, from: data) {
            saved = trips
        }
    }

    func load(userID: String?) async {
        guard let userID, !userID.isEmpty else { return }
        loading = true
        defer { loading = false }
        guard let remote = try? await service.list(userID: userID) else { return }
        var merged = saved.filter { !$0.synced }
        for trip in remote where !merged.contains(where: { $0.id == trip.id }) {
            merged.append(trip)
        }
        saved = merged.sorted { $0.startDate < $1.startDate }
        persist()
    }

    func save(
        option: TripOption,
        origin: LightPollutionEstimate,
        night: Date,
        timeZone: TimeZone,
        userID: String?
    ) async {
        let dateKey = TripPlanStore.dateKey(night, timeZone: timeZone)
        let local = SavedTrip(
            id: "local-\(UUID().uuidString)",
            siteID: option.site.id,
            siteName: option.site.name,
            mode: option.mode.rawValue,
            startDate: dateKey,
            endDate: dateKey,
            latitude: option.site.latitude,
            longitude: option.site.longitude,
            homeBortle: origin.bortleClass,
            destinationBortle: option.destinationBortleClass,
            distanceKm: option.distanceKm,
            travelMinutes: option.estimatedMinutes,
            synced: false)

        if let userID, !userID.isEmpty {
            let payload = TripPlanStore.payload(for: local, option: option, origin: origin, timeZone: timeZone, userID: userID)
            do {
                let remoteID = try await service.save(payload)
                insert(SavedTrip(
                    id: remoteID, siteID: local.siteID, siteName: local.siteName, mode: local.mode,
                    startDate: local.startDate, endDate: local.endDate, latitude: local.latitude,
                    longitude: local.longitude, homeBortle: local.homeBortle,
                    destinationBortle: local.destinationBortle, distanceKm: local.distanceKm,
                    travelMinutes: local.travelMinutes, synced: true))
                message = "Trip saved to your plan."
                return
            } catch {
                insert(local)
                message = "Could not reach your account. The trip is saved on this device only."
                return
            }
        }

        insert(local)
        message = "Saved on this device. Sign in to keep it with your account."
    }

    func delete(_ trip: SavedTrip) async {
        if trip.synced {
            do {
                try await service.delete(id: trip.id)
            } catch {
                saved.removeAll { $0.id == trip.id }
                persist()
                message = "Removed from this device, but your account could not be updated. It may still show on other devices."
                return
            }
        }
        saved.removeAll { $0.id == trip.id }
        persist()
        message = "Trip removed from your plan."
    }

    func clearMessage() { message = nil }

    private func insert(_ trip: SavedTrip) {
        saved.insert(trip, at: 0)
        persist()
    }

    private func persist() {
        if let data = try? JSONEncoder().encode(saved) { defaults.set(data, forKey: Self.key) }
    }

    private static func dateKey(_ date: Date, timeZone: TimeZone) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.timeZone = timeZone
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    private static func payload(
        for trip: SavedTrip,
        option: TripOption,
        origin: LightPollutionEstimate,
        timeZone: TimeZone,
        userID: String
    ) -> TripPlanPayload {
        let cityKey = "\(option.site.name)-\(String(format: "%.2f", option.site.latitude))-\(String(format: "%.2f", option.site.longitude))"
            .lowercased()
            .replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
        let leg = TripLegPayload(
            id: "stay-\(UUID().uuidString)", cityKey: cityKey, cityName: option.site.name,
            lat: option.site.latitude, lon: option.site.longitude,
            timeZone: timeZone.identifier, startDate: trip.startDate, endDate: trip.endDate)
        let originPayload = TripOriginPayload(
            label: option.site.name, lat: option.site.latitude, lon: option.site.longitude,
            bortle: origin.bortleClass, destinationBortle: option.destinationBortleClass,
            distanceKm: option.distanceKm, travelMinutes: option.estimatedMinutes,
            source: "ios-trip-planner")
        let encoder = JSONEncoder()
        let legs = (try? encoder.encode([leg])).flatMap { String(data: $0, encoding: .utf8) } ?? "[]"
        let originJSON = (try? encoder.encode(originPayload)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return TripPlanPayload(
            user: userID, start_date: trip.startDate, end_date: trip.endDate,
            legs_json: legs, equipment_json: "[\"naked_eye\"]",
            interests_json: "[\"deep-sky\"]", travel_mode: option.mode.rawValue,
            origin_json: originJSON)
    }
}

// MARK: - Screen

struct TripsView: View {
    let session: SessionStore
    let tonight: TonightModel

    @State private var store: TripPlanStore
    @State private var mode: TravelMode = .cycling
    @State private var night = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()
    @State private var savingOptionID: String?
    @State private var rejectedEstimates: Set<String> = []
    @State private var landCheckUnconfirmed = false

    init(session: SessionStore, client: PocketBaseClient, tonight: TonightModel) {
        self.session = session
        self.tonight = tonight
        _store = State(initialValue: TripPlanStore(service: TripPlanServiceFactory.make(client: client)))
    }

    private var place: Place { tonight.place ?? Place.fallback() }
    private var plan: NearbyTrips? {
        TripPlanner.options(latitude: place.latitude, longitude: place.longitude, mode: mode)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                AtlasPageHeader(
                    title: "Plan a trip",
                    eyebrow: "Darker skies",
                    subtitle: "Nearest dark-sky places from \(place.name), and how the sky opens up on the way."
                        + (tonight.place?.isFallback == true ? " Location is off, so this is a default city." : ""))
                if let plan {
                    originCard(plan.origin)
                    modePicker
                    reachLine(plan)
                    options(plan)
                    if let message = store.message {
                        Text(message)
                            .font(.system(size: 14))
                            .foregroundStyle(Brand.muted)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Brand.chip, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .accessibilityIdentifier("trips-message")
                    }
                    savedSection
                } else {
                    MessageCard(
                        symbol: "location.slash",
                        kicker: "Location needed",
                        title: "No sky estimate yet",
                        detail: "Atlas could not read a location, so it cannot rank places near you. Set a location in Tonight and try again.")
                }
                Text("Distances and times are straight-line estimates, not routes or timetables. Light pollution is estimated from Atlas's city and dark-sky lists.")
                    .font(.system(size: 12))
                    .foregroundStyle(Brand.muted)
                    .padding(.top, 8)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 32)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(Brand.bg.ignoresSafeArea())
        .task { await store.load(userID: session.userID) }
        .onChange(of: session.userID) { _, id in
            Task { await store.load(userID: id) }
        }
        .onChange(of: mode) { _, _ in store.clearMessage() }
        .task(id: "\(mode.rawValue)-\(place.latitude)-\(place.longitude)") {
            await checkEstimatedSpots()
        }
    }

    /// Estimated open-country spots are only offered once a free elevation check confirms they are
    /// on land. Open water reads as exactly 0 m. If the check cannot run, the spots are withheld
    /// rather than sending someone into a bay.
    private func checkEstimatedSpots() async {
        rejectedEstimates = []
        landCheckUnconfirmed = false
        guard let plan else { return }
        let estimated = plan.options.filter(\.isEstimated)
        guard !estimated.isEmpty else { return }
        let latitudes = estimated.map { String($0.site.latitude) }.joined(separator: ",")
        let longitudes = estimated.map { String($0.site.longitude) }.joined(separator: ",")
        guard let url = URL(string: "https://api.open-meteo.com/v1/elevation?latitude=\(latitudes)&longitude=\(longitudes)") else { return }
        guard let (data, _) = try? await URLSession.shared.data(from: url),
              let decoded = try? JSONDecoder().decode(ElevationResponse.self, from: data),
              decoded.elevation.count == estimated.count
        else {
            landCheckUnconfirmed = true
            rejectedEstimates = Set(estimated.map(\.id))
            return
        }
        rejectedEstimates = Set(zip(estimated, decoded.elevation).filter { $0.1 == 0 }.map { $0.0.id })
    }

    private struct ElevationResponse: Decodable { let elevation: [Double] }

    // MARK: Home sky

    private func originCard(_ origin: LightPollutionEstimate) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Kicker(text: "Your sky now")
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(origin.skyQualityLabel).font(.serif(24)).foregroundStyle(Brand.ink)
                Text("· Bortle \(origin.bortleClass)").font(.mono(13)).foregroundStyle(Brand.muted)
            }
            Text(TripPlanner.bortleExplainer(bortleClass: origin.bortleClass))
                .font(.system(size: 14))
                .foregroundStyle(Brand.muted)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 6) {
                Badge(text: origin.confidence == .curatedSite ? "Listed dark-sky site" : "Estimated from nearby cities",
                      symbol: "location.magnifyingglass", tint: Brand.violet)
                if let city = origin.nearestCityName {
                    Badge(text: "\(city) \(Int((origin.nearestCityDistanceKm ?? 0).rounded())) km", symbol: "building.2")
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .brandCard()
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("trips-home-sky")
    }

    // MARK: Mode

    private var modePicker: some View {
        VStack(alignment: .leading, spacing: 8) {
            Kicker(text: "How will you get there?")
            HStack(spacing: 8) {
                ForEach(TravelMode.allCases) { option in
                    Button {
                        Haptics.tap()
                        mode = option
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: option.symbol).font(.system(size: 13, weight: .medium))
                            Text(option.shortLabel).font(.system(size: 13, weight: .medium)).lineLimit(1)
                        }
                        .padding(.horizontal, 12)
                        .frame(minHeight: 40)
                        .foregroundStyle(mode == option ? Brand.bg : Brand.ink)
                        .background(mode == option ? Brand.ink : Brand.surface, in: Capsule())
                        .overlay(Capsule().strokeBorder(mode == option ? .clear : Brand.line))
                    }
                    .buttonStyle(PressableStyle())
                    .accessibilityLabel(option.label)
                    .accessibilityAddTraits(mode == option ? .isSelected : [])
                }
            }
        }
    }

    private func reachLine(_ plan: NearbyTrips) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(mode.label) reaches \(mode.reachLabel), about \(TripPlanner.travelTimeLabel(minutes: mode.maxMinutes)) one way.")
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(Brand.ink)
            Text(mode.estimateNote).font(.system(size: 12)).foregroundStyle(Brand.muted)
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Options

    @ViewBuilder private func options(_ plan: NearbyTrips) -> some View {
        let shown = plan.options.filter { !rejectedEstimates.contains($0.id) }
        SectionHead(kicker: plan.hasDarkerSky ? "Darker skies near you" : "Nearest reachable skies",
                    trailing: shown.isEmpty ? nil : "\(shown.count)")
        if landCheckUnconfirmed {
            Text("Atlas could not check that the open-country spots are on land, so it will not offer them. Connect and try again.")
                .font(.system(size: 14)).foregroundStyle(Brand.muted)
        }
        if shown.isEmpty {
            MessageCard(
                symbol: "bicycle",
                kicker: landCheckUnconfirmed ? "Not checked" : "Out of reach",
                title: landCheckUnconfirmed ? "No safe open-country spot yet" : "No listed site by \(mode.label.lowercased())",
                detail: landCheckUnconfirmed
                    ? "The land check needs a connection. Named dark-sky places are unaffected."
                    : "No curated dark-sky site is inside the \(mode.label.lowercased()) window from \(place.name). Try a faster way to travel.")
        } else {
            if !plan.hasDarkerSky {
                Text("No listed site inside this window is darker than your sky, so these are the nearest reachable ones.")
                    .font(.system(size: 14)).foregroundStyle(Brand.muted)
            }
            DatePicker("Night", selection: $night, in: Date()..., displayedComponents: .date)
                .datePickerStyle(.compact)
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(Brand.ink)
                .accessibilityLabel("Night to travel")
            VStack(spacing: 12) {
                ForEach(shown) { option in
                    optionCard(option, origin: plan.origin)
                }
            }
        }
    }

    private func optionCard(_ option: TripOption, origin: LightPollutionEstimate) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                IconTile(symbol: "sparkles", size: 36)
                VStack(alignment: .leading, spacing: 3) {
                    Text(option.site.name).font(.serif(19)).foregroundStyle(Brand.ink)
                    Text(option.site.notes).font(.system(size: 13)).foregroundStyle(Brand.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            HStack(spacing: 6) {
                if option.isEstimated {
                    Badge(text: "Estimated spot", symbol: "questionmark.circle", tint: Brand.amber)
                }
                Badge(text: option.distanceLabel, symbol: "ruler", tint: Brand.ink)
                Badge(text: option.timeLabel, symbol: "clock", tint: Brand.ink)
                Badge(text: option.mode.label, symbol: option.mode.symbol, tint: Brand.violet)
            }
            skyComparison(option, origin: origin)
            saveRow(option, origin: origin)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .brandCard()
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("trip-option-\(option.site.id)")
    }

    private func skyComparison(_ option: TripOption, origin: LightPollutionEstimate) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Home").font(.mono(10)).foregroundStyle(Brand.muted).textCase(.uppercase)
                    Text("\(origin.skyQualityLabel) · Bortle \(origin.bortleClass)").font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Brand.ink)
                }
                Image(systemName: "arrow.right").font(.system(size: 12, weight: .semibold)).foregroundStyle(Brand.violet)
                VStack(alignment: .leading, spacing: 2) {
                    Text("There").font(.mono(10)).foregroundStyle(Brand.muted).textCase(.uppercase)
                    Text("\(option.destinationSkyQualityLabel) · Bortle \(option.destinationBortleClass)")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Brand.ink)
                }
            }
            Label(TripPlanner.gainLabel(option.bortleGain),
                  systemImage: option.isDarkerThanHome ? "arrow.down.right.circle.fill" : "equal.circle")
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(option.isDarkerThanHome ? Brand.green : Brand.muted)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.chip, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }

    private func saveRow(_ option: TripOption, origin: LightPollutionEstimate) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                Task { await save(option, origin: origin) }
            } label: {
                HStack(spacing: 6) {
                    if savingOptionID == option.id {
                        ProgressView().tint(Brand.bg)
                    } else {
                        Image(systemName: "plus.circle.fill")
                    }
                    Text(savingOptionID == option.id ? "Saving…" : "Save to my plan")
                        .font(.system(size: 14, weight: .semibold))
                }
                .foregroundStyle(Brand.bg)
                .padding(.horizontal, 16)
                .frame(minHeight: 42)
                .frame(maxWidth: .infinity)
                .background(Brand.violet, in: Capsule())
            }
            .buttonStyle(PressableStyle())
            .disabled(savingOptionID != nil)
            .accessibilityLabel("Save \(option.site.name) to my plan")
        }
    }

    private func save(_ option: TripOption, origin: LightPollutionEstimate) async {
        guard savingOptionID == nil else { return }
        savingOptionID = option.id
        defer { savingOptionID = nil }
        await store.save(
            option: option, origin: origin, night: night,
            timeZone: place.timeZone, userID: session.userID)
    }

    // MARK: Saved plan

    @ViewBuilder private var savedSection: some View {
        SectionHead(kicker: "Your plan", trailing: store.saved.isEmpty ? nil : "\(store.saved.count)")
        if store.saved.isEmpty {
            Text(session.userID == nil
                 ? "No saved trips yet. Trips saved without signing in stay on this device."
                 : "No saved trips yet.")
                .font(.system(size: 15)).foregroundStyle(Brand.muted)
                .accessibilityIdentifier("trips-empty-plan")
        } else {
            VStack(spacing: 10) {
                ForEach(store.saved) { trip in
                    savedRow(trip)
                }
            }
        }
    }

    private func savedRow(_ trip: SavedTrip) -> some View {
        HStack(alignment: .top, spacing: 12) {
            IconTile(symbol: trip.travelMode.symbol, size: 32)
            VStack(alignment: .leading, spacing: 3) {
                Text(trip.siteName).font(.system(size: 16, weight: .semibold)).foregroundStyle(Brand.ink)
                Text("\(trip.travelMode.label) · \(trip.startDate)").font(.system(size: 13)).foregroundStyle(Brand.muted)
                Text(trip.gainLabel).font(.system(size: 13, weight: .medium))
                    .foregroundStyle(trip.gain > 0 ? Brand.green : Brand.muted)
                if !trip.synced {
                    Badge(text: "This device only", symbol: "iphone", tint: Brand.amber)
                }
            }
            Spacer(minLength: 0)
            Button(role: .destructive) {
                Haptics.tap()
                Task { await store.delete(trip) }
            } label: {
                Image(systemName: "trash").font(.system(size: 14, weight: .medium))
                    .frame(width: 40, height: 40)
                    .foregroundStyle(Brand.muted)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Remove \(trip.siteName) from my plan")
        }
        .padding(12)
        .brandCard()
        .accessibilityElement(children: .contain)
    }
}
