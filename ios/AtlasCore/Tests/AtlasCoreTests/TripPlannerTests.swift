import XCTest
@testable import AtlasCore

final class TripPlannerTests: XCTestCase {
    // MARK: Travel modes

    func testFasterModesReachFurtherAndKeepTheirOwnCeilings() {
        XCTAssertLessThan(TravelMode.cycling.reachKm, TravelMode.transit.reachKm)
        XCTAssertLessThan(TravelMode.transit.reachKm, TravelMode.car.reachKm)
        XCTAssertEqual(TravelMode.cycling.reachKm, 30, accuracy: 0.001)
        XCTAssertEqual(TravelMode.car.reachKm, 280, accuracy: 0.001)
        // Public transport reserves part of its window for getting to and from a stop.
        XCTAssertEqual(TravelMode.transit.reachKm, 97.5, accuracy: 0.001)
        XCTAssertGreaterThan(TravelMode.transit.accessMinutes, 0)
    }

    func testEveryOptionStaysInsideItsModeCeiling() {
        let berlin = (lat: 52.52, lon: 13.405)
        for mode in TravelMode.allCases {
            guard let plan = TripPlanner.options(latitude: berlin.lat, longitude: berlin.lon, mode: mode) else {
                return XCTFail("Expected an estimate for Berlin")
            }
            XCTAssertEqual(plan.reachKm, mode.reachKm, accuracy: 0.001)
            for option in plan.options {
                XCTAssertLessThanOrEqual(option.estimatedMinutes, mode.maxMinutes)
                XCTAssertGreaterThanOrEqual(option.distanceKm, 0)
            }
        }
    }

    // MARK: Ranking

    func testRankingPrefersTheNearestDarkerSite() throws {
        // Berlin is an inner-city sky; Westhavelland is the nearest darker listed place in
        // the transit window.
        let plan = try XCTUnwrap(TripPlanner.options(latitude: 52.52, longitude: 13.405, mode: .transit))
        XCTAssertEqual(plan.origin.bortleClass, 8)
        XCTAssertTrue(plan.hasDarkerSky)
        let first = try XCTUnwrap(plan.options.first)
        XCTAssertEqual(first.site.id, "westhavelland")
        XCTAssertEqual(first.destinationBortleClass, plan.origin.bortleClass - first.bortleGain)
        XCTAssertTrue(first.isDarkerThanHome)
        XCTAssertTrue(plan.options.allSatisfy(\.isDarkerThanHome))

        let distances = plan.options.map(\.distanceKm)
        XCTAssertEqual(distances, distances.sorted(), "the nearest darker site sorts first")
    }

    func testCyclingGivesACityUserEstimatedOpenCountry() throws {
        let plan = try XCTUnwrap(TripPlanner.options(latitude: 59.437, longitude: 24.7536, mode: .cycling))
        XCTAssertFalse(plan.options.isEmpty, "a city user must get a bike option")
        for option in plan.options {
            XCTAssertTrue(option.isEstimated)
            XCTAssertGreaterThan(option.bortleGain, 0)
            XCTAssertLessThanOrEqual(option.distanceKm, plan.reachKm + 0.5)
            XCTAssertTrue(option.site.name.hasPrefix("Open countryside "))
        }
    }

    func testCityNearAReserveIsNotTreatedAsAlreadyDark() throws {
        // Kõrvemaa is 44 km from Tallinn. The old 60 km site cap made the city read Bortle 5,
        // so no bike destination could ever be darker.
        let estimate = try XCTUnwrap(TripPlanner.lightPollution(latitude: 59.437, longitude: 24.7536))
        XCTAssertGreaterThanOrEqual(estimate.bortleClass, 7)
    }

    func testEqualGainsSortByDistance() throws {
        // Brecon Beacons and Exmoor are both rural skies inside a car trip from London.
        let plan = try XCTUnwrap(TripPlanner.options(latitude: 51.5074, longitude: -0.1278, mode: .car))
        XCTAssertTrue(plan.options.count >= 2)
        let distances = plan.options.map(\.distanceKm)
        XCTAssertEqual(distances, distances.sorted())
        for pair in zip(plan.options, plan.options.dropFirst()) where pair.0.bortleGain == pair.1.bortleGain {
            XCTAssertLessThanOrEqual(pair.0.distanceKm, pair.1.distanceKm)
        }
    }

    func testNearestSitesAreUsedWhenNothingIsDarker() throws {
        // This point sits inside Exmoor's listed rural-sky rating, so no nearby site is
        // darker. The plan falls back to the nearest reachable sites instead of an empty list.
        let plan = try XCTUnwrap(TripPlanner.options(latitude: 51.15, longitude: -3.65, mode: .car))
        XCTAssertEqual(plan.origin.confidence, .curatedSite)
        XCTAssertEqual(plan.origin.bortleClass, 3)
        XCTAssertFalse(plan.hasDarkerSky)
        XCTAssertFalse(plan.options.isEmpty)
        let distances = plan.options.map(\.distanceKm)
        XCTAssertEqual(distances, distances.sorted())
    }

    // MARK: Guards

    func testMissingOrImpossibleCoordinatesReturnNoPlan() {
        XCTAssertNil(TripPlanner.options(latitude: .nan, longitude: 0, mode: .car))
        XCTAssertNil(TripPlanner.options(latitude: 0, longitude: .infinity, mode: .cycling))
        XCTAssertNil(TripPlanner.options(latitude: 91, longitude: 0, mode: .car))
        XCTAssertNil(TripPlanner.lightPollution(latitude: .nan, longitude: .nan))
    }

    func testAPlanAlwaysHasAnOriginEstimate() throws {
        for city in Cities.all.prefix(12) {
            let estimate = try XCTUnwrap(TripPlanner.lightPollution(latitude: city.latitude, longitude: city.longitude))
            XCTAssertTrue((1...9).contains(estimate.bortleClass))
            XCTAssertTrue((1...5).contains(estimate.skyQualityScore))
            XCTAssertEqual(estimate.skyQualityLabel, TripPlanner.skyQualityLabel(score: estimate.skyQualityScore))
        }
    }

    func testDestinationGainIsNeverNegative() {
        let origins = [
            (lat: 51.5074, lon: -0.1278), // London
            (lat: 52.52, lon: 13.405),    // Berlin
            (lat: 59.437, lon: 24.7536),  // Tallinn
            (lat: 37.7749, lon: -122.4194), // San Francisco
        ]
        for origin in origins {
            for mode in TravelMode.allCases {
                let plan = TripPlanner.options(latitude: origin.lat, longitude: origin.lon, mode: mode)
                for option in plan?.options ?? [] {
                    XCTAssertGreaterThanOrEqual(option.bortleGain, 0)
                    XCTAssertFalse(TripPlanner.gainLabel(option.bortleGain).isEmpty)
                }
            }
        }
    }

    // MARK: Display helpers

    func testSkyQualityScaleMatchesTheWebApp() {
        XCTAssertEqual(TripPlanner.skyQualityScore(bortleClass: 1), 5)
        XCTAssertEqual(TripPlanner.skyQualityScore(bortleClass: 4), 4)
        XCTAssertEqual(TripPlanner.skyQualityScore(bortleClass: 6), 3)
        XCTAssertEqual(TripPlanner.skyQualityScore(bortleClass: 8), 2)
        XCTAssertEqual(TripPlanner.skyQualityScore(bortleClass: 9), 1)
        XCTAssertEqual(TripPlanner.skyQualityLabel(score: 5), "Very dark")
        XCTAssertEqual(TripPlanner.skyQualityLabel(score: 1), "City glow")
        XCTAssertEqual(TripPlanner.gainLabel(0), "No darker sky within reach")
        XCTAssertEqual(TripPlanner.gainLabel(1), "1 step darker than home")
        XCTAssertEqual(TripPlanner.travelTimeLabel(minutes: 90), "about 1 h 30 min")
        XCTAssertEqual(TripPlanner.travelTimeLabel(minutes: 120), "about 2 h")
    }

    func testCatalogIsTheSharedCuratedList() {
        XCTAssertGreaterThan(DarkSkySites.all.count, 70)
        XCTAssertEqual(Set(DarkSkySites.all.map(\.id)).count, DarkSkySites.all.count)
        XCTAssertTrue(DarkSkySites.all.allSatisfy { (1...9).contains($0.bortleClass) })
        XCTAssertEqual(DarkSkySites.all.first(where: { $0.id == "westhavelland" })?.bortleClass, 3)
    }
}
