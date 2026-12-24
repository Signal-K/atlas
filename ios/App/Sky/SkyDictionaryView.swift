import AtlasCore
import Observation
import SwiftUI
import UIKit

private enum DictionaryObjectDescriptions {
    static let byID: [String: String] = [
        "m1": "A faint, ghostly remnant; best from a dark site.",
        "m42": "Bright star-forming cloud in Orion’s Sword.",
        "m57": "A 4-inch scope shows its famous ring.",
        "m27": "Bright enough for a city sky in a small scope.",
        "m8": "A large glowing patch; dark skies reveal its dust lanes.",
        "m20": "Three dust lanes reward a darker site and a larger scope.",
        "m16": "The embedded cluster is a misty patch in binoculars.",
        "m45": "Fills a binocular field with dozens of stars.",
        "m13": "A fuzzy star in binoculars that resolves above 100×.",
        "m22": "A superb binocular and telescope globular.",
        "m47": "Bright blue-white stars against a dark field.",
        "m35": "Dozens of stars in binoculars.",
        "m37": "A rich telescope field with a warm tint.",
        "m11": "A hazy patch in binoculars, rich in a telescope.",
        "m31": "A grey oval smudge; look slightly off-centre.",
        "m33": "Large and faint: a true dark-sky target.",
        "m51": "Spiral structure emerges in an 8-inch scope.",
        "m74": "A low-surface-brightness challenge for dark skies.",
        "m101": "Large with low surface brightness; use a dark site.",
        "m104": "An edge-on galaxy with a distinctive dust lane.",
        "m63": "Bright core and fainter arms in a 6-inch scope.",
        "m83": "Face-on barred spiral; best from southern latitudes.",
        "mizar-alcor": "A classic naked-eye pair; Mizar itself is a quadruple.",
        "epsilon-lyrae": "The Double Double: each visible pair splits again in a scope.",
        "albireo": "A beautiful blue-and-gold binary in small optics.",
        "castor": "An easy small-telescope double in Gemini.",
        "rigel": "Brilliant blue supergiant with a difficult companion.",
        "betelgeuse": "Its orange colour and changing brightness are unmistakable.",
        "antares": "Ruby-red supergiant with a difficult blue companion.",
        "polaris": "The north-pole guide star; its companion suits a small scope.",
    ]
}

private enum DictionaryEquipmentFilter: String, CaseIterable, Identifiable {
    case all = "Any equipment"
    case phone = "Eyes / phone"
    case binoculars = "Binoculars"
    case telescope = "Telescope"

    var id: String { rawValue }

    func includes(_ minimum: Equipment) -> Bool {
        switch self {
        case .all: true
        case .phone: minimum == .phone
        case .binoculars: minimum != .telescope
        case .telescope: true
        }
    }
}

private extension Equipment {
    var dictionaryLabel: String { self == .phone ? "Naked eye / phone" : label }
}

private enum DictionaryTimeFilter: String, CaseIterable, Identifiable {
    case any = "Any time"
    case tonight = "Tonight"
    case week = "Next 7 nights"

    var id: String { rawValue }
}

private struct DictionaryObject: Identifiable, Sendable {
    enum Position: Sendable {
        case fixed(raHours: Double, decDeg: Double)
        case movingBody(String)
    }

    let id: String
    let name: String
    let aliases: [String]
    let kind: String
    let constellation: String?
    let magnitude: Double?
    let sizeDeg: Double?
    let position: Position
    let minimumEquipment: Equipment
    let recommendedEquipment: Equipment
    let description: String

    static let catalog: [DictionaryObject] = {
        let stars = Catalog.stars.map { star in
            DictionaryObject(
                id: "star-\(star.id)", name: star.name,
                aliases: [star.id, "HR \(star.id)", star.constellation], kind: "Star",
                constellation: star.constellation, magnitude: star.magnitude, sizeDeg: nil,
                position: .fixed(raHours: star.raHours, decDeg: star.decDeg),
                minimumEquipment: star.magnitude <= Equipment.phone.limitingMagnitude ? .phone : .binoculars,
                recommendedEquipment: .binoculars,
                description: "\(star.name) is a star in \(star.constellation), with apparent visual magnitude \(star.magnitude.formatted(.number.precision(.fractionLength(1)))). A dark, transparent sky makes fainter stars easier to see."
            )
        }
        let deepSky = Catalog.deepSky.map { object in
            let constellation = DeepSkyConstellations.byID[object.id]
            let minimum = minimumEquipment(for: object)
            let designation = messierAliases(for: object)
            let summary = DictionaryObjectDescriptions.byID[object.id]
                ?? "A \(object.type) target\(constellation.map { " in \($0)" } ?? "") in Atlas's deep-sky catalog. Its listed total visual magnitude is \(object.magnitude.formatted(.number.precision(.fractionLength(1)))) and its catalogued size is about \(object.sizeDeg.formatted(.number.precision(.fractionLength(2))))°. Extended objects can look fainter than their total magnitude suggests."
            return DictionaryObject(
                id: object.id, name: object.name, aliases: [object.id] + designation,
                kind: object.type.capitalized, constellation: constellation,
                magnitude: object.magnitude, sizeDeg: object.sizeDeg,
                position: .fixed(raHours: object.raHours, decDeg: object.decDeg),
                minimumEquipment: minimum,
                recommendedEquipment: minimum == .phone ? .binoculars : .telescope,
                description: summary
            )
        }
        let bodies = ["moon", "mercury", "venus", "mars", "jupiter", "saturn"].map { body in
            let name = body == "moon" ? "The Moon" : body.capitalized
            let kind = body == "moon" ? "Natural satellite" : "Planet"
            let description = body == "moon"
                ? "Earth's Moon changes phase and position from night to night. The unaided eye is enough; binoculars show broad lunar features. Never use unfiltered optics on the Sun."
                : "\(name) is a moving solar-system target. Atlas calculates its approximate position with the native ephemeris; the best viewing time changes with date and location. Never point unfiltered optics at the Sun."
            return DictionaryObject(
                id: "body-\(body)", name: name, aliases: [body, name], kind: kind,
                constellation: nil, magnitude: nil, sizeDeg: nil,
                position: .movingBody(body), minimumEquipment: .phone,
                recommendedEquipment: body == "moon" ? .binoculars : .phone,
                description: description
            )
        }
        return (bodies + stars + deepSky).sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }()

    static let byID = Dictionary(catalog.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })

    var searchText: String {
        ([name, id, kind, constellation ?? ""] + aliases).joined(separator: " ")
    }

    var symbol: String {
        if id == "body-moon" { return "moon.fill" }
        if id.hasPrefix("body-") { return "globe.americas.fill" }
        if id.hasPrefix("star-") { return "star.fill" }
        return "sparkles"
    }

    private static let nakedEyeDeepSkyIDs: Set<String> = [
        "m6", "m7", "m24", "m25", "m31", "m34", "m35", "m39", "m41", "m42", "m44", "m45", "m47",
        "ngc3372", "omega-centauri",
    ]

    private static func minimumEquipment(for object: DeepSkyObject) -> Equipment {
        if nakedEyeDeepSkyIDs.contains(object.id) { return .phone }
        let type = object.type.lowercased()
        let binocularTarget = object.magnitude <= 6.8 && object.sizeDeg >= 0.12
            && (type.contains("cluster") || type.contains("nebula") || type.contains("galaxy"))
        return binocularTarget ? .binoculars : .telescope
    }

    private static func messierAliases(for object: DeepSkyObject) -> [String] {
        guard object.id.first == "m", let number = Int(object.id.dropFirst()) else {
            if object.id.hasPrefix("ngc"), let number = Int(object.id.dropFirst(3)) { return ["NGC \(number)"] }
            return []
        }
        return ["M\(number)", "Messier \(number)", "Messier\(number)"]
    }
}

private enum DictionaryVisibilityStatus: String, Sendable {
    case visible
    case belowHorizon = "below_horizon"
    case tooLow = "too_low"
    case noDarkWindow = "no_dark_window"
    case unsupported
    case noLocation = "no_location"
}

private enum DictionaryWeatherStatus: Sendable {
    case clear(cloud: Double, rain: Double)
    case cloudy
    case unavailable
    case failed(ForecastFailureReason)
    case beyondForecast
}

private struct DictionaryVisibility: Sendable {
    let status: DictionaryVisibilityStatus
    let window: SkyObservingWindow?
    let weather: DictionaryWeatherStatus?

    static func calculate(_ object: DictionaryObject, now: Date, place: Place?, forecast: ViewingForecast?,
                          failureReason: ForecastFailureReason?) -> DictionaryVisibility {
        guard let place else { return DictionaryVisibility(status: .noLocation, window: nil, weather: nil) }
        let result: SkyObservingWindowResult
        switch object.position {
        case let .fixed(raHours, decDeg):
            result = SkyVisibilityWindow.next(raHours: raHours, decDeg: decDeg, after: now,
                                              latitude: place.latitude, longitude: place.longitude,
                                              timeZone: place.timeZone)
        case let .movingBody(body):
            result = SkyVisibilityWindow.next(positionAt: { date in
                SkyPhotoIdentifier.namedBodyPosition(body, at: date, latitude: place.latitude, longitude: place.longitude)
            }, after: now, latitude: place.latitude, longitude: place.longitude, timeZone: place.timeZone)
        }

        switch result {
        case let .found(window):
            return DictionaryVisibility(status: .visible, window: window,
                                         weather: weatherStatus(at: window.start, forecast: forecast, failureReason: failureReason))
        case .belowHorizon: return DictionaryVisibility(status: .belowHorizon, window: nil, weather: nil)
        case .tooLow: return DictionaryVisibility(status: .tooLow, window: nil, weather: nil)
        case .noDarkWindow: return DictionaryVisibility(status: .noDarkWindow, window: nil, weather: nil)
        case .unsupported: return DictionaryVisibility(status: .unsupported, window: nil, weather: nil)
        case .noLocation: return DictionaryVisibility(status: .noLocation, window: nil, weather: nil)
        }
    }

    private static func weatherStatus(at date: Date, forecast: ViewingForecast?,
                                      failureReason: ForecastFailureReason?) -> DictionaryWeatherStatus {
        guard let forecast else { return failureReason.map(DictionaryWeatherStatus.failed) ?? .unavailable }
        guard let first = forecast.hours.map(\.start).min(), let last = forecast.hours.map(\.start).max() else { return .unavailable }
        guard date >= first.addingTimeInterval(-3600), date <= last.addingTimeInterval(3600) else { return .beyondForecast }
        guard let hour = forecast.hours.min(by: { abs($0.start.timeIntervalSince(date)) < abs($1.start.timeIntervalSince(date)) }),
              abs(hour.start.timeIntervalSince(date)) <= 55 * 60 else { return .unavailable }
        if hour.cloudCoverPct <= 55 && hour.precipitationChancePct <= 25 {
            return .clear(cloud: hour.cloudCoverPct, rain: hour.precipitationChancePct)
        }
        return .cloudy
    }

    var analyticsReason: String { status.rawValue }

    var weatherText: String? {
        switch weather {
        case let .clear(cloud, rain): "Cloud forecast: \(Int(cloud.rounded()))% · rain \(Int(rain.rounded()))%"
        case .cloudy: "Cloud or rain may block the view during this window."
        case .unavailable: "Cloud forecast unavailable; the sky position is still calculated."
        case let .failed(reason): "\(reason.description) The sky position is still calculated."
        case .beyondForecast: "This window is beyond the weather forecast period."
        case nil: nil
        }
    }
}

struct SkyDictionaryView: View {
    let tonight: TonightModel
    let savedTargets: SavedSkyTargetState
    let accountID: String?
    let equipment: Equipment

    @State private var query = ""
    @State private var typeFilter: String?
    @State private var constellationFilter: String?
    @State private var equipmentFilter: DictionaryEquipmentFilter = .all
    @State private var timeFilter: DictionaryTimeFilter = .any
    @State private var visibilityByID: [String: DictionaryVisibility] = [:]
    @State private var isCalculatingVisibility = false
    @State private var selectedObject: DictionaryObject?

    private var types: [String] { Array(Set(DictionaryObject.catalog.map(\.kind))).sorted() }
    private var constellations: [String] {
        Array(Set(DictionaryObject.catalog.compactMap(\.constellation))).sorted()
    }

    private var objects: [DictionaryObject] {
        let now = Date()
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = tonight.place?.timeZone ?? .current
        let tonightEnd = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) ?? now.addingTimeInterval(86400)
        let weekEnd = calendar.date(byAdding: .day, value: 7, to: now) ?? now.addingTimeInterval(7 * 86400)

        return DictionaryObject.catalog.filter { object in
            (typeFilter == nil || object.kind == typeFilter)
                && (constellationFilter == nil || object.constellation == constellationFilter)
                && equipmentFilter.includes(object.minimumEquipment)
                && (query.isEmpty || object.searchText.localizedCaseInsensitiveContains(query))
                && matchesTimeFilter(object, now: now, tonightEnd: tonightEnd, weekEnd: weekEnd)
        }
    }

    private var visibilityContextKey: String {
        guard let place = tonight.place else { return "no-place" }
        let forecast = tonight.forecast
        return "\(place.latitude),\(place.longitude),\(place.timeZone.identifier),\(place.isFallback),\(forecast?.hours.count ?? 0),\(forecast?.hours.first?.start.timeIntervalSince1970 ?? 0),\(tonight.forecastFailureReason?.rawValue ?? "none")"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    AtlasPageHeader(title: "Sky dictionary", eyebrow: "Your night sky",
                                    subtitle: "Explore stars, planets and deep-sky objects. Visibility uses local sky geometry; cloud forecasts are shown separately.")

                    NavigationLink {
                        MeteorShowerGuideView(tonight: tonight)
                    } label: {
                        Label("Meteor showers", systemImage: "sparkles")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                            .frame(maxWidth: .infinity, alignment: .leading).padding(13)
                            .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
                    }
                    .accessibilityIdentifier("library-meteor-showers")

                    exploreSkyLink

                    NavigationLink {
                        FullSkyMapView(place: tonight.place, equipment: equipment) { id in
                            let savedID = Catalog.stars.contains(where: { $0.id == id }) ? "star-\(id)" : id
                            savedTargets.setSaved(true, id: savedID, accountID: accountID)
                        }
                    } label: {
                        Label("Full Sky Map", systemImage: "globe.americas.fill")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                            .frame(maxWidth: .infinity, alignment: .leading).padding(13)
                            .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
                    }
                    .accessibilityIdentifier("dictionary-full-sky-map")
                    .accessibilityHint("Open a sky chart with current positions and a full-sky view including objects below the horizon")

                    filterControls

                    if tonight.place?.isFallback == true {
                        Label("Location unavailable. Times use the fallback location \(tonight.place?.name ?? "") until you choose a local one.", systemImage: "location.slash")
                            .font(.caption).foregroundStyle(Brand.muted)
                            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                            .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
                    }

                    HStack {
                        Text("\(objects.count) OF \(DictionaryObject.catalog.count) OBJECTS")
                            .font(.mono(10)).tracking(1).foregroundStyle(Brand.muted)
                        Spacer()
                        if isCalculatingVisibility {
                            ProgressView().controlSize(.small)
                            Text("Calculating local sky")
                                .font(.caption2).foregroundStyle(Brand.muted)
                        }
                    }

                    if objects.isEmpty {
                        ContentUnavailableView("No matching objects", systemImage: "magnifyingglass", description: Text("Try clearing one or more filters."))
                    } else {
                        LazyVStack(spacing: 10) {
                            ForEach(objects) { object in
                                Button {
                                    selectedObject = object
                                    trackObjectOpened(object)
                                } label: {
                                    DictionaryObjectCard(object: object, visibility: visibilityByID[object.id], timeZone: tonight.place?.timeZone ?? .current)
                                }
                                .buttonStyle(.plain)
                                .accessibilityIdentifier("dictionary-object-\(object.id)")
                            }
                        }
                    }

                    HStack(spacing: 8) {
                        Text("Catalog sources")
                        Link("CDS / VizieR", destination: URL(string: "https://doi.org/10.26093/cds/vizier")!)
                        Text("·")
                        Link("OpenNGC · CC BY-SA 4.0", destination: URL(string: "https://github.com/mattiaverga/OpenNGC")!)
                    }
                    .font(.caption2).foregroundStyle(Brand.muted).padding(.vertical, 8)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 16)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
            }
            .background(Brand.bg.ignoresSafeArea())
            .searchable(text: $query, prompt: "Search names, aliases, types, constellations")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { dismissSearchKeyboard() }
                }
            }
            .onAppear { Analytics.capture(.dictionaryOpened, ["catalog_count": DictionaryObject.catalog.count]) }
            .onChange(of: typeFilter) { _, value in trackFilter("type", value: value ?? "all") }
            .onChange(of: constellationFilter) { _, value in trackFilter("constellation", value: value ?? "all") }
            .onChange(of: equipmentFilter) { _, value in trackFilter("equipment", value: value.rawValue) }
            .onChange(of: timeFilter) { _, value in trackFilter("visibility_time", value: value.rawValue) }
            .task(id: visibilityContextKey) { await calculateVisibility() }
            .sheet(item: $selectedObject) { object in
                DictionaryObjectDetail(object: object, visibility: visibilityByID[object.id], timeZone: tonight.place?.timeZone ?? .current,
                                       locationName: tonight.place?.name, isFallbackLocation: tonight.place?.isFallback ?? false,
                                       forecastAvailable: tonight.forecast != nil,
                                       forecastFailureReason: tonight.forecastFailureReason,
                                       isSaved: savedTargets.binding(for: object.id, accountID: accountID))
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
    }

    // Keep this destination outside the main dictionary ViewBuilder so the
    // compiler does not need to infer the entire dictionary and observing feed at once.
    private var exploreSkyLink: some View {
        NavigationLink {
            TonightTargetsView(tonight: tonight, equipment: equipment,
                               shortlisted: Set(savedTargets.ids(for: accountID)))
        } label: {
            Label("Explore your sky", systemImage: "sparkles")
                .font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                .frame(maxWidth: .infinity, alignment: .leading).padding(13)
                .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
        }
        .accessibilityIdentifier("dictionary-explore-sky")
        .accessibilityHint("Browse tonight’s observing targets")
    }

    private var filterControls: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                Menu {
                    Button("Any type") { typeFilter = nil }
                    ForEach(types, id: \.self) { value in Button(value) { typeFilter = value } }
                } label: { filterLabel(typeFilter ?? "Type") }

                Menu {
                    Button("Any constellation") { constellationFilter = nil }
                    ForEach(constellations, id: \.self) { value in Button(value) { constellationFilter = value } }
                } label: { filterLabel(constellationFilter ?? "Constellation") }

                Menu {
                    ForEach(DictionaryEquipmentFilter.allCases) { value in Button(value.rawValue) { equipmentFilter = value } }
                } label: { filterLabel(equipmentFilter.rawValue) }

                Menu {
                    ForEach(DictionaryTimeFilter.allCases) { value in Button(value.rawValue) { timeFilter = value } }
                } label: { filterLabel(timeFilter.rawValue) }

                if hasFilters {
                    Button("Reset") { resetFilters() }
                        .font(.caption.weight(.semibold)).foregroundStyle(Brand.violet)
                        .accessibilityIdentifier("dictionary-reset-filters")
                }
            }
        }
    }

    private var hasFilters: Bool {
        !query.isEmpty || typeFilter != nil || constellationFilter != nil || equipmentFilter != .all || timeFilter != .any
    }

    private func filterLabel(_ title: String) -> some View {
        HStack(spacing: 5) {
            Text(title).lineLimit(1)
            Image(systemName: "chevron.down").font(.system(size: 9, weight: .semibold))
        }
        .font(.caption.weight(.medium)).foregroundStyle(Brand.ink)
        .padding(.horizontal, 11).padding(.vertical, 9)
        .background(Brand.surface, in: Capsule()).overlay(Capsule().stroke(Brand.line, lineWidth: 1))
    }

    private func resetFilters() {
        query = ""
        typeFilter = nil
        constellationFilter = nil
        equipmentFilter = .all
        timeFilter = .any
    }

    private func matchesTimeFilter(_ object: DictionaryObject, now: Date, tonightEnd: Date, weekEnd: Date) -> Bool {
        guard timeFilter != .any else { return true }
        guard let visibility = visibilityByID[object.id], let window = visibility.window else { return isCalculatingVisibility }
        return switch timeFilter {
        case .any: true
        case .tonight: window.start < tonightEnd
        case .week: window.start < weekEnd
        }
    }

    private func calculateVisibility() async {
        guard let place = tonight.place else {
            visibilityByID = Dictionary(uniqueKeysWithValues: DictionaryObject.catalog.map {
                ($0.id, DictionaryVisibility(status: .noLocation, window: nil, weather: nil))
            })
            isCalculatingVisibility = false
            return
        }
        isCalculatingVisibility = true
        let now = Date()
        let forecast = tonight.forecast
        let failureReason = tonight.forecastFailureReason
        let catalog = DictionaryObject.catalog
        let calculated = await Task.detached(priority: .userInitiated) {
            Dictionary(uniqueKeysWithValues: catalog.map { object in
                (object.id, DictionaryVisibility.calculate(object, now: now, place: place, forecast: forecast,
                                                           failureReason: failureReason))
            })
        }.value
        guard !Task.isCancelled else { return }
        visibilityByID = calculated
        isCalculatingVisibility = false
    }

    private func trackFilter(_ dimension: String, value: String) {
        Analytics.capture(.dictionaryFilterChanged, ["filter": dimension, "value": value])
    }

    private func trackObjectOpened(_ object: DictionaryObject) {
        Analytics.capture(.dictionaryObjectOpened, ["type": object.kind, "minimum_equipment": object.minimumEquipment.rawValue])
    }

    private func dismissSearchKeyboard() {
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
    }
}

/// The Sky Guide and Tonight tab share the real equipment-aware local
/// observing feed. This keeps the dictionary route useful even on quiet nights.
private struct TonightTargetsView: View {
    let tonight: TonightModel
    let equipment: Equipment
    let shortlisted: Set<String>
    @State private var selectedEvent: SkyEvent?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                AtlasPageHeader(title: "Explore your sky", eyebrow: tonight.place?.name ?? "Your local sky",
                                subtitle: "Find observing targets with your equipment and local sky conditions.")
                if let plan = tonight.plan {
                    ObservingFeedSection(plan: plan, forecast: tonight.forecast,
                                         equipment: equipment, interests: [],
                                         shortlisted: shortlisted) { event in
                        selectedEvent = event
                    }
                    .accessibilityIdentifier("dictionary-observing-feed")
                } else {
                    VStack(alignment: .leading, spacing: 8) {
                        ProgressView()
                        Text("Finding your local sky…").foregroundStyle(Brand.muted)
                    }
                }
            }
            .padding(16).frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
        .background(Brand.bg.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $selectedEvent) { event in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    AtlasPageHeader(title: event.title, eyebrow: "Observing target")
                    Text(event.startsAt.formatted(Date.FormatStyle(timeZone: tonight.plan?.timeZone ?? .current)
                        .weekday(.wide).day().month(.abbreviated).hour().minute()))
                        .font(.subheadline).foregroundStyle(Brand.muted)
                    Text(event.description).foregroundStyle(Brand.ink)
                    if let content = event.content {
                        Text(content).foregroundStyle(Brand.ink)
                    }
                }
                .padding(16).frame(maxWidth: 640).frame(maxWidth: .infinity, alignment: .leading)
            }
            .background(Brand.bg)
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
    }
}

private struct DictionaryObjectCard: View {
    let object: DictionaryObject
    let visibility: DictionaryVisibility?
    let timeZone: TimeZone

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: object.symbol)
                .font(.system(size: 18, weight: .medium)).foregroundStyle(Brand.violet)
                .frame(width: 38, height: 38).background(Brand.violetWash, in: RoundedRectangle(cornerRadius: 12))
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline) {
                    Text(object.name).font(.headline).foregroundStyle(Brand.ink)
                    Spacer(minLength: 8)
                    Text(object.minimumEquipment.dictionaryLabel.uppercased())
                        .font(.mono(8)).tracking(0.4).foregroundStyle(Brand.green)
                }
                Text([object.kind, object.constellation].compactMap { $0 }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(Brand.muted)
                HStack(spacing: 8) {
                    if let magnitude = object.magnitude { Text("Mag \(magnitude, specifier: "%.1f")") }
                    if let size = object.sizeDeg { Text("· \(size, specifier: "%.2f")°") }
                }
                .font(.caption2).foregroundStyle(Brand.muted)
                if let visibility {
                    Text(visibility.status == .visible ? "Next: \(windowText(visibility.window, zone: timeZone))" : visibility.status.statusText)
                        .font(.caption.weight(.medium)).foregroundStyle(Brand.violet).padding(.top, 2)
                } else {
                    Text("Calculating local visibility…").font(.caption).foregroundStyle(Brand.muted)
                }
            }
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Brand.line, lineWidth: 1))
        .contentShape(RoundedRectangle(cornerRadius: 16))
        .accessibilityElement(children: .combine)
        .accessibilityHint("Show object details and equipment guidance")
    }
}

private struct DictionaryObjectDetail: View {
    @Environment(\.dismiss) private var dismiss
    @State private var reportedVisibilityReason: String?

    let object: DictionaryObject
    let visibility: DictionaryVisibility?
    let timeZone: TimeZone
    let locationName: String?
    let isFallbackLocation: Bool
    let forecastAvailable: Bool
    let forecastFailureReason: ForecastFailureReason?
    @Binding var isSaved: Bool

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 7) {
                        Text(object.kind.uppercased()).font(.mono(10)).tracking(1.2).foregroundStyle(Brand.violet)
                        Text(object.name).font(.serif(30)).foregroundStyle(Brand.ink)
                        Text([object.constellation, magnitudeText].compactMap { $0 }.joined(separator: " · "))
                            .font(.subheadline).foregroundStyle(Brand.muted)
                    }

                    Button {
                        isSaved.toggle()
                    } label: {
                        Label(isSaved ? "Remove from feed" : "Add to my feed",
                              systemImage: isSaved ? "bookmark.fill" : "bookmark")
                    }
                    .buttonStyle(.bordered)
                    .tint(Brand.violet)
                    .accessibilityIdentifier("dictionary-save-to-feed")
                    .accessibilityHint(isSaved ? "Removes this object from Tonight." : "Adds this object to your saved targets in Tonight.")

                    Text(object.description).font(.body).foregroundStyle(Brand.ink).fixedSize(horizontal: false, vertical: true)

                    VStack(alignment: .leading, spacing: 11) {
                        Text("EQUIPMENT GUIDE").font(.mono(10)).tracking(1).foregroundStyle(Brand.violet)
                        equipmentRow("Minimum in suitable conditions", value: object.minimumEquipment.dictionaryLabel)
                        equipmentRow("Recommended", value: object.recommendedEquipment.dictionaryLabel)
                        Text("Rule of thumb from Atlas's magnitude and target-size limits. Real visibility depends on aperture, light pollution, transparency, eyesight, and surface brightness; these are not guarantees.")
                            .font(.caption).foregroundStyle(Brand.muted)
                    }
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Brand.surface, in: RoundedRectangle(cornerRadius: 16))

                    VStack(alignment: .leading, spacing: 7) {
                        Text("NEXT OBSERVING WINDOW").font(.mono(10)).tracking(1).foregroundStyle(Brand.violet)
                        if let visibility {
                            if visibility.status == .visible, let window = visibility.window {
                                Text(windowText(window, zone: timeZone)).font(.headline).foregroundStyle(Brand.ink)
                                if let locationName {
                                    Text(isFallbackLocation ? "Approximate location: \(locationName). Choose a local location for accurate times." : "For \(locationName), with the target above 15° and the Sun below civil twilight. Geometry is sampled every 30 minutes; horizon obstructions and light pollution are not included.")
                                        .font(.caption).foregroundStyle(Brand.muted)
                                }
                                if let weather = visibility.weatherText {
                                    Text(weather).font(.caption).foregroundStyle(Brand.muted)
                                }
                            } else {
                                Text(visibility.status.statusText).font(.subheadline.weight(.medium)).foregroundStyle(Brand.ink)
                                if let locationName { Text("Location: \(locationName)").font(.caption).foregroundStyle(Brand.muted) }
                            }
                        } else {
                            Text("Calculating local sky position…").font(.subheadline).foregroundStyle(Brand.muted)
                        }
                    }
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Brand.surface, in: RoundedRectangle(cornerRadius: 16))
                }
                .padding(16)
            }
            .background(Brand.bg.ignoresSafeArea())
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } }
            }
            .task(id: visibility?.analyticsReason) {
                guard let visibility, reportedVisibilityReason != visibility.analyticsReason else { return }
                reportedVisibilityReason = visibility.analyticsReason
                Analytics.capture(.dictionaryVisibilityResult, [
                    "reason": visibility.analyticsReason,
                    "forecast_status": forecastAvailable ? "available" : "unavailable",
                    "forecast_reason": forecastAvailable ? "available" : (forecastFailureReason?.rawValue ?? "unknown_error"),
                    "location_status": isFallbackLocation ? "fallback" : (locationName == nil ? "unavailable" : "available"),
                ])
            }
        }
    }

    private var magnitudeText: String? { object.magnitude.map { "mag \($0.formatted(.number.precision(.fractionLength(1))))" } }

    private func equipmentRow(_ title: String, value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(.subheadline).foregroundStyle(Brand.muted)
            Spacer()
            Text(value).font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
        }
    }
}


/// Shared between the dictionary and Tonight, so both views change immediately on a save.
@Observable @MainActor
final class SavedSkyTargetState {
    private let store = SavedCatalogTargets()
    private var recent: [String: [String]] = [:]
    private var refreshing: Set<String> = []
    private weak var session: SessionStore?
    private var client: PocketBaseClient?

    private func scope(_ id: String?) -> String { id.map { "account.\($0)" } ?? "guest" }

    func ids(for accountID: String?) -> [String] {
        if let cached = recent[scope(accountID)] { return cached }
        if let accountID { return store.syncState(accountID: accountID).ids }
        return store.ids(for: nil)
    }

    func binding(for id: String, accountID: String?) -> Binding<Bool> {
        Binding(get: { self.ids(for: accountID).contains(id) },
                set: { self.setSaved($0, id: id, accountID: accountID) })
    }

    func setSaved(_ saved: Bool, id: String, accountID: String?) {
        guard let accountID else {
            store.setSaved(saved, id: id, accountID: nil)
            recent[scope(nil)] = store.ids(for: nil)
            return
        }
        var local = store.syncState(accountID: accountID)
        local.edit(id: id, saved: saved)
        store.saveSyncState(local, accountID: accountID)
        recent[scope(accountID)] = local.ids
        Task { await sync(accountID: accountID) }
    }

    func connect(session: SessionStore, client: PocketBaseClient) {
        self.session = session
        self.client = client
    }

    func sync(accountID: String) async {
        guard let client, let session, let token = session.bearerToken,
              session.userID == accountID, client.token == token,
              refreshing.insert(accountID).inserted else { return }
        defer { refreshing.remove(accountID) }
        func stillOwns() -> Bool {
            !Task.isCancelled && session.userID == accountID && session.bearerToken == token && client.token == token
        }
        do {
            let remote = try await client.catalogTargetOperations(accountID: accountID)
            guard stillOwns() else { return }
            var local = store.syncState(accountID: accountID)
            local.merge(remote)
            store.saveSyncState(local, accountID: accountID)
            recent[scope(accountID)] = local.ids
            let received = Set(remote.map(\.key))
            for (id, operation) in local.pending {
                guard stillOwns() else { return }
                if !received.contains(operation.key) && local.latest[id]?.key == operation.key {
                    try await client.putCatalogTargetOperation(operation, accountID: accountID)
                }
                guard stillOwns() else { return }
                var current = store.syncState(accountID: accountID)
                current.acknowledge(id: id, key: operation.key)
                store.saveSyncState(current, accountID: accountID)
            }
        } catch {
            // Keep local state and queued edits when auth or the network is unavailable.
        }
    }
}

struct SavedSkyTargetsSection: View {
    let tonight: TonightModel
    let savedTargets: SavedSkyTargetState
    let accountID: String?
    let extended: Bool

    @State private var expanded = false
    @State private var selected: DictionaryObject?

    private var objects: [DictionaryObject] { savedTargets.ids(for: accountID).compactMap { DictionaryObject.byID[$0] } }

    var body: some View {
        if !objects.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                SectionHead(kicker: "Saved targets", trailing: "\(objects.count) saved")
                    .accessibilityIdentifier("tonight-saved-targets")
                ForEach(expanded || extended ? objects : Array(objects.prefix(3))) { object in
                    Button { selected = object } label: {
                        HStack(spacing: 12) {
                            IconTile(symbol: object.symbol)
                            VStack(alignment: .leading, spacing: 4) {
                                Text(object.name).font(.headline).foregroundStyle(Brand.ink)
                                Text("Minimum: \(object.minimumEquipment.dictionaryLabel)")
                                    .font(.caption).foregroundStyle(Brand.muted)
                            }
                            Spacer(minLength: 8)
                            Image(systemName: "chevron.right").font(.caption).foregroundStyle(Brand.muted)
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .brandCard()
                    }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("tonight-saved-target-\(object.id)")
                }
                if objects.count > 3, !extended {
                    ExpandButton(title: expanded ? "Show fewer saved targets" : "Show all \(objects.count) saved targets",
                                 expanded: expanded) {
                        withAnimation(.smooth(duration: 0.25)) { expanded.toggle() }
                    }
                    .accessibilityIdentifier("tonight-expand-saved-targets")
                }
            }
            .padding(.top, 16)
            .sheet(item: $selected) { object in
                SavedSkyTargetDetail(tonight: tonight, object: object,
                                     isSaved: savedTargets.binding(for: object.id, accountID: accountID))
                    .presentationDetents([.medium, .large])
                    .presentationDragIndicator(.visible)
            }
        }
    }
}

private struct SavedSkyTargetDetail: View {
    let tonight: TonightModel
    let object: DictionaryObject
    @Binding var isSaved: Bool
    @State private var visibility: DictionaryVisibility?

    var body: some View {
        DictionaryObjectDetail(object: object, visibility: visibility, timeZone: tonight.place?.timeZone ?? .current,
                               locationName: tonight.place?.name, isFallbackLocation: tonight.place?.isFallback ?? false,
                               forecastAvailable: tonight.forecast != nil, forecastFailureReason: tonight.forecastFailureReason,
                               isSaved: $isSaved)
            .task {
                let now = Date()
                let place = tonight.place
                let forecast = tonight.forecast
                let reason = tonight.forecastFailureReason
                let result = await Task.detached(priority: .userInitiated) {
                    DictionaryVisibility.calculate(object, now: now, place: place, forecast: forecast, failureReason: reason)
                }.value
                if !Task.isCancelled { visibility = result }
            }
    }
}

private extension DictionaryVisibilityStatus {
    var statusText: String {
        switch self {
        case .visible: "A dark-sky window is available."
        case .belowHorizon: "Below the horizon all year at this latitude."
        case .tooLow: "Never rises high enough above the horizon here."
        case .noDarkWindow: "No dark, high-enough window found in the next year."
        case .unsupported: "Atlas cannot calculate this object's position yet."
        case .noLocation: "Choose a location to calculate local visibility."
        }
    }
}

extension ForecastFailureReason {
    var description: String {
        switch self {
        case .timeout: "Cloud forecast request timed out."
        case .networkError: "Cloud forecast could not connect to the weather service."
        case .serviceResponse: "The weather service returned an error."
        case .invalidResponse: "The weather service returned data Atlas could not read."
        case .unknownError: "The cloud forecast could not be loaded."
        }
    }
}

private func windowText(_ window: SkyObservingWindow?, zone: TimeZone) -> String {
    guard let window else { return "No estimated window" }
    let date = DateFormatter()
    date.locale = .current
    date.timeZone = zone
    date.dateFormat = "EEE, MMM d"
    let time = DateFormatter()
    time.locale = .current
    time.timeZone = zone
    time.dateFormat = "h:mm a"
    return "Approx. \(date.string(from: window.start)) · \(time.string(from: window.start))–\(time.string(from: window.end))"
}
