import Foundation
import XCTest
@testable import AtlasCore

final class ObservingFeedTests: XCTestCase {
    private struct CityCase {
        let lat: Double
        let lon: Double
        let zone: String
    }

    private let cities = [
        CityCase(lat: -37.8136, lon: 144.9631, zone: "Australia/Melbourne"),
        CityCase(lat: 59.437, lon: 24.7536, zone: "Europe/Tallinn"),
        CityCase(lat: 64.1466, lon: -21.9426, zone: "Atlantic/Reykjavik"),
        CityCase(lat: 40.015, lon: -105.2705, zone: "America/Denver"),
        CityCase(lat: -33.4489, lon: -70.6693, zone: "America/Santiago"),
        CityCase(lat: -33.9249, lon: 18.4241, zone: "Africa/Johannesburg"),
    ]

    private func local(_ day: Int, _ hour: Int, zone: TimeZone) -> Date {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        return calendar.date(from: DateComponents(year: 2026, month: 12, day: day, hour: hour))!
    }

    private func forecast(for day: Int, zone: TimeZone, hourly cloud: Double, daily: Double? = nil) -> ViewingForecast {
        let start = local(day, 16, zone: zone)
        let end = local(day + 1, 9, zone: zone)
        var hours: [HourAdvisory] = []
        var sample = start
        while sample <= end {
            hours.append(HourAdvisory(start: sample, cloudCoverPct: cloud, precipitationChancePct: 0))
            sample = sample.addingTimeInterval(3600)
        }
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.timeZone = zone; f.dateFormat = "yyyy-MM-dd"
        let night = NightAdvisory(date: f.string(from: start), cloudCoverPct: daily ?? cloud, precipitationChancePct: 0)
        return ViewingForecast(nights: [night], timeZone: zone.identifier, hours: hours)
    }

    func testCatalogueAndSixCityDec19To20Intervals() throws {
        XCTAssertEqual(Catalog.stars.count, 1630)
        XCTAssertEqual(Catalog.deepSky.count, 112)
        for city in cities {
            let zone = try XCTUnwrap(TimeZone(identifier: city.zone))
            for day in [19, 20] {
                let now = local(day, 20, zone: zone)
                let feed = ObservingFeedEngine.build(now: now, latitude: city.lat, longitude: city.lon,
                                                      timeZone: zone, equipment: .binoculars,
                                                      forecast: forecast(for: day, zone: zone, hourly: 10))
                let interval = try XCTUnwrap(feed.interval, "\(city.zone) Dec \(day)")
                XCTAssertLessThan(interval.start, interval.end)
                XCTAssertFalse(feed.opportunities.isEmpty, "\(city.zone) Dec \(day)")
                XCTAssertTrue(feed.opportunities.allSatisfy { $0.bestAt >= now && $0.bestAt <= interval.end })
                XCTAssertTrue(feed.opportunities.allSatisfy { !$0.direction.isEmpty && !$0.gear.isEmpty })
                XCTAssertTrue(feed.bright.contains { $0.event.kind == "moon_phase" || $0.event.kind == "planet_event" || $0.event.kind == "bright_star" })
                XCTAssertTrue(feed.deepSky.allSatisfy { $0.observingClass == .deepSky })
            }
        }
    }

    func testBrightMoonAndMoonFreeDarkSkyTargetsAreSeparated() throws {
        let city = cities[0], zone = try XCTUnwrap(TimeZone(identifier: city.zone))
        let feed = ObservingFeedEngine.build(now: local(19, 20, zone: zone), latitude: city.lat, longitude: city.lon,
                                              timeZone: zone, equipment: .binoculars,
                                              forecast: forecast(for: 19, zone: zone, hourly: 10))
        XCTAssertTrue(feed.bright.contains { $0.event.kind == "moon_phase" && $0.moonLit })
        XCTAssertTrue(feed.deepSky.contains { !$0.moonLit && $0.moonPenalty == 0 })
    }

    func testCloudyUnavailableAndConflictingForecastsRemainDistinct() throws {
        let city = cities[0], zone = try XCTUnwrap(TimeZone(identifier: city.zone)), now = local(19, 20, zone: TimeZone(identifier: city.zone)!)
        func result(_ forecast: ViewingForecast?) -> ObservingWeather {
            ObservingFeedEngine.build(now: now, latitude: city.lat, longitude: city.lon, timeZone: zone,
                                      equipment: .phone, forecast: forecast).weather
        }
        XCTAssertEqual(result(nil), .unavailable)
        XCTAssertEqual(result(forecast(for: 19, zone: zone, hourly: 90)), .cloudy)
        XCTAssertEqual(result(forecast(for: 19, zone: zone, hourly: 5, daily: 90)), .conflicting)
        XCTAssertEqual(result(forecast(for: 19, zone: zone, hourly: 5)), .clear)
    }

    func testAfterMidnightUsesTheOngoingLocalNight() throws {
        let city = cities[1], zone = try XCTUnwrap(TimeZone(identifier: city.zone))
        let now = local(20, 2, zone: zone)
        let feed = ObservingFeedEngine.build(now: now, latitude: city.lat, longitude: city.lon,
                                              timeZone: zone, equipment: .binoculars,
                                              forecast: forecast(for: 19, zone: zone, hourly: 10))
        let interval = try XCTUnwrap(feed.interval)
        XCTAssertLessThanOrEqual(interval.start, now)
        XCTAssertGreaterThan(interval.end, now)
        XCTAssertTrue(feed.opportunities.allSatisfy { $0.bestAt >= now })
    }

    func testFullCatalogCanRecommendOutsideShowcaseNames() throws {
        let city = cities[0], zone = try XCTUnwrap(TimeZone(identifier: city.zone))
        let feed = ObservingFeedEngine.build(now: local(19, 20, zone: zone), latitude: city.lat, longitude: city.lon,
                                              timeZone: zone, equipment: .telescope,
                                              forecast: forecast(for: 19, zone: zone, hourly: 10), limit: 40)
        let showcases: Set<String> = ["m31", "m42", "m45", "m13", "m8", "vega", "sirius", "jupiter", "moon"]
        XCTAssertTrue(feed.opportunities.contains { !showcases.contains($0.event.target) })
    }
}
