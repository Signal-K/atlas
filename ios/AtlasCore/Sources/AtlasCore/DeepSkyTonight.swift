import Foundation

/// A practical deep-sky target ranked for one observer and one night's conditions.
public struct DeepSkyPick: Identifiable, Equatable, Sendable {
    public var id: String { object.id }
    public let object: DeepSkyObject
    public let bestTime: Date
    public let position: HorizontalPosition
    public let moonSeparationDeg: Double
    public let tip: String
}

/// Equipment-aware, location-aware observing picks. Positions are sampled through the dark
/// window so a target is ranked by its useful observing time, not a fixed clock hour.
public enum DeepSkyTonight {
    public static func picks(
        equipment: Equipment, now: Date, latitude: Double, longitude: Double,
        limit: Int = 5
    ) -> [DeepSkyPick] {
        guard equipment != .phone, limit > 0 else { return [] }
        let darkness = DarknessWindow.tonight(now: now, latitude: latitude, longitude: longitude)
        let start = max(now, darkness.darkStart ?? darkness.civilDusk ?? now)
        let end = darkness.darkEnd ?? darkness.civilDawn ?? start.addingTimeInterval(6 * 3600)
        guard end > start else { return [] }

        let moonPct = MoonPhase.illuminationPercent(at: now)
        let moonWeight = equipment == .binoculars ? moonPct / 100 : moonPct / 250
        let candidates = Catalog.deepSky.compactMap { object -> (DeepSkyPick, Double)? in
            guard suitable(object, for: equipment) else { return nil }
            var best: (date: Date, position: HorizontalPosition, separation: Double, score: Double)?
            var date = start
            while date <= end {
                let position = Astro.horizontal(raHours: object.raHours, decDeg: object.decDeg, at: date, latitude: latitude, longitude: longitude)
                if position.altitudeDeg >= 18 {
                    let moon = Astro.moonPosition(at: date, latitude: latitude, longitude: longitude)
                    let separation = angularSeparation(position, moon)
                    let moonPenalty = moon.altitudeDeg > 0 ? moonWeight * max(0, 1 - separation / 100) : 0
                    let score = position.altitudeDeg - moonPenalty * 18 - object.magnitude * 0.35
                    if best == nil || score > best!.score {
                        best = (date, position, separation, score)
                    }
                }
                date = date.addingTimeInterval(10 * 60)
            }
            guard let best else { return nil }
            let pick = DeepSkyPick(object: object, bestTime: best.date, position: best.position,
                                   moonSeparationDeg: best.separation, tip: observingTip(object, equipment: equipment))
            return (pick, best.score)
        }
        return diversify(candidates.sorted { $0.1 > $1.1 }.map(\.0), limit: limit)
    }

    private static func suitable(_ object: DeepSkyObject, for equipment: Equipment) -> Bool {
        let type = object.type.lowercased()
        let binocularFriendly = object.magnitude <= 6.8 && object.sizeDeg >= 0.12
        if equipment == .binoculars {
            return binocularFriendly && (type.contains("cluster") || type.contains("nebula") || type.contains("galaxy"))
        }
        return type.contains("cluster") || type.contains("nebula") || type.contains("galaxy")
            || type.contains("remnant")
    }

    private static func diversify(_ picks: [DeepSkyPick], limit: Int) -> [DeepSkyPick] {
        var selected: [DeepSkyPick] = []
        var counts: [String: Int] = [:]
        for pick in picks {
            let type = pick.object.type.lowercased()
            let category = type.contains("galaxy") ? "galaxy" : type.contains("nebula") || type.contains("remnant") ? "nebula" : "cluster"
            guard counts[category, default: 0] < 2 else { continue }
            selected.append(pick)
            counts[category, default: 0] += 1
            if selected.count == limit { break }
        }
        return selected
    }

    private static func observingTip(_ object: DeepSkyObject, equipment: Equipment) -> String {
        let type = object.type.lowercased()
        let className = type.contains("galaxy") ? "galaxy" : type.contains("nebula") || type.contains("remnant") ? "nebula" : "star cluster"
        if equipment == .binoculars {
            return "Brace your binoculars and use averted vision; this \(className) is easiest to spot as a soft glow."
        }
        let eyepiece = object.sizeDeg > 0.5 ? "a low-power, wide-field eyepiece" : "a medium-power eyepiece"
        return "Centre it in your finder, then try \(eyepiece). Averted vision can reveal faint detail."
    }

    private static func angularSeparation(_ a: HorizontalPosition, _ b: HorizontalPosition) -> Double {
        let rad = Double.pi / 180
        let altA = a.altitudeDeg * rad, altB = b.altitudeDeg * rad
        let deltaAz = (a.azimuthDeg - b.azimuthDeg) * rad
        let cosine = sin(altA) * sin(altB) + cos(altA) * cos(altB) * cos(deltaAz)
        return acos(max(-1, min(1, cosine))) / rad
    }
}
