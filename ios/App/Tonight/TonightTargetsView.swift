import AtlasCore
import SwiftUI

/// Full-screen observing list built from the same ranked targets and local sky geometry as Tonight.
struct TonightTargetsView: View {
    let plan: TonightPlan?
    let timeZone: TimeZone

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                AtlasPageHeader(title: "What to observe tonight", eyebrow: "Sky Guide",
                                subtitle: "Targets are ordered for your location and tonight’s viewing window.")
                if let plan, !plan.targets.isEmpty {
                    ForEach(plan.targets) { target in targetCard(target) }
                } else {
                    MessageCard(symbol: "sparkles", kicker: "Tonight’s sky", title: "No targets available",
                                detail: "Atlas couldn’t find a suitable target for this location and viewing window. Try Explore your sky for objects above the horizon.")
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 28).frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
        .background(Brand.bg.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .accessibilityIdentifier("tonight-targets-route")
    }

    private func targetCard(_ target: PhotoTarget) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            ZStack(alignment: .bottomLeading) {
                targetArtwork(for: target)
                .frame(maxWidth: .infinity).frame(height: 132).clipped()
                VStack(alignment: .leading, spacing: 4) {
                    Text(target.event.kind.replacingOccurrences(of: "_", with: " ").uppercased())
                        .font(.mono(10)).tracking(1).foregroundStyle(Brand.moonlight)
                    Text(target.event.title).font(.serif(23)).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                }.padding(14)
                if let rawURL = target.event.imageURL, URL(string: rawURL)?.scheme == "https" {
                    Text(target.event.imageCredit.map { "Illustrative image · \($0)" } ?? "Illustrative image")
                        .font(.caption2).foregroundStyle(.white)
                        .padding(.horizontal, 7).padding(.vertical, 4)
                        .background(.black.opacity(0.62), in: Capsule())
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
                        .padding(7)
                        .accessibilityLabel(target.event.imageCredit.map { "Illustrative image credit: \($0)" } ?? "Illustrative image")
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 14))
            Text(target.viewingNote).font(.body).foregroundStyle(Brand.ink).fixedSize(horizontal: false, vertical: true)
            Grid(alignment: .leading, horizontalSpacing: 8, verticalSpacing: 8) {
                detailRow("clock", "Best time", target.bestTime.formatted(Date.FormatStyle(timeZone: timeZone).hour().minute()))
                if let direction = target.direction {
                    detailRow("location.north.fill", "Direction", "\(direction.compass) · \(Int(direction.altitudeDeg.rounded()))° high")
                }
                detailRow("binoculars.fill", "Equipment", equipmentText(target))
                if target.event.endsAt > target.event.startsAt {
                    detailRow("calendar", "Visible", "\(target.event.startsAt.formatted(Date.FormatStyle(timeZone: timeZone).month(.abbreviated).day().hour().minute())) – \(target.event.endsAt.formatted(Date.FormatStyle(timeZone: timeZone).hour().minute()))")
                }
            }
        }
        .padding(14).brandCard()
        .accessibilityElement(children: .contain)
    }

    private func artworkFallback(for target: PhotoTarget) -> some View {
        RoundedRectangle(cornerRadius: 14).fill(Brand.night.gradient)
            .overlay(alignment: .topTrailing) {
                Image(systemName: icon(for: target.event.kind)).font(.system(size: 38, weight: .light))
                    .foregroundStyle(Brand.moonlight.opacity(0.8)).padding(18)
            }
            .accessibilityLabel("Illustration unavailable; \(target.event.title)")
    }

    @ViewBuilder
    private func targetArtwork(for target: PhotoTarget) -> some View {
        if let rawURL = target.event.imageURL, let url = URL(string: rawURL), url.scheme == "https" {
            remoteArtwork(url: url, target: target)
        } else {
            artworkFallback(for: target)
        }
    }

    private func remoteArtwork(url: URL, target: PhotoTarget) -> some View {
        AsyncImage(url: url) { phase in
            if let image = phase.image {
                image.resizable().scaledToFill()
            } else {
                artworkFallback(for: target)
            }
        }
    }

    private func detailRow(_ symbol: String, _ title: String, _ value: String) -> some View {
        GridRow(alignment: .firstTextBaseline) {
            Image(systemName: symbol).foregroundStyle(Brand.violet).frame(width: 18)
            Text(title).font(.caption.weight(.medium)).foregroundStyle(Brand.muted)
            Text(value).font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func equipmentText(_ target: PhotoTarget) -> String {
        if target.meta.nakedEye { return "Naked eye; phone camera optional" }
        if target.meta.phoneFriendly { return "Naked eye or phone" }
        return "Binoculars or telescope"
    }

    private func icon(for kind: String) -> String {
        switch kind {
        case "moon_phase": "moon.fill"
        case "planet_event", "conjunction": "globe.americas.fill"
        case "meteor_shower": "sparkles"
        case "aurora": "sun.horizon.fill"
        case "deep_sky", "telescope_target": "scope"
        default: "star.fill"
        }
    }
}
