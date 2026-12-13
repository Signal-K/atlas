import AtlasCore
import Foundation
import Observation
import SwiftUI

/// One city stay in a trip. The field names match what the web writes into
/// `atlas_trip_plans.legs_json`, so a trip saved in either app reads the same.
struct TripStay: Codable, Equatable {
    /// Older rows may not carry an id; the app keys stays by the editor's own id, not this.
    var id: String?
    var cityKey: String
    var cityName: String
    var lat: Double
    var lon: Double
    var timeZone: String?
    var startDate: String
    var endDate: String
}

/// What the person can observe with on the trip. Raw values are the ids the web stores.
enum TripInstrument: String, CaseIterable, Identifiable {
    case nakedEye = "naked_eye"
    case binoculars
    case telescope

    var id: String { rawValue }

    var label: String {
        switch self {
        case .nakedEye: "Naked eye"
        case .binoculars: "Binoculars"
        case .telescope: "Telescope"
        }
    }
}

/// A stay being edited: a picked city and two days, turned into a `TripStay` on save.
struct TripStayDraft: Identifiable {
    let id = UUID()
    var city: City
    var arrival: Date
    var departure: Date

    init(city: City, arrival: Date, departure: Date) {
        self.city = city
        self.arrival = arrival
        self.departure = departure
    }

    /// A saved stay, back in the editor. The time zone is not used for the form.
    init(_ stay: TripStay) {
        let arrival = TripDay.date(stay.startDate) ?? Date()
        self.init(city: City(name: stay.cityName, latitude: stay.lat, longitude: stay.lon, timeZone: stay.timeZone ?? "UTC"),
                  arrival: arrival,
                  departure: TripDay.date(stay.endDate) ?? arrival)
    }

    var leg: TripStay {
        TripStay(id: "stay-\(id.uuidString)", cityKey: cityKey, cityName: city.name,
                 lat: city.latitude, lon: city.longitude, timeZone: city.timeZone,
                 startDate: TripDay.key(arrival), endDate: TripDay.key(departure))
    }

    /// The web's `cityKey` shape: name and rounded coordinates, safe for storage.
    private var cityKey: String {
        let raw = "\(city.name)-\(String(format: "%.2f", city.latitude))-\(String(format: "%.2f", city.longitude))".lowercased()
        return raw.replacingOccurrences(of: "[^a-z0-9-]+", with: "-", options: .regularExpression)
    }
}

/// Day keys are `YYYY-MM-DD`, the shape the web stores in `start_date`/`end_date`.
enum TripDay {
    static func key(_ date: Date) -> String {
        let parts = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    static func date(_ key: String) -> Date? {
        let numbers = key.prefix(10).split(separator: "-").compactMap { Int($0) }
        guard numbers.count == 3 else { return nil }
        return Calendar.current.date(from: DateComponents(year: numbers[0], month: numbers[1], day: numbers[2]))
    }
}

private struct TripPlanPayload: Encodable {
    let user: String
    let start_date: String
    let end_date: String
    let legs_json: String
    let equipment_json: String
    let interests_json: String
    let guide_json: String
}

/// One saved trip at a time: `atlas_trip_plans` has a unique index on `user`,
/// so a save updates the existing row instead of adding a second one.
@Observable @MainActor
final class TripsModel {
    private let client: PocketBaseClient
    private(set) var savedID: String?
    private(set) var isLoading = false
    private(set) var isSaving = false
    private(set) var savedNote: String?
    var errorText: String?

    var stays: [TripStayDraft] = []
    var instruments: Set<TripInstrument> = [.nakedEye]
    /// Kept as saved: the app does not edit interests yet, and a save must not drop them.
    private var interests: [String] = []

    init(client: PocketBaseClient) {
        self.client = client
    }

    var canSave: Bool {
        !stays.isEmpty && !isSaving
    }

    func addStay() {
        let last = stays.last
        let arrival = last?.departure.addingTimeInterval(86_400) ?? Date()
        let city = Cities.all.first { $0.name == "London" } ?? Cities.all[0]
        stays.append(TripStayDraft(city: city, arrival: arrival, departure: arrival.addingTimeInterval(2 * 86_400)))
    }

    func removeStay(_ id: UUID) {
        stays.removeAll { $0.id == id }
    }

    func load(userID: String?) async {
        guard let userID else {
            savedID = nil
            stays = []
            return
        }
        isLoading = true
        defer { isLoading = false }
        do {
            let page = try await client.list(collection: "atlas_trip_plans", perPage: 1,
                                             filter: "user = \"\(userID)\"", sort: "-updated")
            guard let record = page.items.first else {
                savedID = nil
                stays = []
                return
            }
            savedID = record.id
            interests = decodeStrings(record.fields["interests_json"]?.stringValue)
            let legs = decodeStays(record.fields["legs_json"]?.stringValue)
            stays = legs.map(TripStayDraft.init)
            let ids = decodeStrings(record.fields["equipment_json"]?.stringValue)
            let picked = ids.compactMap(TripInstrument.init(rawValue:))
            instruments = picked.isEmpty ? [.nakedEye] : Set(picked)
        } catch {
            errorText = "Could not load your saved trip."
        }
    }

    func save(userID: String) async {
        savedNote = nil
        errorText = nil
        let legs = stays.map(\.leg)
        guard let first = legs.first, let last = legs.last else {
            errorText = "Add at least one stay before saving your trip."
            return
        }
        let daysAreValid = legs.allSatisfy { $0.startDate <= $0.endDate }
        let nightsDoNotClash = zip(legs, legs.dropFirst()).allSatisfy { pair in pair.0.endDate < pair.1.startDate }
        guard daysAreValid, nightsDoNotClash else {
            errorText = "Each stay needs valid dates, and no two stays can share a night."
            return
        }
        isSaving = true
        defer { isSaving = false }
        let payload = TripPlanPayload(
            user: userID,
            start_date: first.startDate,
            end_date: last.endDate,
            legs_json: encode(legs),
            equipment_json: encode(TripInstrument.allCases.filter { instruments.contains($0) }.map(\.rawValue)),
            interests_json: encode(interests),
            guide_json: "{}")
        do {
            if let savedID {
                _ = try await client.update(collection: "atlas_trip_plans", id: savedID, body: payload)
            } else {
                let record = try await client.create(collection: "atlas_trip_plans", body: payload)
                savedID = record.id
            }
            savedNote = "Trip saved."
        } catch {
            errorText = "Could not save your trip. Check your connection and try again."
        }
    }

    func deleteTrip() async {
        guard let savedID else { return }
        savedNote = nil
        errorText = nil
        do {
            try await client.delete(collection: "atlas_trip_plans", id: savedID)
            self.savedID = nil
            stays = []
            savedNote = "Trip deleted."
        } catch {
            errorText = "Could not delete your trip."
        }
    }

    private func encode<T: Encodable>(_ value: T) -> String {
        guard let data = try? JSONEncoder().encode(value) else { return "[]" }
        return String(data: data, encoding: .utf8) ?? "[]"
    }

    private func decodeStrings(_ raw: String?) -> [String] {
        guard let raw, let data = raw.data(using: .utf8),
              let values = try? JSONDecoder().decode([String].self, from: data)
        else { return [] }
        return values
    }

    private func decodeStays(_ raw: String?) -> [TripStay] {
        guard let raw, let data = raw.data(using: .utf8) else { return [] }
        return (try? JSONDecoder().decode([TripStay].self, from: data)) ?? []
    }
}

/// Sky Pass trip: where you will be, and what you will look at there.
struct TripsView: View {
    let session: SessionStore
    let skyPass: SkyPassStore
    @State private var model: TripsModel
    @State private var showSkyPass = false

    init(session: SessionStore, skyPass: SkyPassStore, client: PocketBaseClient) {
        self.session = session
        self.skyPass = skyPass
        _model = State(initialValue: TripsModel(client: client))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                AtlasPageHeader(title: "Trips", eyebrow: "Sky Pass",
                                subtitle: "Plan the cities you will be in, and what you will look at there.")
                if session.userID == nil {
                    guestCard
                } else if !skyPass.isEntitled {
                    passCard
                } else {
                    tripForm
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 28)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(Brand.bg.ignoresSafeArea())
        .task(id: session.userID) { await model.load(userID: session.userID) }
        .sheet(isPresented: $showSkyPass) {
            SkyPassView(store: skyPass, signedIn: session.userID != nil) { showSkyPass = false }
                .presentationDetents([.large]).presentationDragIndicator(.visible)
        }
    }

    // MARK: Gates

    private var guestCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Sign in to plan a trip")
                .font(.system(size: 17, weight: .semibold)).foregroundStyle(Brand.ink)
            Text("Your trip is saved to your account, so tonight's plan follows you to the place you travel to.")
                .font(.system(size: 14)).foregroundStyle(Brand.muted)
            Button {
                Haptics.tap()
                session.signOut()
            } label: {
                Text("Sign in or create account")
                    .font(.system(size: 15, weight: .semibold)).foregroundStyle(Brand.bg)
                    .frame(maxWidth: .infinity, minHeight: 46)
                    .background(Brand.violet, in: Capsule())
            }
            .buttonStyle(PressableStyle())
        }
        .padding(16).brandCard()
    }

    private var passCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Trips come with Sky Pass")
                .font(.system(size: 17, weight: .semibold)).foregroundStyle(Brand.ink)
            Text("Sky Pass plans your nights in other cities, not only where you are now.")
                .font(.system(size: 14)).foregroundStyle(Brand.muted)
            Button {
                Haptics.tap()
                showSkyPass = true
            } label: {
                Text("Get Sky Pass")
                    .font(.system(size: 15, weight: .semibold)).foregroundStyle(Brand.bg)
                    .frame(maxWidth: .infinity, minHeight: 46)
                    .background(Brand.violet, in: Capsule())
            }
            .buttonStyle(PressableStyle())
        }
        .padding(16).brandCard()
    }

    // MARK: Form

    @ViewBuilder private var tripForm: some View {
        if model.isLoading {
            HStack(spacing: 10) {
                ProgressView()
                Text("Loading your trip…").font(.system(size: 14)).foregroundStyle(Brand.muted)
            }
            .frame(maxWidth: .infinity, minHeight: 80, alignment: .leading).padding(16).brandCard()
        }
        if model.stays.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Text("No trip saved").font(.system(size: 17, weight: .semibold)).foregroundStyle(Brand.ink)
                Text("Add the cities you will sleep in. Atlas gets the nights and the sky ready for each one.")
                    .font(.system(size: 14)).foregroundStyle(Brand.muted)
                Button {
                    Haptics.tap()
                    model.addStay()
                } label: {
                    Text("Plan a trip").font(.system(size: 15, weight: .semibold)).foregroundStyle(Brand.bg)
                        .frame(maxWidth: .infinity, minHeight: 46).background(Brand.violet, in: Capsule())
                }
                .buttonStyle(PressableStyle())
            }
            .padding(16).brandCard()
        } else {
            staysCard
            instrumentsCard
            saveRow
        }
        if let note = model.savedNote {
            Text(note).font(.system(size: 14)).foregroundStyle(Brand.green)
        }
        if let error = model.errorText {
            Text(error).font(.system(size: 14)).foregroundStyle(Brand.flagship)
        }
    }

    private var staysCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Kicker(text: "Stays")
            ForEach($model.stays) { $stay in
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 8) {
                        Menu {
                            ForEach(Cities.all, id: \.name) { city in
                                Button(city.name) { stay.city = city }
                            }
                        } label: {
                            HStack(spacing: 6) {
                                Text(stay.city.name)
                                    .font(.system(size: 16, weight: .semibold)).foregroundStyle(Brand.ink)
                                Image(systemName: "chevron.down")
                                    .font(.system(size: 11, weight: .semibold)).foregroundStyle(Brand.muted)
                            }
                        }
                        .accessibilityLabel("City: \(stay.city.name)")
                        Spacer(minLength: 0)
                        if model.stays.count > 1 {
                            Button {
                                model.removeStay(stay.id)
                            } label: {
                                Image(systemName: "minus.circle").font(.system(size: 18)).foregroundStyle(Brand.muted)
                            }
                            .accessibilityLabel("Remove \(stay.city.name)")
                        }
                    }
                    DatePicker("Arrive", selection: $stay.arrival, displayedComponents: .date)
                        .font(.system(size: 14)).foregroundStyle(Brand.ink)
                    DatePicker("Leave", selection: $stay.departure, in: stay.arrival..., displayedComponents: .date)
                        .font(.system(size: 14)).foregroundStyle(Brand.ink)
                }
                .padding(12)
                .background(Brand.surface2, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Brand.line))
            }
            Button {
                Haptics.tap()
                model.addStay()
            } label: {
                Label("Add another stay", systemImage: "plus")
                    .font(.system(size: 15, weight: .medium)).foregroundStyle(Brand.violet)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.plain)
        }
        .padding(16).brandCard()
    }

    private var instrumentsCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Kicker(text: "What you bring")
            HStack(spacing: 8) {
                ForEach(TripInstrument.allCases) { instrument in
                    let on = model.instruments.contains(instrument)
                    Button {
                        Haptics.tap()
                        if on, model.instruments.count > 1 {
                            model.instruments.remove(instrument)
                        } else {
                            model.instruments.insert(instrument)
                        }
                    } label: {
                        Text(instrument.label)
                            .font(.system(size: 14, weight: .medium))
                            .foregroundStyle(on ? Brand.bg : Brand.ink)
                            .padding(.horizontal, 12).frame(minHeight: 36)
                            .background(on ? Brand.violet : Brand.surface2, in: Capsule())
                            .overlay(Capsule().strokeBorder(on ? Color.clear : Brand.line))
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        .padding(16).brandCard()
    }

    private var saveRow: some View {
        VStack(spacing: 10) {
            Button {
                Haptics.tap()
                guard let userID = session.userID else { return }
                Task { await model.save(userID: userID) }
            } label: {
                Text(model.isSaving ? "Saving…" : "Save trip")
                    .font(.system(size: 16, weight: .semibold)).foregroundStyle(Brand.bg)
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .background(Brand.violet, in: Capsule())
            }
            .buttonStyle(PressableStyle())
            .disabled(!model.canSave)

            if model.savedID != nil {
                Button {
                    Haptics.tap()
                    Task { await model.deleteTrip() }
                } label: {
                    Text("Delete trip").font(.system(size: 15, weight: .medium)).foregroundStyle(Brand.flagship)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(Brand.surface2, in: Capsule())
                        .overlay(Capsule().strokeBorder(Brand.line))
                }
                .buttonStyle(.plain)
            }
        }
    }
}
