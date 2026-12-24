import XCTest

/// Simulator walk-through of the native flows (ASV-121 auth + Tonight, ASV-124 equipment + Sky).
/// Runs on fixtures, so no backend is needed. Screenshots are attached to the result bundle.
final class AtlasFlowTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
        // The location prompt can appear over any screen on first launch.
        addUIInterruptionMonitor(withDescription: "system alerts") { alert in
            for label in ["Allow While Using App", "Allow", "OK"] where alert.buttons[label].exists {
                alert.buttons[label].tap(); return true
            }
            return false
        }
    }

    private func launch(_ args: [String]) {
        app.launchArguments = args
        app.launch()
    }

    /// Opens Settings and signs out (or goes to sign-in for a guest). The control sits in the sheet's account block.
    private func signOutViaSettings() {
        app.buttons["Settings"].tap()
        let row = app.buttons.containing(NSPredicate(format: "label CONTAINS 'Account and Sky Pass'")).firstMatch
        for _ in 0..<5 where !row.isHittable { app.swipeUp() }
        XCTAssertTrue(row.waitForExistence(timeout: 3), "Account row in Settings")
        row.tap()
        let signOut = app.buttons["Sign out"]
        let signIn = app.buttons["Sign in or create account"]
        for _ in 0..<4 where !(signOut.exists || signIn.exists) { app.swipeUp() }
        for _ in 0..<4 where !(signOut.exists || signIn.exists) { app.swipeDown() }
        XCTAssertTrue(signOut.waitForExistence(timeout: 3) || signIn.exists, "account block in Settings")
        shot("settings-account")
        (signOut.exists ? signOut : signIn).tap()
    }

    /// The Keychain survives between runs (a prior fixture sign-in leaves a token), so start from the welcome screen.
    private func launchAtWelcome(_ args: [String]) {
        launch(args)
        dismissPrompts()
        if app.buttons["Settings"].waitForExistence(timeout: 6) { signOutViaSettings() }
    }

    private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name; a.lifetime = .keepAlways
        add(a)
    }

    private func dismissPrompts() {
        app.tap() // lets the interruption monitor fire
        sleep(1)
    }

    private func fillCredentials(email: String, password: String) {
        let e = app.textFields["Email"]
        XCTAssertTrue(e.waitForExistence(timeout: 10), "welcome email field")
        e.tap(); e.typeText(email)
        let p = app.secureTextFields["Password"]
        p.tap(); p.typeText(password)
    }

    func testSignInFailureStaysOnWelcome() {
        launchAtWelcome(["-AtlasFixtureAuth", "-AtlasEquipment", "phone"])
        fillCredentials(email: "a@b.co", password: "wrong")
        app.keyboards.buttons["Go"].tap()
        sleep(2)
        shot("signin-failure")
        XCTAssertTrue(app.buttons.matching(identifier: "Sign in").count > 0, "still on the welcome panel after a failed sign in")
        XCTAssertFalse(app.staticTexts["Tonight"].exists)
    }

    func testCreateAccountReachesTonightThenSignOut() {
        launchAtWelcome(["-AtlasFixtureAuth", "-AtlasFixtures", "-AtlasEquipment", "phone"])
        app.buttons.matching(identifier: "Create account").element(boundBy: 0).tap()
        fillCredentials(email: "new@atlas.test", password: "longenough1")
        app.keyboards.buttons["Go"].tap()
        dismissPrompts()
        XCTAssertTrue(app.buttons["Settings"].waitForExistence(timeout: 15), "Tonight after register")
        shot("tonight-after-register")
        signOutViaSettings()
        XCTAssertTrue(app.buttons["Just look at the sky"].waitForExistence(timeout: 10), "back at welcome")
        shot("after-sign-out")
    }

    func testSavedCalendarAppearsAfterOfflineRelaunch() {
        launch(["-AtlasFixtureSignedIn", "-AtlasEquipment", "phone", "-AtlasFixtures"])
        dismissPrompts()
        XCTAssertTrue(app.buttons["Settings"].waitForExistence(timeout: 8))
        let loadingSaved = app.staticTexts["Showing saved or on-device sky data"]
        let fresh = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: loadingSaved)
        XCTAssertEqual(XCTWaiter.wait(for: [fresh], timeout: 15), .completed)
        app.terminate()
        launch(["-AtlasFixtureSignedIn", "-AtlasEquipment", "phone", "-AtlasFixtureError"])
        dismissPrompts()
        XCTAssertTrue(app.buttons["Settings"].waitForExistence(timeout: 8))
        let savedCalendar = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH %@", "Calendar saved")).firstMatch
        XCTAssertTrue(savedCalendar.waitForExistence(timeout: 8))
        let guide = app.tabBars.buttons["Sky Guide"]
        XCTAssertTrue(guide.isHittable)
        guide.tap()
        XCTAssertTrue(app.staticTexts["Sky dictionary"].waitForExistence(timeout: 8))
    }

    func testDictionaryTargetCanBeSavedAndRemovedFromTonight() {
        launch(["-AtlasFixtureSignedIn", "-AtlasEquipment", "phone", "-AtlasFixtures"])
        dismissPrompts()
        let tabs = app.tabBars
        XCTAssertTrue(tabs.buttons["Sky Guide"].waitForExistence(timeout: 8))
        tabs.buttons["Sky Guide"].tap()
        let dictionary = app.scrollViews.firstMatch
        dictionary.swipeDown()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 8))
        search.tap()
        search.typeText("The Moon")
        let moon = app.buttons["dictionary-object-body-moon"]
        XCTAssertTrue(moon.waitForExistence(timeout: 8))
        moon.tap()

        let save = app.buttons["dictionary-save-to-feed"]
        XCTAssertTrue(save.waitForExistence(timeout: 8))
        if save.label == "Remove from feed" { save.tap() }
        XCTAssertEqual(save.label, "Add to my feed")
        save.tap()
        XCTAssertEqual(save.label, "Remove from feed")
        app.buttons["Done"].tap()

        tabs.buttons["Tonight"].tap()
        let savedMoon = app.buttons["tonight-saved-target-body-moon"]
        for _ in 0..<4 where !savedMoon.isHittable { app.swipeUp() }
        XCTAssertTrue(savedMoon.isHittable)
        savedMoon.tap()
        XCTAssertTrue(save.waitForExistence(timeout: 8))
        save.tap()
        if app.buttons["Done"].exists { app.buttons["Done"].tap() }
        XCTAssertFalse(savedMoon.exists)
    }

    func testGuestReachesTonight() {
        launchAtWelcome(["-AtlasFixtureAuth", "-AtlasFixtures", "-AtlasEquipment", "phone"])
        let guest = app.buttons["Just look at the sky"]
        XCTAssertTrue(guest.waitForExistence(timeout: 10))
        guest.tap()
        dismissPrompts()
        XCTAssertTrue(app.buttons["Settings"].waitForExistence(timeout: 15), "Tonight as guest")
        shot("tonight-guest")
    }

    func testEmptyAndErrorStatesRender() {
        for (flag, name) in [("-AtlasFixtureEmpty", "tonight-empty"), ("-AtlasFixtureError", "tonight-error")] {
            app.terminate()
            launch([flag, "-AtlasFixtureSignedIn", "-AtlasEquipment", "phone"])
            dismissPrompts()
            XCTAssertTrue(app.buttons["Settings"].waitForExistence(timeout: 15), name)
            sleep(2)
            shot(name)
        }
    }

    func testLearningProfileOnboardingThenSkyPage() {
        launch(["-AtlasFixtures", "-AtlasFixtureSignedIn", "-AtlasResetOnboarding"])
        dismissPrompts()
        let experience = app.buttons["learning-experience-new"]
        let telescope = app.buttons["learning-equipment-telescope"]
        let moon = app.buttons["learning-interest-moon"]
        XCTAssertTrue(experience.waitForExistence(timeout: 10), "first run asks about experience")
        shot("learning-profile-onboarding")
        experience.tap()
        telescope.tap()
        for _ in 0..<5 where !moon.isHittable { app.swipeUp() }
        moon.tap()
        app.buttons["build-learning-pathway"].tap()
        dismissPrompts()
        XCTAssertTrue(app.buttons["Settings"].waitForExistence(timeout: 15))
        shot("tonight-telescope")
    }

    func testSkyPageOpensForEquipment() {
        launch(["-AtlasFixtures", "-AtlasFixtureSignedIn", "-AtlasEquipment", "telescope", "-AtlasOpenSky"])
        dismissPrompts()
        XCTAssertTrue(app.buttons["Map"].waitForExistence(timeout: 15), "Sky page toggles Point/Map")
        shot("sky-point")
        app.buttons["Map"].tap()
        sleep(1)
        shot("sky-map")
    }

    func testDictionaryExploresLocalObservingFeed() {
        launch(["-AtlasFixtures", "-AtlasFixtureSignedIn", "-AtlasEquipment", "telescope"])
        dismissPrompts()
        let guide = app.tabBars.buttons["Sky Guide"]
        XCTAssertTrue(guide.waitForExistence(timeout: 15))
        guide.tap()
        let entry = app.buttons["dictionary-explore-sky"]
        XCTAssertTrue(entry.waitForExistence(timeout: 10))
        entry.tap()
        XCTAssertTrue(app.staticTexts["Explore your sky"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.staticTexts["WHAT TO OBSERVE"].waitForExistence(timeout: 15)
                      || app.staticTexts["What to observe"].exists,
                      "The dictionary opens the shared local observing feed rather than an inert destination")
        let target = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "Open target details")).firstMatch
        let empty = app.staticTexts.matching(NSPredicate(format: "label IN %@", ["No dark window right now", "No targets well placed"])).firstMatch
        let resolved = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in target.exists || empty.exists }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [resolved], timeout: 20), .completed, "The local feed resolves to targets or an honest empty state")
        if target.exists {
            target.tap()
            XCTAssertTrue(app.staticTexts["OBSERVING TARGET"].waitForExistence(timeout: 5)
                          || app.staticTexts["Observing target"].exists, "A listed target opens its details")
        }
        app.swipeDown()
        shot("dictionary-observing-feed")
    }

    func testDictionaryOpensFullSkyMap() {
        launch(["-AtlasFixtures", "-AtlasFixtureSignedIn", "-AtlasEquipment", "telescope", "-AtlasFixtureSouthernHemisphere"])
        dismissPrompts()
        let guideTab = app.tabBars.buttons["Sky Guide"]
        XCTAssertTrue(guideTab.waitForExistence(timeout: 15))
        guideTab.tap()
        let mapEntry = app.buttons["dictionary-full-sky-map"]
        XCTAssertTrue(mapEntry.waitForExistence(timeout: 10))
        mapEntry.tap()
        XCTAssertTrue(app.staticTexts["Full Sky Map"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["Full sky"].waitForExistence(timeout: 5), "Full sky is selected by default")
        let search = app.textFields["full-sky-map-search"]
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap(); search.typeText("Polaris\n")
        let result = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "Polaris")).firstMatch
        XCTAssertTrue(result.waitForExistence(timeout: 5), "A below-horizon northern target remains searchable from the southern fixture")
        XCTAssertTrue(result.label.localizedCaseInsensitiveContains("Below horizon"))
        let targetID = String(result.identifier.dropFirst("full-sky-map-result-".count))
        result.tap()
        let details = app.descendants(matching: .any)["full-sky-map-object-details"]
        XCTAssertTrue(details.waitForExistence(timeout: 5))
        XCTAssertTrue(details.label.localizedCaseInsensitiveContains("Below horizon"))
        let saveTarget = app.buttons["sky-map-save-target"]
        XCTAssertTrue(saveTarget.waitForExistence(timeout: 5), "A below-horizon target can be saved for later review")
        saveTarget.tap()
        XCTAssertTrue(app.staticTexts["Saved target. It is below the horizon here now; open its Tonight details to check for a future observing window."].waitForExistence(timeout: 5))
        shot("dictionary-full-sky-map-below-horizon")
        app.buttons["Above horizon"].tap()
        XCTAssertFalse(app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "Polaris")).firstMatch.exists, "Above-horizon filter excludes Polaris")
        app.buttons["Full sky"].tap()
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "Polaris")).firstMatch.waitForExistence(timeout: 5))
        shot("dictionary-full-sky-map-full")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.tabBars.buttons["Tonight"].tap()
        XCTAssertTrue(app.buttons["tonight-saved-target-star-\(targetID)"].waitForExistence(timeout: 10), "Saved map target appears in the existing Tonight target flow")
    }

    func testSkyPassSheetShowsTiersWithoutPolar() {
        launch(["-AtlasFixtureSignedIn", "-AtlasFixtureStore", "-AtlasOpenSkyPass", "-AtlasEquipment", "phone"])
        dismissPrompts()
        XCTAssertTrue(app.staticTexts["Sky Pass"].waitForExistence(timeout: 15))
        shot("skypass")
        XCTAssertFalse(app.staticTexts.containing(NSPredicate(format: "label CONTAINS[c] 'polar'")).element.exists)
    }

    func testCaptureTabOpensThePhotoFirstScreen() {
        launch(["-AtlasFixtureSignedIn", "-AtlasEquipment", "phone", "-AtlasFixtures"])
        dismissPrompts()

        let captureTab = app.tabBars.buttons["Capture"]
        XCTAssertTrue(captureTab.waitForExistence(timeout: 10), "Capture tab is available from the main shell")
        captureTab.tap()

        XCTAssertTrue(app.staticTexts["Start with a sky photo"].waitForExistence(timeout: 8))
        XCTAssertTrue(app.buttons["capture-primary-action"].exists, "Empty state offers a prominent library picker")
        XCTAssertTrue(app.buttons["capture-camera-action"].exists,
                      "Camera remains available as a secondary capture path")
        shot("capture-empty")
    }

    func testLearningPathOpensCaptureFromItsAction() {
        launch(["-AtlasFixtureSignedIn", "-AtlasEquipment", "phone", "-AtlasFixtures"])
        dismissPrompts()

        app.tabBars.buttons["Learn"].tap()
        let openCapture = app.buttons["Open Capture"].firstMatch
        XCTAssertTrue(openCapture.waitForExistence(timeout: 10), "Moon observing task offers Capture")
        openCapture.tap()

        XCTAssertTrue(app.staticTexts["Start with a sky photo"].waitForExistence(timeout: 8))
        XCTAssertTrue(app.buttons["capture-primary-action"].exists)
        shot("capture-from-learning")
    }
}
