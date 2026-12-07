import AtlasCore
import SwiftUI

private enum SkyDictionaryCategory: String, CaseIterable, Identifiable {
    case all = "All"
    case stars = "Stars"
    case planets = "Planets"
    case deepSky = "Deep sky"
    case moon = "Moon"

    var id: String { rawValue }
}

private struct DictionaryObject: Identifiable {
    private static let nakedEyeDeepSkyIDs: Set<String> = [
        "m6", "m7", "m24", "m25", "m31", "m34", "m35", "m39", "m41", "m42", "m44", "m45", "m47",
        "ngc3372", "omega-centauri",
    ]

    enum Position {
        case fixed(raHours: Double, decDeg: Double)
        case movingBody(String)
    }

    let id: String
    let name: String
    let kind: String
    let detail: String
    let magnitude: Double?
    let position: Position
    let nakedEye: Bool

    static var catalog: [DictionaryObject] {
        let stars = Catalog.stars.map { star in
            DictionaryObject(id: "star-\(star.id)", name: star.name, kind: "Star", detail: star.constellation,
                             magnitude: star.magnitude, position: .fixed(raHours: star.raHours, decDeg: star.decDeg), nakedEye: star.magnitude <= 6.5)
        }
        let deepSky = Catalog.deepSky.map { object in
            DictionaryObject(id: "deep-\(object.id)", name: object.name, kind: object.type.capitalized,
                             detail: String(format: "%@ · %.2f° across", object.type.capitalized, object.sizeDeg),
                             magnitude: object.magnitude, position: .fixed(raHours: object.raHours, decDeg: object.decDeg),
                             nakedEye: Self.nakedEyeDeepSkyIDs.contains(object.id))
        }
        let bodies = ["moon", "mercury", "venus", "mars", "jupiter", "saturn"].map { body in
            let name = body == "moon" ? "The Moon" : body.capitalized
            let kind = body == "moon" ? "Natural satellite" : "Planet"
            let detail = body == "moon" ? "Earth’s Moon" : "Solar system · naked eye"
            return DictionaryObject(id: "body-\(body)", name: name, kind: kind, detail: detail,
                                    magnitude: nil, position: .movingBody(body), nakedEye: true)
        }
        return (bodies + stars + deepSky).sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    var category: SkyDictionaryCategory {
        if id == "body-moon" { return .moon }
        if id.hasPrefix("body-") { return .planets }
        if id.hasPrefix("star-") { return .stars }
        if id.hasPrefix("deep-") { return .deepSky }
        return .planets
    }

    func horizontal(at date: Date, latitude: Double, longitude: Double) -> HorizontalPosition {
        switch position {
        case let .fixed(raHours, decDeg):
            Astro.horizontal(raHours: raHours, decDeg: decDeg, at: date, latitude: latitude, longitude: longitude)
        case .movingBody(let name):
            SkyPhotoIdentifier.namedBodyPosition(name, at: date, latitude: latitude, longitude: longitude)
                ?? HorizontalPosition(altitudeDeg: -90, azimuthDeg: 0)
        }
    }
}

struct SkyDictionaryView: View {
    let tonight: TonightModel

    @State private var query = ""
    @State private var category: SkyDictionaryCategory = .all
    @State private var nakedEyeOnly = true

    private var objects: [DictionaryObject] {
        DictionaryObject.catalog.filter { object in
            (!nakedEyeOnly || object.nakedEye)
                && (category == .all || object.category == category)
                && (query.isEmpty || "\(object.name) \(object.kind) \(object.detail)".localizedCaseInsensitiveContains(query))
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 7) {
                        Text("YOUR NIGHT SKY")
                            .font(.mono(11))
                            .tracking(1.4)
                            .foregroundStyle(Brand.violet)
                        Text("Sky dictionary")
                            .font(.serif(30))
                            .foregroundStyle(Brand.ink)
                        Text("Browse objects in Atlas’s sky catalog and find the next clear night they rise above your horizon.")
                            .font(.subheadline)
                            .foregroundStyle(Brand.muted)
                    }

                    Picker("Object type", selection: $category) {
                        ForEach(SkyDictionaryCategory.allCases) { item in Text(item.rawValue).tag(item) }
                    }
                    .pickerStyle(.menu)

                    Toggle(isOn: $nakedEyeOnly) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Naked-eye objects")
                                .font(.subheadline.weight(.semibold))
                            Text("Visible under a dark, clear sky")
                                .font(.caption)
                                .foregroundStyle(Brand.muted)
                        }
                    }
                    .tint(Brand.violet)
                    .padding(14)
                    .background(Brand.surface, in: RoundedRectangle(cornerRadius: 16))

                    HStack {
                        Text("\(objects.count) OBJECTS")
                            .font(.mono(10))
                            .tracking(1)
                            .foregroundStyle(Brand.muted)
                        Spacer()
                        if tonight.forecast == nil { Text("Forecast unavailable").font(.caption2).foregroundStyle(Brand.muted) }
                    }

                    LazyVStack(spacing: 10) {
                        ForEach(objects) { object in
                            DictionaryObjectCard(object: object, tonight: tonight)
                        }
                    }
                }
                .padding(16)
            }
            .background(Brand.bg.ignoresSafeArea())
            .searchable(text: $query, prompt: "Search objects and constellations")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

private struct DictionaryObjectCard: View {
    let object: DictionaryObject
    let tonight: TonightModel

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(Brand.violet)
                .frame(width: 38, height: 38)
                .background(Brand.violetWash, in: RoundedRectangle(cornerRadius: 12))
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline) {
                    Text(object.name).font(.headline).foregroundStyle(Brand.ink)
                    Spacer(minLength: 8)
                    if object.nakedEye {
                        Text("NAKED EYE")
                            .font(.mono(8))
                            .tracking(0.4)
                            .foregroundStyle(Brand.green)
                    }
                }
                Text(object.detail).font(.caption).foregroundStyle(Brand.muted)
                HStack(spacing: 8) {
                    Text(object.kind)
                    if let magnitude = object.magnitude { Text("· Mag \(magnitude, specifier: "%.1f")") }
                }
                .font(.caption2)
                .foregroundStyle(Brand.muted)
                Text(nextVisibility)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(Brand.violet)
                    .padding(.top, 2)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Brand.line, lineWidth: 1))
        .accessibilityElement(children: .combine)
    }

    private var symbol: String {
        switch object.category {
        case .moon: "moon.fill"
        case .planets: "globe.americas.fill"
        case .stars: "star.fill"
        case .deepSky: "sparkles"
        case .all: "circle"
        }
    }

    private var nextVisibility: String {
        guard let forecast = tonight.forecast, let place = tonight.place else { return "Next visible night: forecast unavailable" }
        guard let date = SkyDictionaryVisibility.nextDate(for: object, forecast: forecast, place: place) else {
            return "No clear viewing window in this forecast"
        }
        let formatter = DateFormatter()
        formatter.locale = .current
        formatter.timeZone = place.timeZone
        formatter.dateFormat = "EEEE, MMM d"
        return "Next visible: \(formatter.string(from: date))"
    }
}

private enum SkyDictionaryVisibility {
    static func nextDate(for object: DictionaryObject, forecast: ViewingForecast, place: Place) -> Date? {
        let zone = forecast.timeZone.flatMap(TimeZone.init(identifier:)) ?? place.timeZone
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let dateFormatter = DateFormatter()
        dateFormatter.locale = Locale(identifier: "en_US_POSIX")
        dateFormatter.timeZone = zone
        dateFormatter.dateFormat = "yyyy-MM-dd"

        for night in forecast.nights {
            guard let localMidnight = dateFormatter.date(from: night.date),
                  let nextMorning = calendar.date(byAdding: .day, value: 1, to: localMidnight),
                  let evening = calendar.date(bySettingHour: 18, minute: 0, second: 0, of: localMidnight),
                  let morning = calendar.date(bySettingHour: 6, minute: 0, second: 0, of: nextMorning) else { continue }
            var sample = evening
            while sample < morning {
                if sample > Date(),
                   let hour = forecast.hours.min(by: { abs($0.start.timeIntervalSince(sample)) < abs($1.start.timeIntervalSince(sample)) }),
                   abs(hour.start.timeIntervalSince(sample)) <= 55 * 60,
                   hour.cloudCoverPct <= 55, hour.precipitationChancePct <= 25,
                   Astro.sunAltitude(at: sample, latitude: place.latitude, longitude: place.longitude) <= -6,
                   object.horizontal(at: sample, latitude: place.latitude, longitude: place.longitude).altitudeDeg >= 15 {
                    return localMidnight
                }
                sample = sample.addingTimeInterval(60 * 60)
            }
        }
        return nil
    }
}
