import AtlasCore
import SwiftUI

/// A short observing quiz that personalizes the weekly pathway.
struct LearningProfileOnboardingView: View {
    let settings: AppSettings
    @State private var equipment: Equipment?
    @State private var experience: LearningExperience?
    @State private var interests: Set<LearningInterest> = []

    private var canContinue: Bool { equipment != nil && experience != nil && !interests.isEmpty }

    var body: some View {
        ZStack {
            Brand.bg.ignoresSafeArea()
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    VStack(alignment: .leading, spacing: 8) {
                        Kicker(text: "Your sky, your pace")
                        Text("Let’s make a path for you.").font(.serif(32)).foregroundStyle(Brand.ink)
                        Text("Three quick questions help Atlas match learning tasks to your gear and the clear nights ahead.")
                            .font(.system(size: 16)).foregroundStyle(Brand.muted).fixedSize(horizontal: false, vertical: true)
                    }

                    question("1 · How much astronomy have you done?", subtitle: "Choose the level that feels right today.") {
                        ForEach(LearningExperience.allCases) { value in
                            choiceRow(value.title, detail: value.detail, selected: experience == value) { experience = value }
                                .accessibilityIdentifier("learning-experience-\(value.rawValue)")
                        }
                    }

                    question("2 · What do you observe with?", subtitle: "Pick your main equipment. You can change it in Settings.") {
                        ForEach(Equipment.allCases) { value in
                            choiceRow(value.label, detail: value.blurb, symbol: value.symbol, selected: equipment == value) { equipment = value }
                                .accessibilityIdentifier("learning-equipment-\(value.rawValue)")
                        }
                    }

                    question("3 · What would you like to find?", subtitle: "Choose all the objects that interest you.") {
                        ForEach(LearningInterest.allCases) { interest in
                            choiceRow(interest.title, detail: interest.detail, symbol: interest.symbol, selected: interests.contains(interest)) {
                                if interests.contains(interest) { interests.remove(interest) } else { interests.insert(interest) }
                            }
                            .accessibilityIdentifier("learning-interest-\(interest.rawValue)")
                        }
                    }

                    Button {
                        guard let equipment, let experience else { return }
                        settings.equipment = equipment
                        settings.learningExperience = experience
                        settings.learningInterests = LearningInterest.allCases.filter(interests.contains)
                        Analytics.capture(.onboardingCompleted, ["equipment": equipment.rawValue, "experience": experience.rawValue,
                                                                 "interest_count": interests.count])
                        Haptics.success()
                    } label: {
                        Text("Build my learning pathway").font(.system(size: 17, weight: .semibold)).foregroundStyle(Brand.bg)
                            .frame(maxWidth: .infinity, minHeight: 54).background(canContinue ? Brand.violet : Brand.line2, in: Capsule())
                    }
                    .buttonStyle(PressableStyle()).disabled(!canContinue).padding(.bottom, 18)
                    .accessibilityIdentifier("build-learning-pathway")
                    .accessibilityHint(canContinue ? "Builds your weekly observing pathway." : "Answer each question and choose at least one object of interest.")
                }
                .padding(.horizontal, 20).padding(.top, 28).frame(maxWidth: 560).frame(maxWidth: .infinity)
            }
        }
        .task { Analytics.screen("Onboarding learning profile") }
    }

    private func question<Content: View>(_ title: String, subtitle: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.serif(22)).foregroundStyle(Brand.ink)
            Text(subtitle).font(.system(size: 14)).foregroundStyle(Brand.muted)
            VStack(spacing: 8, content: content)
        }
    }

    private func choiceRow(_ title: String, detail: String, symbol: String? = nil, selected: Bool, action: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); withAnimation(.smooth(duration: 0.2), action) } label: {
            HStack(spacing: 12) {
                if let symbol {
                    Image(systemName: symbol).font(.system(size: 18, weight: .medium)).foregroundStyle(Brand.violet)
                        .frame(width: 38, height: 38).background(Brand.violetWash, in: RoundedRectangle(cornerRadius: 11))
                }
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.system(size: 16, weight: .semibold)).foregroundStyle(Brand.ink)
                    Text(detail).font(.system(size: 13)).foregroundStyle(Brand.muted).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 21)).foregroundStyle(selected ? Brand.violet : Brand.line2)
            }
            .padding(12).contentShape(Rectangle()).brandCard(accent: selected ? Brand.violet : nil)
        }
        .buttonStyle(PressableStyle()).accessibilityElement(children: .combine)
        .accessibilityAddTraits(selected ? [.isSelected, .isButton] : .isButton)
    }
}

/// Shared with Settings so the equipment choices stay consistent after onboarding.
struct EquipmentPicker: View {
    @Binding var selection: Equipment

    var body: some View {
        VStack(spacing: 10) {
            ForEach(Equipment.allCases) { equipment in
                let selected = selection == equipment
                Button { Haptics.tap(); withAnimation(.smooth(duration: 0.25)) { selection = equipment } } label: {
                    HStack(spacing: 14) {
                        Image(systemName: equipment.symbol).font(.system(size: 22, weight: .medium))
                            .foregroundStyle(Brand.violet).frame(width: 48, height: 48)
                            .background(Brand.violetWash, in: RoundedRectangle(cornerRadius: 13, style: .continuous))
                        VStack(alignment: .leading, spacing: 3) {
                            Text(equipment.label).font(.serif(21)).foregroundStyle(Brand.ink)
                            Text(equipment.blurb).font(.system(size: 15)).foregroundStyle(Brand.muted)
                                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: selected ? "checkmark.circle.fill" : "circle").font(.system(size: 22))
                            .foregroundStyle(selected ? Brand.violet : Brand.line2)
                    }
                    .padding(14).contentShape(Rectangle()).brandCard(accent: selected ? Brand.violet : nil)
                }
                .buttonStyle(PressableStyle()).accessibilityElement(children: .combine)
                .accessibilityAddTraits(selected ? [.isSelected, .isButton] : .isButton)
            }
        }
    }
}
