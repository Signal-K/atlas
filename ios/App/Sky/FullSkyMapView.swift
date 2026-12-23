import Foundation
import AtlasCore
import SwiftUI

/// A location-aware catalogue chart. Full sky is the default; observing recommendations
/// remain filtered by the separate SkyVisibility service.
struct FullSkyMapView: View {
    let place: Place?
    let equipment: Equipment
    var onSaveTarget: ((String) -> Void)? = nil

    @State private var showingFullSky = true
    @State private var selectedID: String?
    @State private var centeredID: String?
    @State private var searchText = ""
    @State private var planMessage: String?

    private var timeZone: TimeZone { place?.timeZone ?? .current }

    var body: some View {
        Group {
            if let place {
                mapContent(place)
            } else {
                ContentUnavailableView(
                    "Location needed",
                    systemImage: "location.slash",
                    description: Text("Choose a location in Settings to calculate the local horizon and object positions.")
                )
            }
        }
        .background(Brand.bg.ignoresSafeArea())
        .navigationTitle("Full Sky Map")
        .navigationBarTitleDisplayMode(.inline)
        .accessibilityIdentifier("full-sky-map-route")
    }

    private func mapContent(_ place: Place) -> some View {
        TimelineView(.periodic(from: .now, by: 30)) { context in
            let date = context.date
            let points = mapPoints(at: date, place: place)
            let filteredPoints = searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? points : points.filter {
                $0.name.localizedCaseInsensitiveContains(searchText) || $0.detail.localizedCaseInsensitiveContains(searchText)
            }
            let selected = points.first { $0.id == selectedID }
            let mapCenter = points.first { $0.id == centeredID }?.position ?? HorizontalPosition(altitudeDeg: 90, azimuthDeg: 0)

            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Positions for \(place.name)")
                        .font(.serif(24)).foregroundStyle(Brand.ink)
                    Text(date.formatted(Date.FormatStyle(date: .complete, time: .shortened, timeZone: timeZone)))
                        .font(.subheadline).foregroundStyle(Brand.muted)

                    Picker("Sky view", selection: $showingFullSky) {
                        Text("Full sky").tag(true)
                        Text("Above horizon").tag(false)
                    }
                    .pickerStyle(.segmented)
                    .accessibilityIdentifier("full-sky-map-mode")

                    Text(showingFullSky
                         ? "Full sky is shown by default. Objects below the horizon are dimmed over the shaded ground and remain searchable; they cannot be observed from here now."
                         : "Showing objects above the horizon that meet the \(equipment.label.lowercased()) limit. Clouds, light pollution and local obstructions can still affect visibility.")
                        .font(.caption).foregroundStyle(Brand.muted)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("full-sky-map-explanation")

                    GeometryReader { geometry in
                        SkyMapCanvas(points: filteredPoints, selectedID: selectedID, showingFullSky: showingFullSky, centerPosition: mapCenter)
                            .contentShape(Rectangle())
                            .gesture(SpatialTapGesture().onEnded { value in
                                if let hit = nearestPoint(to: value.location, in: filteredPoints, size: geometry.size, center: mapCenter) {
                                    selectedID = hit.id
                                    centeredID = hit.id
                                }
                            })
                    }
                    .aspectRatio(1, contentMode: .fit)
                    .frame(maxWidth: 620)
                    .frame(maxWidth: .infinity)
                    .accessibilityLabel(showingFullSky ? "Full-sky map with below-horizon objects dimmed" : "Map of objects above the horizon")

                    HStack {
                        Image(systemName: "magnifyingglass").foregroundStyle(Brand.muted)
                        TextField("Search sky objects", text: $searchText)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                            .accessibilityIdentifier("full-sky-map-search")
                        if !searchText.isEmpty { Button("Clear") { searchText = "" }.font(.caption) }
                    }
                    .padding(11).background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
                    if !searchText.isEmpty {
                        ForEach(filteredPoints.prefix(6)) { point in
                            Button {
                                selectedID = point.id
                                centeredID = point.id
                            } label: {
                                HStack {
                                    Text(point.name).foregroundStyle(Brand.ink)
                                    Spacer()
                                    Text("\(point.position.altitudeDeg >= 0 ? "Above" : "Below") horizon · \(String(format: "%+.1f°", point.position.altitudeDeg))")
                                        .font(.caption).foregroundStyle(Brand.muted)
                                }.padding(.vertical, 3)
                            }.accessibilityIdentifier("full-sky-map-result-\(point.id)")
                        }
                    }
                    if centeredID != nil {
                        Button("Center on zenith") { centeredID = nil }
                            .font(.caption.weight(.semibold)).foregroundStyle(Brand.violet)
                    }

                    HStack(spacing: 14) {
                        legendDot(.white, label: "Above horizon")
                        if showingFullSky { legendDot(Brand.moonlight.opacity(0.55), label: "Below horizon") }
                    }
                    .font(.caption)
                    .foregroundStyle(Brand.muted)

                    if let selected {
                        objectDetails(selected, date: date, place: place)
                    } else {
                        Label("Tap a plotted object for its type, magnitude, altitude and direction.", systemImage: "hand.tap")
                            .font(.subheadline).foregroundStyle(Brand.muted)
                            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                            .background(Brand.surface, in: RoundedRectangle(cornerRadius: 14))
                    }

                    if place.isFallback {
                        Label("Approximate location: \(place.name). Choose a local location in Settings for accurate directions.", systemImage: "location.slash")
                            .font(.caption).foregroundStyle(Brand.muted)
                            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                            .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
                    }
                }
                .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 28)
                .frame(maxWidth: 720).frame(maxWidth: .infinity)
            }
        }
    }

    private func mapPoints(at date: Date, place: Place) -> [SkyMapPoint] {
        let equipmentVisible = Set(SkyVisibility.visible(
            with: equipment,
            at: date,
            latitude: place.latitude,
            longitude: place.longitude,
            moonIlluminationPct: MoonPhase.illuminationPercent(at: date)
        ).map(\.id))

        let catalogPoints = SkyVisibility.allObjects.map { object in
            let position = Astro.horizontal(raHours: object.raHours, decDeg: object.decDeg, at: date,
                                            latitude: place.latitude, longitude: place.longitude)
            return SkyMapPoint(id: object.id, name: object.name, kind: object.kind, detail: object.detail,
                               magnitude: object.magnitude, position: position,
                               equipmentVisible: equipmentVisible.contains(object.id))
        }
        let moonPosition = Astro.moonPosition(at: date, latitude: place.latitude, longitude: place.longitude)
        let moon = SkyMapPoint(id: "moon", name: "Moon", kind: .deepSky, detail: "Natural satellite",
                               magnitude: -12.6, position: moonPosition,
                               equipmentVisible: moonPosition.altitudeDeg >= 5)
        return (catalogPoints + [moon]).filter { showingFullSky || ($0.position.altitudeDeg >= 0 && $0.equipmentVisible) }
    }

    private func nearestPoint(to location: CGPoint, in points: [SkyMapPoint], size: CGSize, center: HorizontalPosition) -> SkyMapPoint? {
        let candidates = points.filter { showingFullSky || $0.position.altitudeDeg >= 0 }
        return candidates
            .map { ($0, skyMapPoint($0.position, size: size, center: center).distance(to: location)) }
            .filter { $0.1 <= 24 }
            .min { $0.1 < $1.1 }?.0
    }

    private func objectDetails(_ point: SkyMapPoint, date: Date, place: Place) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(point.name).font(.serif(22)).foregroundStyle(Brand.ink)
            Text(point.detail.capitalized).font(.subheadline).foregroundStyle(Brand.muted)
            Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 6) {
                detailRow("clock", "Local time", date.formatted(Date.FormatStyle(date: .omitted, time: .shortened, timeZone: place.timeZone)))
                detailRow("location.north.fill", "Position", "\(point.position.compass) · \(String(format: "%+.1f°", point.position.altitudeDeg)) altitude")
                detailRow("scope", "Azimuth", "\(Int(point.position.azimuthDeg.rounded()))° from north")
                detailRow("sparkles", "Magnitude", point.magnitude.formatted(.number.precision(.fractionLength(1))))
                detailRow("sun.horizon", "Horizon", point.position.altitudeDeg > 0 ? "Above horizon" : point.position.altitudeDeg < 0 ? "Below horizon" : "At horizon")
            }
            if point.position.altitudeDeg < 0 {
                Label("Below the horizon here now. Browse this target, then choose a later time when it rises.", systemImage: "moon.zzz")
                    .font(.caption).foregroundStyle(Brand.muted).fixedSize(horizontal: false, vertical: true)
            }
            if let onSaveTarget {
                Button("Save target for Tonight") {
                    onSaveTarget(point.id)
                    planMessage = point.position.altitudeDeg < 0
                        ? "Saved target. It is below the horizon here now; open its Tonight details to check for a future observing window."
                        : "Saved target. Open its Tonight details to check darkness and local conditions."
                }
                    .font(.system(size: 14, weight: .semibold)).tint(Brand.violet)
                    .accessibilityIdentifier("sky-map-save-target")
                if let planMessage {
                    Text(planMessage).font(.caption).foregroundStyle(Brand.muted)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("sky-map-plan-message")
                }
            }
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.surface, in: RoundedRectangle(cornerRadius: 14))
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("full-sky-map-object-details")
    }

    private func detailRow(_ symbol: String, _ title: String, _ value: String) -> some View {
        GridRow(alignment: .firstTextBaseline) {
            Image(systemName: symbol).foregroundStyle(Brand.violet).frame(width: 18)
            Text(title).font(.caption).foregroundStyle(Brand.muted)
            Text(value).font(.subheadline.weight(.medium)).foregroundStyle(Brand.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func legendDot(_ color: Color, label: String) -> some View {
        HStack(spacing: 5) {
            Circle().fill(color).frame(width: 8, height: 8)
            Text(label)
        }
    }
}

private struct SkyMapPoint: Identifiable {
    let id: String
    let name: String
    let kind: SkyObject.Kind
    let detail: String
    let magnitude: Double
    let position: HorizontalPosition
    let equipmentVisible: Bool
}

private struct SkyMapCanvas: View {
    let points: [SkyMapPoint]
    let selectedID: String?
    let showingFullSky: Bool
    let centerPosition: HorizontalPosition

    var body: some View {
        Canvas { context, size in
            let radius = min(size.width, size.height) / 2 - 28
            let center = CGPoint(x: size.width / 2, y: size.height / 2)
            let paper = Color(red: 0.95, green: 0.94, blue: 0.91)

            var horizon = Path()
            for index in 0...180 {
                let azimuth = Double(index) * 2
                let projected = skyMapPoint(HorizontalPosition(altitudeDeg: 0, azimuthDeg: azimuth), size: size, center: centerPosition)
                if index == 0 { horizon.move(to: projected) } else { horizon.addLine(to: projected) }
            }
            horizon.closeSubpath()
            if showingFullSky {
                var ground = Path()
                let centerAboveHorizon = centerPosition.altitudeDeg > 0
                if centerAboveHorizon {
                    ground.addEllipse(in: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
                    ground.addPath(horizon)
                } else {
                    ground.addPath(horizon)
                }
                if centerPosition.altitudeDeg != 0 {
                    context.fill(ground, with: .color(Color(red: 0.28, green: 0.24, blue: 0.28).opacity(0.68)), style: FillStyle(eoFill: centerAboveHorizon))
                }
            }
            context.stroke(horizon, with: .color(paper.opacity(0.66)), style: StrokeStyle(lineWidth: 1.5, dash: showingFullSky ? [5, 4] : []))
            for (label, azimuth) in [("N", 0.0), ("E", 90.0), ("S", 180.0), ("W", 270.0)] {
                let angle = azimuth * .pi / 180
                let horizonPoint = skyMapPoint(HorizontalPosition(altitudeDeg: 0, azimuthDeg: azimuth), size: size, center: centerPosition)
                let vector = CGPoint(x: horizonPoint.x - center.x, y: horizonPoint.y - center.y)
                let magnitude = max(hypot(vector.x, vector.y), 1)
                let point = CGPoint(x: horizonPoint.x + vector.x / magnitude * 10, y: horizonPoint.y + vector.y / magnitude * 10)
                context.draw(Text(label).font(.mono(13)).foregroundStyle(label == "N" ? Brand.flagship : paper.opacity(0.8)), at: point)
            }
            if showingFullSky {
                context.draw(Text("BELOW HORIZON").font(.mono(9)).foregroundStyle(paper.opacity(0.5)),
                             at: CGPoint(x: center.x, y: center.y + radius * 0.74))
            }

            for point in points {
                let belowHorizon = point.position.altitudeDeg < 0
                guard showingFullSky || !belowHorizon else { continue }
                let location = skyMapPoint(point.position, size: size, center: centerPosition)
                let diameter: CGFloat = point.kind == .star
                    ? CGFloat(max(2, 7 - 1.2 * min(max(point.magnitude, -1.5), 4))) : 6
                let tint: Color = belowHorizon
                    ? Brand.moonlight.opacity(0.48)
                    : point.kind == .star ? paper : Color(red: 0.55, green: 0.85, blue: 0.9)

                if point.id == selectedID {
                    context.stroke(Path(ellipseIn: CGRect(x: location.x - 12, y: location.y - 12, width: 24, height: 24)),
                                   with: .color(Brand.violet), lineWidth: 2)
                }
                if point.kind == .star {
                    context.fill(Path(ellipseIn: CGRect(x: location.x - diameter / 2, y: location.y - diameter / 2,
                                                        width: diameter, height: diameter)), with: .color(tint))
                } else {
                    context.stroke(Path(ellipseIn: CGRect(x: location.x - diameter, y: location.y - diameter / 1.6,
                                                          width: diameter * 2, height: diameter * 1.25)),
                                   with: .color(tint), lineWidth: 1.4)
                }
                if point.magnitude < 1 || point.id == selectedID {
                    context.draw(Text(point.name).font(.mono(10)).foregroundStyle(paper.opacity(belowHorizon ? 0.55 : 0.9)),
                                 at: CGPoint(x: location.x, y: location.y + diameter / 2 + 7), anchor: .top)
                }
            }
        }
        .background(Brand.night, in: Circle())
        .clipShape(Circle())
    }
}

private func skyMapPoint(_ position: HorizontalPosition, size: CGSize, center: HorizontalPosition) -> CGPoint {
    let radius = min(size.width, size.height) / 2 - 28
    let mapCenter = CGPoint(x: size.width / 2, y: size.height / 2)
    let projected = SkyMapProjection.point(position, centeredAt: center)
    return CGPoint(x: mapCenter.x + projected.x * radius, y: mapCenter.y + projected.y * radius)
}

private extension CGPoint {
    func distance(to other: CGPoint) -> CGFloat {
        hypot(x - other.x, y - other.y)
    }
}
