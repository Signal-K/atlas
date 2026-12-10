import Foundation

/// A local-time, dark-sky window for a fixed celestial target. This is geometry only: weather
/// availability is reported separately and never hides a target's ephemeris.
public struct SkyObservingWindow: Equatable, Sendable {
    public let start: Date
    public let end: Date

    public init(start: Date, end: Date) {
        self.start = start
        self.end = end
    }
}

public enum SkyObservingWindowResult: Equatable, Sendable {
    case found(SkyObservingWindow)
    case belowHorizon
    case tooLow
    case noDarkWindow
    case unsupported
    case noLocation
}

public enum SkyVisibilityWindow {
    public static func next(
        raHours: Double,
        decDeg: Double,
        after now: Date,
        latitude: Double?,
        longitude: Double?,
        timeZone: TimeZone,
        minimumAltitude: Double = 15,
        maximumDays: Int = 366
    ) -> SkyObservingWindowResult {
        guard let latitude, let longitude else { return .noLocation }
        return next(raHours: raHours, decDeg: decDeg, after: now, latitude: latitude, longitude: longitude,
                    timeZone: timeZone, minimumAltitude: minimumAltitude, maximumDays: maximumDays)
    }

    /// Finds the first half-hour interval in the next year with the Sun below civil twilight and
    /// the target above the requested altitude. The returned endpoints are estimated to ±30 min.
    public static func next(
        raHours: Double,
        decDeg: Double,
        after now: Date,
        latitude: Double,
        longitude: Double,
        timeZone: TimeZone,
        minimumAltitude: Double = 15,
        maximumDays: Int = 366
    ) -> SkyObservingWindowResult {
        let meridianAltitude = 90 - abs(latitude - decDeg)
        return next(positionAt: { date in
            Astro.horizontal(raHours: raHours, decDeg: decDeg, at: date, latitude: latitude, longitude: longitude)
        }, maximumAltitude: meridianAltitude, after: now, latitude: latitude, longitude: longitude,
           timeZone: timeZone, minimumAltitude: minimumAltitude, maximumDays: maximumDays)
    }

    /// The moving-body variant uses Atlas's ephemeris at each sample. Pass `nil` only for a body
    /// whose position Atlas does not calculate.
    public static func next(
        positionAt: (Date) -> HorizontalPosition?,
        after now: Date,
        latitude: Double,
        longitude: Double,
        timeZone: TimeZone,
        minimumAltitude: Double = 15,
        maximumDays: Int = 366
    ) -> SkyObservingWindowResult {
        next(positionAt: positionAt, maximumAltitude: nil, after: now, latitude: latitude, longitude: longitude,
             timeZone: timeZone, minimumAltitude: minimumAltitude, maximumDays: maximumDays)
    }

    private static func next(
        positionAt: (Date) -> HorizontalPosition?,
        maximumAltitude: Double?,
        after now: Date,
        latitude: Double,
        longitude: Double,
        timeZone: TimeZone,
        minimumAltitude: Double,
        maximumDays: Int
    ) -> SkyObservingWindowResult {
        if let maximumAltitude, maximumAltitude < 0 { return .belowHorizon }
        if let maximumAltitude, maximumAltitude < minimumAltitude { return .tooLow }

        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let today = calendar.startOfDay(for: now)
        let step: TimeInterval = 30 * 60
        var windowStart: Date?
        var windowEnd: Date?
        var hadPosition = false
        var highestAltitude = -90.0

        for offset in 0..<maximumDays {
            guard let day = calendar.date(byAdding: .day, value: offset, to: today),
                  let interval = calendar.dateInterval(of: .day, for: day) else { continue }
            var sample = interval.start
            while sample < interval.end {
                if sample > now {
                    let sunAltitude = Astro.sunAltitude(at: sample, latitude: latitude, longitude: longitude)
                    let position = positionAt(sample)
                    hadPosition = hadPosition || position != nil
                    if let altitude = position?.altitudeDeg { highestAltitude = max(highestAltitude, altitude) }
                    if sunAltitude <= -6 && (position?.altitudeDeg ?? -90) >= minimumAltitude {
                        if windowStart == nil { windowStart = sample }
                        windowEnd = sample.addingTimeInterval(step)
                    } else if let start = windowStart, let end = windowEnd {
                        return .found(SkyObservingWindow(start: start, end: end))
                    }
                } else if windowStart != nil {
                    if let start = windowStart, let end = windowEnd {
                        return .found(SkyObservingWindow(start: start, end: end))
                    }
                }
                sample = sample.addingTimeInterval(step)
            }
        }

        if let start = windowStart, let end = windowEnd {
            return .found(SkyObservingWindow(start: start, end: end))
        }
        guard hadPosition else { return .unsupported }
        if highestAltitude < 0 { return .belowHorizon }
        if highestAltitude < minimumAltitude { return .tooLow }
        return .noDarkWindow
    }
}
