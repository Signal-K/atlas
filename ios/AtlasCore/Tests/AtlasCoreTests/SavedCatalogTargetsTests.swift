import Foundation
import XCTest
@testable import AtlasCore

final class SavedCatalogTargetsTests: XCTestCase {
    func testSavesAreOrderedDeduplicatedAndScopedAcrossRelaunch() throws {
        let suite = "SavedCatalogTargetsTests.\(UUID())"
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let saved = SavedCatalogTargets(defaults: defaults)
        saved.setSaved(true, id: "body-moon", accountID: nil)
        saved.setSaved(true, id: "m42", accountID: "a")
        saved.setSaved(true, id: "m31", accountID: "a")
        saved.setSaved(true, id: "m42", accountID: "a")
        let relaunched = SavedCatalogTargets(defaults: try XCTUnwrap(UserDefaults(suiteName: suite)))
        XCTAssertEqual(relaunched.ids(for: nil), ["body-moon"])
        XCTAssertEqual(relaunched.ids(for: "a"), ["m42", "m31"])
        XCTAssertTrue(relaunched.ids(for: "b").isEmpty)
        relaunched.setSaved(false, id: "m42", accountID: "a")
        XCTAssertEqual(saved.ids(for: "a"), ["m31"])
        XCTAssertEqual(saved.ids(for: nil), ["body-moon"])
    }
}

extension SavedCatalogTargetsTests {
    func testOldAddDoesNotOverwriteRemovalAndNewAddCanResave() throws {
        var deviceA = CatalogTargetSyncState(legacy: ["m31"])
        var deviceB = CatalogTargetSyncState(legacy: [])
        let legacy = try XCTUnwrap(deviceA.latest["m31"])
        deviceB.merge([legacy])
        deviceB.edit(id: "m31", saved: false, now: Date(timeIntervalSince1970: 100))
        let removal = try XCTUnwrap(deviceB.latest["m31"])
        deviceA.merge([removal, legacy])
        XCTAssertEqual(deviceA.ids, [])
        deviceA.edit(id: "m31", saved: true, now: Date(timeIntervalSince1970: 101))
        let newer = try XCTUnwrap(deviceA.latest["m31"])
        deviceA.acknowledge(id: "m31", key: legacy.key)
        XCTAssertEqual(deviceA.pending["m31"], newer)
        deviceB.merge([newer, removal])
        XCTAssertEqual(deviceB.ids, ["m31"])
    }
}
