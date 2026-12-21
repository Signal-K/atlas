import XCTest
@testable import AtlasCore

final class SkyMapProjectionTests: XCTestCase {
    func testZenithCenteredFullSkyIncludesHorizonAndNadir() {
        let zenith = HorizontalPosition(altitudeDeg: 90, azimuthDeg: 0)
        let above = SkyMapProjection.point(HorizontalPosition(altitudeDeg: 45, azimuthDeg: 0), centeredAt: zenith)
        let horizon = SkyMapProjection.point(HorizontalPosition(altitudeDeg: 0, azimuthDeg: 90), centeredAt: zenith)
        let below = SkyMapProjection.point(HorizontalPosition(altitudeDeg: -45, azimuthDeg: 180), centeredAt: zenith)
        let nadir = SkyMapProjection.point(HorizontalPosition(altitudeDeg: -90, azimuthDeg: 0), centeredAt: zenith)
        XCTAssertEqual(hypot(above.x, above.y), 0.25, accuracy: 1e-8)
        XCTAssertEqual(hypot(horizon.x, horizon.y), 0.5, accuracy: 1e-8)
        XCTAssertEqual(hypot(below.x, below.y), 0.75, accuracy: 1e-8)
        XCTAssertEqual(hypot(nadir.x, nadir.y), 1, accuracy: 1e-8)
    }

    func testProjectionCanRecenterOnSelectedTarget() {
        let selected = HorizontalPosition(altitudeDeg: -24, azimuthDeg: 213)
        let centered = SkyMapProjection.point(selected, centeredAt: selected)
        XCTAssertEqual(centered.x, 0, accuracy: 1e-8)
        XCTAssertEqual(centered.y, 0, accuracy: 1e-8)
    }

    func testHorizonCrossingAndBothHemisphereLatitudes() {
        let date = Date(timeIntervalSince1970: 1_700_000_000)
        let ra = Astro.gmst(date) / 15
        let north = Astro.horizontal(raHours: ra, decDeg: 0, at: date, latitude: 45, longitude: 0)
        let south = Astro.horizontal(raHours: ra, decDeg: 0, at: date, latitude: -45, longitude: 0)
        XCTAssertEqual(north.altitudeDeg, 45, accuracy: 0.01)
        XCTAssertEqual(south.altitudeDeg, -45, accuracy: 0.01)
        let sixHoursLater = date.addingTimeInterval(6 * 3600)
        let crossed = Astro.horizontal(raHours: ra, decDeg: 0, at: sixHoursLater, latitude: 0, longitude: 0)
        XCTAssertLessThan(crossed.altitudeDeg, 0)
    }
}
