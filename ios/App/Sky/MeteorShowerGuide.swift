import AtlasCore
import SwiftUI

private struct ShowerCatalogue2026: Decodable {
    let version: String
    let source: URL
    let showers: [Shower2026]
}

private struct Shower2026: Identifiable, Decodable {
    let id: String
    let name: String
    let radiant: String
    let ra: Double
    let dec: Double
    let activityStart: String
    let activityEnd: String
    let peakUtcDate: String
    let nominalPeakUtc: String?
    let nominalPeakUtcRange: String?
    let zhr: Int

    var peakUTC: Date? { nominalPeakUtc.flatMap(ISO8601DateFormatter().date(from:)) }
    func date(_ string: String, ending: Bool = false) -> Date {
        let f = ISO8601DateFormatter()
        return f.date(from: string + (ending ? "T23:59:59Z" : "T00:00:00Z")) ?? .distantPast
    }
}

private enum ShowerCatalogue {
    static let value: ShowerCatalogue2026 = {
        guard let url = Bundle.main.url(forResource: "meteor-showers-2026", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let catalogue = try? JSONDecoder().decode(ShowerCatalogue2026.self, from: data) else {
            return ShowerCatalogue2026(version: "imo-2026-v1", source: URL(string: "https://www.imo.net/files/meteor-shower/cal2026.pdf")!, showers: [])
        }
        return catalogue
    }()
}

struct MeteorShowerGuideView: View {
    let tonight: TonightModel
    @State private var selected: Shower2026?

    private var currentShowers: [Shower2026] {
        ShowerCatalogue.value.showers.filter { $0.date($0.activityEnd, ending: true) >= Date() }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                AtlasPageHeader(title: "Meteor showers", eyebrow: ShowerCatalogue.value.version,
                                subtitle: "IMO 2026 activity dates and nominal maxima, with local sky geometry. Actual maxima vary.")
                if tonight.place?.isFallback != false {
                    Label("Choose a location to calculate a local dark viewing window.", systemImage: "location.slash")
                        .font(.caption).foregroundStyle(Brand.muted).padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
                }
                if currentShowers.isEmpty {
                    ContentUnavailableView("No remaining 2026 showers", systemImage: "moon.stars", description: Text("The next year-specific calendar is not in this catalogue yet."))
                } else {
                    ForEach(currentShowers) { shower in
                        Button { selected = shower } label: { showerCard(shower) }
                            .buttonStyle(.plain).accessibilityIdentifier("meteor-shower-\(shower.id)")
                    }
                }
                Link("International Meteor Organization · 2026 calendar", destination: ShowerCatalogue.value.source)
                    .font(.caption).foregroundStyle(Brand.muted).padding(.vertical, 8)
            }
            .padding(16).frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
        .background(Brand.bg.ignoresSafeArea())
        .sheet(item: $selected) { shower in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    AtlasPageHeader(title: shower.name, eyebrow: "Radiant in \(shower.radiant)", subtitle: "2026 activity · ZHR \(shower.zhr)")
                    fact("Activity dates (UTC)", "\(shower.activityStart) – \(shower.activityEnd)")
                    fact("Nominal peak date (UTC)", shower.peakUtcDate)
                    if let place = tonight.place, !place.isFallback {
                        if let peak = shower.peakUTC {
                            fact("Nominal peak in \(place.name)", peak.formatted(Date.FormatStyle(timeZone: place.timeZone).weekday(.wide).month(.abbreviated).day().hour().minute()))
                            Text("Local time is converted from the published UTC maximum. Individual observed maxima can differ.")
                                .font(.caption).foregroundStyle(Brand.muted)
                        } else if let range = localPeakRange(shower, timeZone: place.timeZone) {
                            fact("Nominal peak range in \(place.name)", range)
                            Text("Converted from the IMO's published UTC range. Individual observed maxima can differ.")
                                .font(.caption).foregroundStyle(Brand.muted)
                        } else {
                            Text("The IMO gives a peak date but no single nominal UTC time in this summary.")
                                .font(.caption).foregroundStyle(Brand.muted)
                        }
                    } else {
                        Text("Choose a location to see a local peak time and dark window.")
                            .font(.caption).foregroundStyle(Brand.muted)
                    }
                    if let place = tonight.place, !place.isFallback {
                        if let window = bestWindow(shower, place: place) {
                            fact("Best local dark window", "\(window.start.formatted(Date.FormatStyle(timeZone: place.timeZone).weekday(.abbreviated).month(.abbreviated).day().hour().minute())) – \(window.end.formatted(Date.FormatStyle(timeZone: place.timeZone).weekday(.abbreviated).month(.abbreviated).day().hour().minute()))")
                            Text("Radiant about \(Int(window.altitude.rounded()))° above the horizon; Sun at or below −18° astronomical twilight. Moon illumination about \(Int(MoonPhase.illuminationPercent(at: window.start).rounded()))%.")
                                .font(.callout).foregroundStyle(Brand.muted)
                            Text("Cloud cover is not included; this dark-sky geometry window is not a cloud forecast.")
                                .font(.caption).foregroundStyle(Brand.muted)
                            if let peak = shower.peakUTC, peak.formatted(Date.FormatStyle(timeZone: place.timeZone).year().month().day()) != window.start.formatted(Date.FormatStyle(timeZone: place.timeZone).year().month().day()) {
                                Text("The nominal peak may be in daylight or before the radiant is high. This later dark window is a better local opportunity.")
                                    .font(.callout).foregroundStyle(Brand.ink)
                            }
                        } else {
                            ContentUnavailableView("No useful dark window", systemImage: "moon.zzz", description: Text("No time meets both conditions: the radiant at least 15° above the horizon and the Sun at least 18° below it over the remaining activity period."))
                        }
                    }
                    Link("Source: IMO 2026 Meteor Shower Calendar", destination: ShowerCatalogue.value.source)
                        .font(.caption).foregroundStyle(Brand.muted)
                }.padding(20)
            }
            .presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
        }
    }

    @ViewBuilder private func showerCard(_ shower: Shower2026) -> some View {
        VStack(alignment: .leading, spacing: 9) {
            Text(shower.date(shower.activityStart) <= Date() ? "ACTIVE / LOCAL SKY" : "UPCOMING")
                .font(.mono(10)).tracking(1).foregroundStyle(Brand.violet)
            Text(shower.name).font(.serif(21)).foregroundStyle(Brand.ink)
            Text("Peak date \(shower.peakUtcDate) UTC · radiant in \(shower.radiant)")
                .font(.caption).foregroundStyle(Brand.muted)
            if let place = tonight.place, !place.isFallback, let window = bestWindow(shower, place: place) {
                Text("Best local window: \(window.start.formatted(Date.FormatStyle(timeZone: place.timeZone).weekday(.abbreviated).month(.abbreviated).day().hour().minute()))")
                    .font(.caption.weight(.semibold)).foregroundStyle(Brand.ink)
            } else {
                Text(tonight.place?.isFallback == true ? "Choose a location for a local viewing time" : "No useful dark window in the remaining activity period")
                    .font(.caption).foregroundStyle(Brand.muted)
            }
        }
        .padding(15).frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.surface, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Brand.line, lineWidth: 1))
    }

    private func localPeakRange(_ shower: Shower2026, timeZone: TimeZone) -> String? {
        guard let range = shower.nominalPeakUtcRange else { return nil }
        let parts = range.split(separator: " ")
        guard parts.count >= 2 else { return range }
        let times = parts[1].split(separator: "–")
        guard times.count == 2 else { return range }
        let parser = ISO8601DateFormatter()
        guard let start = parser.date(from: "\(parts[0])T\(times[0]):00Z"),
              let end = parser.date(from: "\(parts[0])T\(times[1]):00Z") else { return range }
        let format = Date.FormatStyle(timeZone: timeZone).weekday(.abbreviated).month(.abbreviated).day().hour().minute()
        return "\(start.formatted(format)) – \(end.formatted(format))"
    }

    private func fact(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(title.uppercased()).font(.mono(10)).tracking(0.8).foregroundStyle(Brand.muted)
            Text(value).font(.callout.weight(.medium)).foregroundStyle(Brand.ink)
        }.frame(maxWidth: .infinity, alignment: .leading).padding(13)
            .background(Brand.surface, in: RoundedRectangle(cornerRadius: 10))
    }

    private func bestWindow(_ shower: Shower2026, place: Place) -> (start: Date, end: Date, altitude: Double)? {
        let now = Date()
        let start = max(now, shower.date(shower.activityStart))
        let end = min(shower.date(shower.activityEnd, ending: true), now.addingTimeInterval(14 * 86400))
        guard start <= end else { return nil }
        var candidates: [(date: Date, score: Double, altitude: Double)] = []
        var date = start
        while date <= end {
            let sun = Astro.sunAltitude(at: date, latitude: place.latitude, longitude: place.longitude)
            let alt = Astro.horizontal(raHours: shower.ra / 15, decDeg: shower.dec, at: date, latitude: place.latitude, longitude: place.longitude).altitudeDeg
            if sun <= -18 && alt >= 15 {
                let moonAboveHorizon = Astro.moonPosition(at: date, latitude: place.latitude, longitude: place.longitude).altitudeDeg > 0
                let moonInterference = moonAboveHorizon ? MoonPhase.illuminationPercent(at: date) : 0
                let peak = shower.peakUTC ?? shower.date(shower.peakUtcDate).addingTimeInterval(12 * 3600)
                let peakDistance = abs(date.timeIntervalSince(peak)) / 86400
                let score = alt * 0.55 + (-sun - 18) * 0.8 - moonInterference * 0.18 - peakDistance * 1.5
                candidates.append((date, score, alt))
            }
            date = date.addingTimeInterval(600)
        }
        guard let best = candidates.max(by: { $0.score < $1.score }) else { return nil }
        let day = Calendar(identifier: .gregorian).dateComponents(in: place.timeZone, from: best.date)
        let same = candidates.filter { Calendar(identifier: .gregorian).dateComponents(in: place.timeZone, from: $0.date).day == day.day && Calendar(identifier: .gregorian).dateComponents(in: place.timeZone, from: $0.date).month == day.month }
        return (same.last?.date ?? best.date, same.first?.date ?? best.date, best.altitude)
    }
}
