import Foundation

/// Light pollution for one point, on the same five-point scale the web app shows.
///
/// Port of `estimateLightPollution()` in `src/lib/darkSky.ts` (keep in step). The value is
/// estimated from the bundled city and dark-sky lists -- it is not a live light-pollution
/// service reading, so the UI must say "estimated".
public struct LightPollutionEstimate: Equatable, Sendable {
    public enum Confidence: String, Equatable, Sendable {
        /// The point is within 15 km of a listed dark-sky site, so that site's rating is used.
        case curatedSite
        /// The point is rated from its distance to the nearest listed city.
        case estimated
    }

    /// 1 (darkest) to 9 (inner city).
    public let bortleClass: Int
    /// Atlas's simple five-point scale: 5 = Very dark, 1 = City glow.
    public let skyQualityScore: Int
    public let skyQualityLabel: String
    /// Plain-language description of the Bortle class ("suburban sky", ...).
    public let label: String
    public let confidence: Confidence
    public let nearestCityName: String?
    public let nearestCityDistanceKm: Double?
}

/// How a person can get to a darker sky. Every distance and time here is a straight-line
/// estimate with a fixed assumed speed; it is not a route, a timetable or a booking.
public enum TravelMode: String, CaseIterable, Identifiable, Sendable {
    case cycling
    case transit
    case car

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .cycling: "Cycling"
        case .transit: "Public transport"
        case .car: "Car"
        }
    }

    public var shortLabel: String {
        switch self {
        case .cycling: "Bike"
        case .transit: "Transit"
        case .car: "Car"
        }
    }

    public var symbol: String {
        switch self {
        case .cycling: "bicycle"
        case .transit: "tram.fill"
        case .car: "car.fill"
        }
    }

    /// Coarse average speed used only for a proximity estimate.
    public var assumedSpeedKmh: Double {
        switch self {
        case .cycling: 15
        case .transit: 45
        case .car: 70
        }
    }

    /// The longest one-way trip this mode offers in this slice.
    public var maxMinutes: Int {
        switch self {
        case .cycling: 120
        case .transit: 150
        case .car: 240
        }
    }

    /// Time on foot or waiting that is not straight-line travel: getting to a stop, and from
    /// the stop to the site. Only public transport carries this in the first slice.
    public var accessMinutes: Int {
        switch self {
        case .cycling: 0
        case .transit: 20
        case .car: 0
        }
    }

    /// Straight-line distance reachable within `maxMinutes`, including any access time.
    public var reachKm: Double {
        (Double(max(0, maxMinutes - accessMinutes)) / 60) * assumedSpeedKmh
    }

    public var reachLabel: String {
        "up to ~\(Int(reachKm.rounded())) km"
    }

    public var estimateNote: String {
        switch self {
        case .cycling:
            "Straight-line estimate by bike for up to two hours each way. It does not include real roads, hills or cycle routes."
        case .transit:
            "Straight-line estimate by public transport, including about \(accessMinutes) minutes to and from a stop. It does not include real timetables."
        case .car:
            "Straight-line estimate by car. It does not include real roads or traffic."
        }
    }
}

/// One reachable dark-sky place, with the sky at home and at the destination.
public struct TripOption: Identifiable, Equatable, Sendable {
    public let id: String
    public let site: DarkSkySite
    public let mode: TravelMode
    public let distanceKm: Double
    public let estimatedMinutes: Int
    public let destinationSkyQualityScore: Int
    public let destinationSkyQualityLabel: String
    /// How many Bortle steps darker the destination is than home. Never negative: a brighter
    /// site reports 0 instead of a confusing negative improvement.
    public let bortleGain: Int
    /// True for a sampled open-country point rather than a named dark-sky place. The UI must
    /// label these "Estimated spot", because no named site exists there.
    public let isEstimated: Bool

    public var destinationBortleClass: Int { site.bortleClass }
    public var isDarkerThanHome: Bool { bortleGain > 0 }

    public var distanceLabel: String {
        "~\(Int(distanceKm.rounded())) km"
    }

    public var timeLabel: String {
        TripPlanner.travelTimeLabel(minutes: estimatedMinutes)
    }
}

/// Everything the plan-a-trip screen needs for one starting point and one travel mode.
public struct NearbyTrips: Equatable, Sendable {
    public let origin: LightPollutionEstimate
    public let mode: TravelMode
    public let reachKm: Double
    public let options: [TripOption]
    /// False when no listed site inside reach is darker than home; `options` then holds the
    /// nearest reachable sites instead, so the screen never shows an empty list unnecessarily.
    public let hasDarkerSky: Bool
}

public enum TripPlanner {
    /// A point within this distance of a listed dark-sky site takes that site's rating.
    public static let curatedSiteRadiusKm = 15.0
    /// A reserve 20 km away really does help; one 45 km away does not make a city centre dark.
    /// A 60 km cap here made urban origins read as Bortle 5, so cyclists had no darker place.
    public static let curatedSiteCapKm = 25.0

    static let compass = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]
    /// Sample closer than the limit too: a 10 km ride beats a 22 km ride for the same gain.
    static let escapeRings = [0.45, 0.7, 1.0]
    static let escapeNote = "Estimated rural sky. No named dark-sky place is listed here, so check access and the route before you go."

    // MARK: Sky quality

    /// Atlas's five-point display scale. Bortle stays inside the model; people see this.
    public static func skyQualityScore(bortleClass: Int) -> Int {
        switch bortleClass {
        case ...2: 5
        case 3...4: 4
        case 5...6: 3
        case 7...8: 2
        default: 1
        }
    }

    public static func skyQualityLabel(score: Int) -> String {
        switch score {
        case 5: "Very dark"
        case 4: "Dark"
        case 3: "Some glow"
        case 2: "Bright"
        default: "City glow"
        }
    }

    public static func lightPollutionLabel(bortleClass: Int) -> String {
        switch bortleClass {
        case ...2: "dark-sky site"
        case 3...4: "rural sky"
        case 5...6: "suburban sky"
        case 7...8: "urban sky"
        default: "inner-city sky"
        }
    }

    /// Plain-language caption for the Bortle scale itself.
    public static func bortleExplainer(bortleClass: Int) -> String {
        "Bortle scale \(bortleClass) of 9 (1 = darkest sky, 9 = brightest) measures how much light pollution washes out faint stars."
    }

    // MARK: Location guesses

    public static func haversineKm(latitude: Double, longitude: Double, otherLatitude: Double, otherLongitude: Double) -> Double {
        let earthRadiusKm = 6371.0
        let lat1 = latitude * .pi / 180
        let lat2 = otherLatitude * .pi / 180
        let dLat = (otherLatitude - latitude) * .pi / 180
        let dLon = (otherLongitude - longitude) * .pi / 180
        let a = sin(dLat / 2) * sin(dLat / 2) + cos(lat1) * cos(lat2) * sin(dLon / 2) * sin(dLon / 2)
        return earthRadiusKm * 2 * atan2(sqrt(a), sqrt(max(0, 1 - a)))
    }

    public static func lightPollution(latitude: Double, longitude: Double) -> LightPollutionEstimate? {
        guard isValid(latitude: latitude, longitude: longitude) else { return nil }

        let nearestCity = Cities.all
            .map { (city: $0, distance: haversineKm(latitude: latitude, longitude: longitude, otherLatitude: $0.latitude, otherLongitude: $0.longitude)) }
            .min { $0.distance < $1.distance }
        let nearestSite = DarkSkySites.all
            .map { (site: $0, distance: haversineKm(latitude: latitude, longitude: longitude, otherLatitude: $0.latitude, otherLongitude: $0.longitude)) }
            .min { $0.distance < $1.distance }

        if let nearestSite, nearestSite.distance <= curatedSiteRadiusKm {
            return estimate(bortleClass: nearestSite.site.bortleClass, confidence: .curatedSite, city: nearestCity)
        }

        let cityDistance = nearestCity?.distance ?? 250
        let cityBortle = cityBortleFromDistance(cityDistance)
        let siteCap: Int? = nearestSite.flatMap { $0.distance < curatedSiteCapKm ? $0.site.bortleClass + 1 : nil }
        let bortle = min(cityBortle, siteCap ?? cityBortle)
        return estimate(bortleClass: bortle, confidence: .estimated, city: nearestCity)
    }

    // MARK: Plan

    /// The nearest darker places reachable by `mode`. Listed sites come first; when none is
    /// inside reach, estimated open-country spots fill the list.
    public static func options(latitude: Double, longitude: Double, mode: TravelMode, limit: Int = 3) -> NearbyTrips? {
        guard let origin = lightPollution(latitude: latitude, longitude: longitude) else { return nil }

        let reachable = DarkSkySites.all.compactMap { site -> TripOption? in
            let distance = haversineKm(latitude: latitude, longitude: longitude, otherLatitude: site.latitude, otherLongitude: site.longitude)
            let minutes = Int(((distance / mode.assumedSpeedKmh) * 60 + Double(mode.accessMinutes)).rounded())
            guard minutes <= mode.maxMinutes else { return nil }
            let score = skyQualityScore(bortleClass: site.bortleClass)
            return TripOption(
                id: "\(mode.rawValue)-\(site.id)",
                site: site,
                mode: mode,
                distanceKm: distance,
                estimatedMinutes: minutes,
                destinationSkyQualityScore: score,
                destinationSkyQualityLabel: skyQualityLabel(score: score),
                bortleGain: max(0, origin.bortleClass - site.bortleClass),
                isEstimated: false)
        }

        // Nearest darker place wins. This is the "nearest dark spot" the slice promises, and
        // it stops a reserve across water or a border from beating one down the road.
        let darker = reachable
            .filter(\.isDarkerThanHome)
            .sorted { $0.distanceKm < $1.distanceKm }

        let escapes = darker.isEmpty
            ? estimatedEscapes(latitude: latitude, longitude: longitude, mode: mode, origin: origin, limit: limit)
            : []
        let pool: [TripOption] = darker.isEmpty
            ? (escapes.isEmpty ? reachable.sorted { $0.distanceKm < $1.distanceKm } : escapes)
            : darker

        return NearbyTrips(
            origin: origin,
            mode: mode,
            reachKm: mode.reachKm,
            options: Array(pool.prefix(max(0, limit))),
            hasDarkerSky: !darker.isEmpty || !escapes.isEmpty)
    }

    /// Cycling has no named reserve within a bike ride of most cities, so sample open country
    /// around the user and keep the nearest point with a darker estimated sky. These are
    /// estimated spots, not listed sites.
    private static func estimatedEscapes(
        latitude: Double,
        longitude: Double,
        mode: TravelMode,
        origin: LightPollutionEstimate,
        limit: Int
    ) -> [TripOption] {
        // One spot per ring, so the list offers a short ride and a longer one rather than
        // three identical distances in different directions.
        var found: [TripOption] = []
        var usedDirections: Set<String> = []
        for ring in escapeRings {
            let distance = mode.reachKm * ring
            var candidates: [(direction: String, option: TripOption)] = []
            for (index, direction) in compass.enumerated() {
                let point = pointAt(latitude: latitude, longitude: longitude, bearingDegrees: Double(index) * 45, km: distance)
                guard let sky = lightPollution(latitude: point.latitude, longitude: point.longitude) else { continue }
                let gain = origin.bortleClass - sky.bortleClass
                guard gain > 0 else { continue }
                let score = skyQualityScore(bortleClass: sky.bortleClass)
                let site = DarkSkySite(
                    id: "estimated-\(direction)-\(Int(distance.rounded()))",
                    name: "Open countryside \(Int(distance.rounded())) km \(direction)",
                    latitude: point.latitude,
                    longitude: point.longitude,
                    bortleClass: sky.bortleClass,
                    notes: escapeNote)
                candidates.append((direction, TripOption(
                    id: "\(mode.rawValue)-\(site.id)",
                    site: site,
                    mode: mode,
                    distanceKm: distance,
                    estimatedMinutes: Int(((distance / mode.assumedSpeedKmh) * 60 + Double(mode.accessMinutes)).rounded()),
                    destinationSkyQualityScore: score,
                    destinationSkyQualityLabel: skyQualityLabel(score: score),
                    bortleGain: gain,
                    isEstimated: true)))
            }
            guard let maxGain = candidates.map({ $0.option.bortleGain }).max() else { continue }
            // Best sky for this distance, preferring a direction not already offered.
            let pick = candidates.first { $0.option.bortleGain == maxGain && !usedDirections.contains($0.direction) }
                ?? candidates.first { $0.option.bortleGain == maxGain }
            guard let pick else { continue }
            usedDirections.insert(pick.direction)
            found.append(pick.option)
        }
        return Array(found
            .sorted { $0.bortleGain == $1.bortleGain ? $0.distanceKm < $1.distanceKm : $0.bortleGain > $1.bortleGain }
            .prefix(max(0, limit)))
    }

    static func pointAt(latitude: Double, longitude: Double, bearingDegrees: Double, km: Double) -> (latitude: Double, longitude: Double) {
        let bearing = bearingDegrees * .pi / 180
        let latDelta = (km / 111.32) * cos(bearing)
        let cosLat = max(0.1, cos(latitude * .pi / 180))
        let lonDelta = (km / (111.32 * cosLat)) * sin(bearing)
        return (latitude + latDelta, longitude + lonDelta)
    }

    // MARK: Labels

    public static func travelTimeLabel(minutes: Int) -> String {
        guard minutes >= 60 else { return "about \(minutes) min" }
        let hours = minutes / 60
        let rest = minutes % 60
        return rest == 0 ? "about \(hours) h" : "about \(hours) h \(rest) min"
    }

    public static func gainLabel(_ gain: Int) -> String {
        guard gain > 0 else { return "No darker sky within reach" }
        return gain == 1 ? "1 step darker than home" : "\(gain) steps darker than home"
    }

    // MARK: Helpers

    static func isValid(latitude: Double, longitude: Double) -> Bool {
        latitude.isFinite && longitude.isFinite && abs(latitude) <= 90 && abs(longitude) <= 180
    }

    /// Port of `estimateBortleFromCityDistance` in `src/lib/darkSky.ts`.
    static func cityBortleFromDistance(_ distanceKm: Double) -> Int {
        switch distanceKm {
        case ..<10: 8
        case ..<25: 7
        case ..<50: 6
        case ..<100: 5
        case ..<175: 4
        default: 3
        }
    }

    private static func estimate(
        bortleClass: Int,
        confidence: LightPollutionEstimate.Confidence,
        city: (city: City, distance: Double)?
    ) -> LightPollutionEstimate {
        let bortle = min(9, max(1, bortleClass))
        let score = skyQualityScore(bortleClass: bortle)
        return LightPollutionEstimate(
            bortleClass: bortle,
            skyQualityScore: score,
            skyQualityLabel: skyQualityLabel(score: score),
            label: lightPollutionLabel(bortleClass: bortle),
            confidence: confidence,
            nearestCityName: city?.city.name,
            nearestCityDistanceKm: city?.distance)
    }
}
