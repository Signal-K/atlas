import Foundation

public enum ObservingWeather: String, Equatable, Sendable {
    case clear, partlyCloudy, cloudy, unavailable, conflicting
}

public enum ObservingClass: String, Equatable, Sendable {
    case bright, deepSky
}

public struct ObservingOpportunity: Identifiable, Equatable, Sendable {
    public var id: String { event.id }
    public let event: SkyEvent
    public let observingClass: ObservingClass
    public let bestAt: Date
    public let endAt: Date
    public let direction: String
    public let altitudeDeg: Double
    public let gear: String
    public let moonLit: Bool
    public let moonPenalty: Double
    public let score: Double
}

public struct ObservingFeed: Equatable, Sendable {
    public let interval: SkyObservingWindow?
    public let darkInterval: SkyObservingWindow?
    public let weather: ObservingWeather
    public let cloudCoverPct: Double?
    public let opportunities: [ObservingOpportunity]
    public let bright: [ObservingOpportunity]
    public let deepSky: [ObservingOpportunity]
}

/// Deterministic, location-specific opportunities. Geometry, gear, interests, shortlist and cached
/// forecast are combined only after a real local observing interval has been selected.
public enum ObservingFeedEngine {
    private struct Profile {
        let magnitude: Double
        let surfaceBrightness: Double
        let label: String
    }

    private static func profile(_ gear: Equipment) -> Profile {
        switch gear {
        case .phone: .init(magnitude: 5.5, surfaceBrightness: 13.2, label: "Phone and naked eye")
        case .binoculars: .init(magnitude: 9, surfaceBrightness: 14, label: "Binoculars")
        case .telescope: .init(magnitude: 13.5, surfaceBrightness: 15.6, label: "Telescope")
        }
    }

    public static func build(
        now: Date, latitude: Double, longitude: Double, timeZone: TimeZone, equipment: Equipment,
        forecast: ViewingForecast?, interests: Set<String> = [], shortlisted: Set<String> = [], limit: Int = 12
    ) -> ObservingFeed {
        let darkness = DarknessWindow.tonight(now: now, latitude: latitude, longitude: longitude)
        guard let sunset = darkness.sunset ?? darkness.civilDusk,
              let dawn = darkness.civilDawn ?? darkness.astronomicalDawn, dawn > now else {
            return .init(interval: nil, darkInterval: nil, weather: .unavailable, cloudCoverPct: nil,
                         opportunities: [], bright: [], deepSky: [])
        }
        let from = max(now, sunset)
        guard dawn > from else {
            return .init(interval: nil, darkInterval: nil, weather: .unavailable, cloudCoverPct: nil,
                         opportunities: [], bright: [], deepSky: [])
        }
        let interval = SkyObservingWindow(start: from, end: dawn)
        let darkStart = max(from, darkness.astronomicalDusk ?? darkness.civilDusk ?? from)
        let darkEnd = min(dawn, darkness.astronomicalDawn ?? darkness.civilDawn ?? dawn)
        let darkInterval = darkEnd > darkStart ? SkyObservingWindow(start: darkStart, end: darkEnd) : nil
        let weather = weatherState(forecast, window: interval, timeZone: timeZone)
        let profile = profile(equipment)
        let samples = sampleDates(from: from, to: dawn)
        let catalog = SkyVisibility.allObjects
        let moonIllumination = { MoonPhase.illuminationPercent(at: $0) / 100 }
        var bright: [ObservingOpportunity] = []
        var deepSky: [ObservingOpportunity] = []

        for object in catalog {
            let isDeep = object.kind == .deepSky
            if isDeep {
                let surface = Self.surfaceBrightness(object.magnitude, sizeDeg: object.sizeDeg)
                guard object.magnitude <= profile.magnitude,
                      surface <= profile.surfaceBrightness,
                      equipment != .phone || object.magnitude <= 4.8 else { continue }
            } else if object.magnitude > 5 { continue }

            var best: (date: Date, position: HorizontalPosition, score: Double, moonPenalty: Double, cloud: Double?)?
            for date in samples {
                if isDeep, date < darkStart { continue }
                let position = Astro.horizontal(raHours: object.raHours, decDeg: object.decDeg,
                                                at: date, latitude: latitude, longitude: longitude)
                let minAltitude = isDeep ? 25.0 : 12.0
                guard position.altitudeDeg >= minAltitude else { continue }
                let moon = Astro.moonPosition(at: date, latitude: latitude, longitude: longitude)
                let separation = angularSeparation(position, moon)
                let moonPenalty = isDeep && moon.altitudeDeg > 0
                    ? moonIllumination(date) * max(0, 1 - separation / 105) : 0
                let cloud = cloudAt(forecast, date: date, window: interval)
                let cloudPenalty = (cloud ?? 45) * 0.12
                let interest = isInterested(object, interests: interests) ? 10.0 : 0
                let shortlist = shortlisted.contains(object.id) ? 18.0 : 0
                let magnitudeWeight = isDeep ? 1.0 : 0.15
                let score = position.altitudeDeg * 0.6 - object.magnitude * magnitudeWeight
                    - moonPenalty * (isDeep ? 9 : 0) - cloudPenalty + interest + shortlist
                if best == nil || score > best!.score {
                    best = (date, position, score, moonPenalty, cloud)
                }
            }
            guard let best else { continue }
            let cls: ObservingClass = isDeep ? .deepSky : .bright
            let reason = isDeep
                ? "\(object.detail.capitalized) · Moonlight penalty \(Int((best.moonPenalty * 100).rounded()))%."
                : "\(object.kind == .star ? "Bright star" : "Bright sky target") · clear skies help."
            let gearLabel = isDeep ? equipment.label : (equipment == .phone ? "Naked eye" : equipment.label)
            let timeText = best.date.formatted(Date.FormatStyle(date: .omitted, time: .shortened, timeZone: timeZone))
            let direction = "\(Astro.compassLabel(best.position.azimuthDeg)), \(Int(best.position.altitudeDeg.rounded()))° up"
            let event = SkyEvent(id: "observing-\(object.id)-\(Int(best.date.timeIntervalSince1970))",
                                 kind: isDeep ? (equipment == .binoculars ? "deep_sky" : "telescope_target") : "bright_star",
                                 target: object.id, title: object.name,
                                 description: "\(reason) Best around \(timeText), \(direction). \(gearLabel).",
                                 content: isDeep ? deepSkyTip(object, equipment: equipment) : "Look up and face the marked direction; a steady phone can frame this bright target.",
                                 startsAt: best.date, endsAt: dawn)
            let pick = ObservingOpportunity(event: event, observingClass: cls, bestAt: best.date, endAt: dawn,
                                            direction: direction, altitudeDeg: best.position.altitudeDeg,
                                            gear: gearLabel, moonLit: Astro.moonPosition(at: best.date, latitude: latitude, longitude: longitude).altitudeDeg > 0,
                                            moonPenalty: best.moonPenalty, score: best.score)
            if isDeep { deepSky.append(pick) } else { bright.append(pick) }
        }

        // Bright moving bodies, including the Moon, are evaluated independently from the fixed catalog.
        for body in ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Moon"] {
            var best: (date: Date, position: HorizontalPosition, score: Double)?
            for date in samples {
                let position = body == "Moon"
                    ? Astro.moonPosition(at: date, latitude: latitude, longitude: longitude)
                    : SkyPhotoIdentifier.namedBodyPosition(body, at: date, latitude: latitude, longitude: longitude)
                        ?? HorizontalPosition(altitudeDeg: -90, azimuthDeg: 0)
                guard position.altitudeDeg >= 8 else { continue }
                let cloud = cloudAt(forecast, date: date, window: interval, timeZone: timeZone) ?? 50
                let moonBonus = body == "Moon" ? 24 + moonIllumination(date) * 18 : 0
                let preference = interests.contains(body.lowercased()) || interests.contains(body == "Moon" ? "moon" : "planets") ? 10.0 : 0
                let saved = shortlisted.contains(body.lowercased()) ? 18.0 : 0
                let score = position.altitudeDeg * 0.6 - cloud * 0.12 + moonBonus + preference + saved
                if best == nil || score > best!.score { best = (date, position, score) }
            }
            guard let best, body != "Moon" || moonIllumination(best.date) >= 0.03 else { continue }
            let direction = "\(Astro.compassLabel(best.position.azimuthDeg)), \(Int(best.position.altitudeDeg.rounded()))° up"
            let timeText = best.date.formatted(Date.FormatStyle(date: .omitted, time: .shortened, timeZone: timeZone))
            let lit = body == "Moon" ? "\(Int((moonIllumination(best.date) * 100).rounded()))% lit. " : ""
            let event = SkyEvent(id: "observing-\(body.lowercased())-\(Int(best.date.timeIntervalSince1970))",
                                 kind: body == "Moon" ? "moon_phase" : "planet_event", target: body.lowercased(),
                                 title: body == "Moon" ? "\(MoonPhase.name(at: best.date)) Moon" : body,
                                 description: "\(lit)Bright target. Best around \(timeText), \(direction). \(equipment == .phone ? "Naked eye" : equipment.label).",
                                 content: "Look up and face the marked direction; a steady phone can frame this bright target.",
                                 startsAt: best.date, endsAt: dawn)
            bright.append(ObservingOpportunity(event: event, observingClass: .bright, bestAt: best.date, endAt: dawn,
                                               direction: direction, altitudeDeg: best.position.altitudeDeg,
                                               gear: equipment == .phone ? "Naked eye" : equipment.label,
                                               moonLit: Astro.moonPosition(at: best.date, latitude: latitude, longitude: longitude).altitudeDeg > 0,
                                               moonPenalty: 0, score: best.score))
        }
        bright.sort { $0.score > $1.score }
        deepSky.sort { $0.score > $1.score }
        let combined = (Array(bright.prefix(max(2, (limit + 1) / 2))) + Array(deepSky.prefix(limit / 2)))
            .sorted { $0.score > $1.score }.prefix(limit).map { $0 }
        return .init(interval: interval, darkInterval: darkInterval, weather: weather.state,
                     cloudCoverPct: weather.cloud, opportunities: combined, bright: bright, deepSky: deepSky)
    }

    private static func sampleDates(from: Date, to: Date) -> [Date] {
        guard to > from else { return [] }
        var result: [Date] = []
        var t = from
        while t <= to { result.append(t); t = t.addingTimeInterval(20 * 60) }
        if result.last != to { result.append(to) }
        return result
    }

    private static func weatherState(_ forecast: ViewingForecast?, window: SkyObservingWindow, timeZone: TimeZone) -> (state: ObservingWeather, cloud: Double?) {
        guard let forecast else { return (.unavailable, nil) }
        let hourly = forecast.hours.filter { $0.start >= window.start && $0.start < window.end }.map(\.cloudCoverPct)
        let hourlyMean = mean(hourly)
        let nextDay = Calendar(identifier: .gregorian).date(byAdding: .day, value: 1, to: window.start) ?? window.end
        let advisories = [forecast.night(startingOn: window.start)?.cloudCoverPct,
                          forecast.night(startingOn: nextDay)?.cloudCoverPct].compactMap { $0 }
        let nightly = mean(advisories)
        if let hourlyMean, let nightly, abs(hourlyMean - nightly) >= 30 { return (.conflicting, hourlyMean) }
        guard let cloud = hourlyMean ?? nightly else { return (.unavailable, nil) }
        return (cloud >= 70 ? .cloudy : cloud >= 35 ? .partlyCloudy : .clear, cloud)
    }

    private static func cloudAt(_ forecast: ViewingForecast?, date: Date, window: SkyObservingWindow) -> Double? {
        guard let forecast else { return nil }
        let relevant = forecast.hours.filter { $0.start >= window.start && $0.start < window.end }
        if let hour = relevant.min(by: { abs($0.start.timeIntervalSince(date)) < abs($1.start.timeIntervalSince(date)) }),
           abs(hour.start.timeIntervalSince(date)) <= 90 * 60 { return hour.cloudCoverPct }
        return forecast.night(startingOn: window.start)?.cloudCoverPct
    }

    private static func mean(_ values: [Double]) -> Double? {
        guard !values.isEmpty else { return nil }
        return values.reduce(0, +) / Double(values.count)
    }

    private static func isInterested(_ object: SkyObject, interests: Set<String>) -> Bool {
        if interests.contains(object.id.lowercased()) { return true }
        if object.kind == .deepSky && (interests.contains("deepsky") || interests.contains("deep_sky")) { return true }
        if object.kind == .star && (interests.contains("constellations") || interests.contains("stars")) { return true }
        switch object.kind {
        case .star: return interests.contains("constellations") || interests.contains("stars")
        case .deepSky: return interests.contains("deepsky") || interests.contains("deep_sky")
        }
    }

    private static func surfaceBrightness(_ magnitude: Double, sizeDeg: Double) -> Double {
        let arcmin = max(sizeDeg * 60, 0.5)
        return magnitude + 2.5 * log10(Double.pi * arcmin * arcmin / 4)
    }

    private static func angularSeparation(_ a: HorizontalPosition, _ b: HorizontalPosition) -> Double {
        let rad = Double.pi / 180
        let aa = a.altitudeDeg * rad, ab = b.altitudeDeg * rad, da = (a.azimuthDeg - b.azimuthDeg) * rad
        let cosine = sin(aa) * sin(ab) + cos(aa) * cos(ab) * cos(da)
        return acos(max(-1, min(1, cosine))) / rad
    }

    private static func deepSkyTip(_ object: SkyObject, equipment: Equipment) -> String {
        switch equipment {
        case .phone: "Let your eyes adapt and use a steady 10-second night-mode exposure; expect a faint smudge."
        case .binoculars: "Brace the binoculars and use averted vision to find this \(object.detail)."
        case .telescope: object.sizeDeg > 0.5 ? "Find it with the finder, then start with a low-power, wide-field eyepiece." : "Centre it in the finder, then try a medium-power eyepiece."
        }
    }
}
