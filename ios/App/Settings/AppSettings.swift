import AtlasCore
import Foundation
import Observation
import SwiftUI

enum AppearanceMode: String, CaseIterable, Identifiable {
    case system, light, dark

    var id: String { rawValue }
    var title: String {
        switch self {
        case .system: "System"
        case .light: "Light"
        case .dark: "Dark"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

/// Local account preferences: observing profile and alert choices for this device.
/// A missing quiz answer is how first launch (or an unconfigured account) is detected.
@Observable @MainActor
final class AppSettings {
    private enum Key {
        static let equipment = "atlas.equipment"
        static let learningExperience = "atlas.learning.experience"
        static let learningInterests = "atlas.learning.interests"
        static let clearNights = "atlas.alerts.clearNights"
        static let events = "atlas.alerts.events"
        static let appearance = "atlas.appearance"
    }

    private let defaults: UserDefaults
    private var activeProfileID = "guest"
    private let arguments: [String]
    let device: DeviceProfile

    // Appearance belongs to this device, not to the signed-in profile.
    var appearance: AppearanceMode {
        didSet { defaults.set(appearance.rawValue, forKey: Key.appearance) }
    }

    var equipment: Equipment? {
        didSet { defaults.set(equipment?.rawValue, forKey: profileKey("equipment")) }
    }
    var learningExperience: LearningExperience? {
        didSet { defaults.set(learningExperience?.rawValue, forKey: profileKey("experience")) }
    }
    var learningInterests: [LearningInterest] {
        didSet { defaults.set(learningInterests.map(\.rawValue), forKey: profileKey("interests")) }
    }
    var clearNightAlerts: Bool {
        didSet { defaults.set(clearNightAlerts, forKey: Key.clearNights) }
    }
    var eventAlerts: Bool {
        didSet { defaults.set(eventAlerts, forKey: Key.events) }
    }

    var needsOnboarding: Bool { equipment == nil || learningExperience == nil || learningInterests.isEmpty }
    var alertPreferences: AlertPreferences { AlertPreferences(clearNights: clearNightAlerts, events: eventAlerts) }
    var anyAlertsOn: Bool { clearNightAlerts || eventAlerts }

    init(defaults: UserDefaults = .standard, device: DeviceProfile = DeviceCatalog.current(), arguments: [String] = ProcessInfo.processInfo.arguments) {
        self.defaults = defaults
        self.device = device
        self.arguments = arguments
        appearance = defaults.string(forKey: Key.appearance).flatMap(AppearanceMode.init(rawValue:)) ?? .system
        equipment = nil
        learningExperience = nil
        learningInterests = []
        clearNightAlerts = true
        eventAlerts = true
        // `-AtlasEquipment phone|binoculars|telescope` and `-AtlasResetOnboarding` are for screenshots and UI tests.
        if arguments.contains("-AtlasResetOnboarding") {
            defaults.removeObject(forKey: Key.equipment)
            defaults.removeObject(forKey: Key.learningExperience)
            defaults.removeObject(forKey: Key.learningInterests)
            defaults.removeObject(forKey: profileKey("equipment"))
            defaults.removeObject(forKey: profileKey("experience"))
            defaults.removeObject(forKey: profileKey("interests"))
        }
        if let i = arguments.firstIndex(of: "-AtlasEquipment"), i + 1 < arguments.count, let forced = Equipment(rawValue: arguments[i + 1]) {
            defaults.set(forced.rawValue, forKey: profileKey("equipment"))
            if defaults.string(forKey: profileKey("experience")) == nil {
                defaults.set(LearningExperience.new.rawValue, forKey: profileKey("experience"))
            }
            if defaults.stringArray(forKey: profileKey("interests")) == nil {
                defaults.set([LearningInterest.moon.rawValue], forKey: profileKey("interests"))
            }
        }
        equipment = Equipment.stored(defaults.string(forKey: profileKey("equipment")) ?? defaults.string(forKey: Key.equipment))
        learningExperience = (defaults.string(forKey: profileKey("experience")) ?? defaults.string(forKey: Key.learningExperience)).flatMap { LearningExperience(rawValue: $0) }
        learningInterests = (defaults.stringArray(forKey: profileKey("interests")) ?? defaults.stringArray(forKey: Key.learningInterests) ?? []).compactMap { LearningInterest(rawValue: $0) }
        clearNightAlerts = defaults.object(forKey: Key.clearNights) as? Bool ?? true
        eventAlerts = defaults.object(forKey: Key.events) as? Bool ?? true
    }

    func activateProfile(userID: String?) {
        let nextID = userID ?? "guest"
        guard activeProfileID != nextID else { return }
        activeProfileID = nextID

        if arguments.contains("-AtlasResetOnboarding") {
            defaults.removeObject(forKey: profileKey("equipment"))
            defaults.removeObject(forKey: profileKey("experience"))
            defaults.removeObject(forKey: profileKey("interests"))
        }

        if let i = arguments.firstIndex(of: "-AtlasEquipment"), i + 1 < arguments.count,
           let forced = Equipment(rawValue: arguments[i + 1]) {
            defaults.set(forced.rawValue, forKey: profileKey("equipment"))
            if defaults.string(forKey: profileKey("experience")) == nil { defaults.set(LearningExperience.new.rawValue, forKey: profileKey("experience")) }
            if defaults.stringArray(forKey: profileKey("interests")) == nil { defaults.set([LearningInterest.moon.rawValue], forKey: profileKey("interests")) }
        }

        equipment = Equipment.stored(defaults.string(forKey: profileKey("equipment")))
        learningExperience = defaults.string(forKey: profileKey("experience")).flatMap { LearningExperience(rawValue: $0) }
        learningInterests = (defaults.stringArray(forKey: profileKey("interests")) ?? []).compactMap { LearningInterest(rawValue: $0) }
    }

    private func profileKey(_ name: String) -> String { "atlas.profile.\(activeProfileID).\(name)" }
}
