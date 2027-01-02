import Foundation
import XCTest
@testable import AtlasCore

final class SkyglowTests: XCTestCase {
    private func model(sqm: String, bortle: String, flags: String = "[]") throws -> SkyglowReading {
        let json = """
        {"sqm":\(sqm),"bortleClass":\(bortle),"dataset":{"id":"fixture","year":2026,"month":10,"fallbackUsed":false,"fallbackFrom":null,"fallbackReason":null},"quality":{"status":"screened","method":"fixture","coverageVerified":false,"flags":\(flags)}}
        """
        return try JSONDecoder().decode(SkyglowReading.self, from: Data(json.utf8))
    }
    func testUrbanModelUsesPlainLanguageAndRetainsCoverage() throws {
        let reading = try model(sqm: "17.09", bortle: "9")
        XCTAssertTrue(reading.isReliable)
        XCTAssertTrue(reading.label == "Bright city sky")
        XCTAssertTrue(reading.advice.contains("Moon"))
        XCTAssertTrue(!reading.quality.coverageVerified)
    }
    func testMissingAndFlaggedModelsAreNotDarkSkies() throws {
        for reading in [try model(sqm: "null", bortle: "null"),
                        try model(sqm: "0", bortle: "1"),
                        try model(sqm: "21.9", bortle: "1", flags: "[\"zero_suspect\"]")] {
            XCTAssertTrue(!reading.isReliable)
            XCTAssertTrue(reading.label == "Unavailable")
        }
    }
}
