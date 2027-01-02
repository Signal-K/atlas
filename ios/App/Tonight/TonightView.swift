import AtlasCore
import SwiftUI

/// Tonight, kept short: the verdict, one way into the sky, the best shot, and what's coming. Everything
/// else (the night timeline, extra targets, later events) is one tap away rather than on the first screen.
/// The paper stars behind drift at their own pace as you scroll, and each card settles into place.
struct TonightView: View {
    let session: SessionStore
    let skyPass: SkyPassStore
    let settings: AppSettings
    let checkIns: CheckInStore
    @State var model: TonightModel
    let notifications: NotificationManager
    let router: NotificationRouter
    let savedTargets: SavedSkyTargetState

    @Environment(\.scenePhase) private var scenePhase
    @State private var detail: DetailItem?
    @State private var showSettings = false
    @State private var showSkyPass = false
    @State private var showSky = false
    @State private var camera: CameraRequest?
    @State private var checkInEvent: SkyEvent?
    @State private var showAllTargets = false
    @State private var showAllUpcoming = false
    @State private var showTimeline = false
    @State private var showMeteorShowers = false
    @State private var showTonightTargets = false
    @State private var skyglow: SkyglowReading?
    @State private var skyglowStatus = "Checking…"

    var body: some View {
        NavigationStack {
        ZStack {
            PaperBackdrop(drift: 0, warp: session.warp)
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        header
                        if model.showingSavedData { savedSkyStatus }
                        if let plan = model.plan, model.phase == .ready { feed(plan) } else { Skeleton() }
                    }
                    .padding(.horizontal, 16).padding(.bottom, 40)
                    .frame(maxWidth: 640).frame(maxWidth: .infinity)
                }
                .coordinateSpace(name: "feed")
                .refreshable { await reload() }
                .onChange(of: model.phase) { _, phase in
                    let args = ProcessInfo.processInfo.arguments
                    guard phase == .ready else { return }
                    // `-AtlasScrollTo <section>` (testing / screenshots): tonight, photo, coming.
                    if let i = args.firstIndex(of: "-AtlasScrollTo"), i + 1 < args.count {
                        Task { try? await Task.sleep(for: .milliseconds(600)); proxy.scrollTo(args[i + 1], anchor: .top) }
                    }
                    applyPendingRoute(proxy)
                }
                .onChange(of: router.changeToken) { _, _ in applyPendingRoute(proxy) }
            }
        }
        .task(id: skyglowLocationKey) {
            skyglow = nil
            skyglowStatus = "Checking…"
            guard let place = model.place, !place.isFallback else { return }
            let key = skyglowLocationKey
            do {
                let result = try await SkyglowClient(baseURL: Config.pocketBaseURL).reading(latitude: place.latitude, longitude: place.longitude)
                guard !Task.isCancelled, key == skyglowLocationKey else { return }
                skyglow = result
                skyglowStatus = result.label
            } catch {
                guard !Task.isCancelled, key == skyglowLocationKey else { return }
                skyglowStatus = (error as? SkyglowError) == .limited ? "Provider limit reached" : "Unavailable"
            }
        }
        .task(id: refreshKey) { if scenePhase == .active { await reload() } }
        // `-AtlasOpenSkyPass` (testing / screenshots): present the Sky Pass sheet on arrival.
        .task { if ProcessInfo.processInfo.arguments.contains("-AtlasOpenSkyPass") { try? await Task.sleep(for: .seconds(1)); showSkyPass = true } }
        // `-AtlasOpenSky` / `-AtlasOpenSettings` / `-AtlasOpenCheckIn` (testing / screenshots): open those screens once the plan is ready.
        .onChange(of: model.phase) { _, phase in
            let args = ProcessInfo.processInfo.arguments
            guard phase == .ready else { return }
            Task {
                try? await Task.sleep(for: .milliseconds(800))
                if args.contains("-AtlasOpenSky") { showSky = true }
                if args.contains("-AtlasOpenSettings") { showSettings = true }
                if args.contains("-AtlasOpenCheckIn"), let plan = model.plan {
                    checkInEvent = TonightPlanner.activeNow(model.allEvents, now: Date(), latitude: plan.latitude, longitude: plan.longitude).first
                }
            }
        }
        .sheet(item: $detail) { item in
            DetailSheet(item: item, timeZone: model.plan?.timeZone ?? .current, device: settings.device,
                        camera: cameraPlan(for: item)) { plan in
                detail = nil
                Task { try? await Task.sleep(for: .milliseconds(400)); camera = CameraRequest(plan: plan) }
            }
            .presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showSettings) {
            SettingsSheet(settings: settings, session: session, skyPass: skyPass,
                          alertsChanged: { Task { await rescheduleAlerts() } },
                          openSkyPass: { showSettings = false; Task { try? await Task.sleep(for: .milliseconds(350)); showSkyPass = true } },
                          dismiss: { showSettings = false })
                .presentationDetents([.large]).presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showSkyPass) {
            SkyPassView(store: skyPass, signedIn: session.userID != nil) { showSkyPass = false }
                .presentationDetents([.large]).presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showMeteorShowers) {
            NavigationStack { MeteorShowerGuideView(tonight: model).toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { showMeteorShowers = false } } } }
        }
        .fullScreenCover(isPresented: $showSky) {
            if let plan = model.plan { SkyView(plan: plan, settings: settings) { showSky = false } }
        }
        .fullScreenCover(item: $camera) { request in CameraView(plan: request.plan) { camera = nil } }
        .sheet(item: $checkInEvent) { event in
            if let userID = session.userID, let plan = model.plan {
                CheckInSheet(event: event, equipment: settings.equipment ?? .phone, placeName: model.place?.name,
                             conditions: plan.cloudCoverPct.map { "\(Int($0.rounded()))% cloud, \(plan.moonName)" },
                             userID: userID, store: checkIns) { checkInEvent = nil }
                    .presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
            }
        }
        .navigationDestination(isPresented: $showTonightTargets) {
            TonightTargetsView(plan: model.plan, timeZone: model.plan?.timeZone ?? .current)
        }
        }
    }

    private func cameraPlan(for item: DetailItem) -> CameraPlan {
        let event: SkyEvent = { switch item { case .target(let t): t.event; case .event(let e): e } }()
        return CameraAdvisor.plan(kind: event.kind, title: event.title, equipment: settings.equipment ?? .phone, device: settings.device,
                                  moonIlluminationPct: MoonPhase.illuminationPercent(at: event.startsAt))
    }

    /// Replaces pending alerts with ones planned from what's on screen. Never asks for permission here:
    /// that happens when the person turns alerts on.
    private func rescheduleAlerts() async {
        guard settings.anyAlertsOn else { await AlertScheduler.removeAll(); return }
        await AlertScheduler.schedule(model.plannedAlerts(preferences: settings.alertPreferences))
        AlertRefresh.schedule()
    }

    private var skyglowLocationKey: String {
        guard let place = model.place, !place.isFallback else { return "unknown" }
        return "\(place.latitude),\(place.longitude)"
    }

    private var skyglowCard: some View {
        VStack(alignment: .leading, spacing: 7) {
            Label("Light pollution", systemImage: "sparkles").font(.subheadline).foregroundStyle(Brand.muted)
            Text(skyglowStatus).font(.headline).foregroundStyle(Brand.ink)
            Text(skyglow?.advice ?? (skyglowStatus == "Checking…" ? "Checking the skyglow model." : "No reliable estimate available."))
                .font(.subheadline).foregroundStyle(Brand.muted)
            if let reading = skyglow {
                Text("Modeled skyglow · \(reading.dataset.year)-\(String(format: "%02d", reading.dataset.month)) · \(reading.quality.coverageVerified ? "coverage verified" : "coverage unverified")" + (reading.dataset.fallbackUsed ? " · earlier fallback" : ""))
                    .font(.caption).foregroundStyle(Brand.muted)
                DisclosureGroup("What does this mean?") {
                    VStack(alignment: .leading, spacing: 6) {
                        if reading.isReliable, let bortle = reading.bortleClass, let sqm = reading.sqm {
                            Text("Estimated Bortle \(bortle) · \(String(format: "%.2f", sqm)) SQM (mag/arcsec²).")
                        }
                        Text("Bortle 1 is darkest, 9 brightest. Higher SQM means darker skies. A model, not a live measurement.")
                        Text("Quality: " + ([reading.quality.status] + reading.quality.flags).joined(separator: ", "))
                    }.font(.caption).foregroundStyle(Brand.muted)
                }.font(.subheadline)
            }
            Link("Light Pollution Data by DarkSkySites.com", destination: URL(string: "https://www.darkskysites.com/")!)
                .font(.caption)
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.surface, in: RoundedRectangle(cornerRadius: 14))
        .padding(.bottom, 12)
        .accessibilityIdentifier("skyglow-card")
    }

    private var refreshKey: String {
        "\(scenePhase):\(session.userID ?? "guest"):\(skyPass.isEntitled):\(session.offlineSkyPassEligible)"
    }

    private func reload() async {
        await model.load(horizonDays: SkyPass.horizonDays(entitled: skyPass.isEntitled),
                         offlineDays: SkyPass.offlineHorizonDays(entitled: session.offlineSkyPassEligible))
        guard !Task.isCancelled else { return }
        if model.forecast != nil, !model.showingSavedData {
            await notifications.scheduleLocalFallback(plan: model.plan, upcoming: model.upcoming)
            await rescheduleAlerts()
        }
    }

    private var savedSkyStatus: some View {
        VStack(alignment: .leading, spacing: 4) {
            Label("Showing saved or on-device sky data", systemImage: "arrow.down.circle")
                .font(.subheadline.weight(.semibold))
            if let city = model.place?.name { Text(city).font(.subheadline) }
            if let date = model.lastSavedEventsAt {
                Text("Calendar saved \(date.formatted(date: .abbreviated, time: .shortened))")
            }
            if let date = model.lastSavedForecastAt, model.forecast != nil {
                Text("Forecast saved \(date.formatted(date: .abbreviated, time: .shortened)). It may be out of date.")
            } else if model.forecast == nil {
                Text("No current cloud forecast. Sky positions are calculated on this device.")
            }
        }
        .font(.caption)
        .foregroundStyle(Brand.muted)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, 12)
        .accessibilityIdentifier("saved-sky-status")
    }

    // MARK: Chrome

    private var header: some View {
        AtlasPageHeader(
            title: model.place.map { "Tonight in \($0.name)" } ?? "Tonight",
            eyebrow: "Atlas",
            subtitle: model.place?.isFallback == true ? "Location is off, so this is a default city." : nil
        ) {
            Button { Haptics.tap(); showSettings = true } label: {
                Image(systemName: "gearshape")
                    .font(.system(size: 18, weight: .medium))
                    .foregroundStyle(Brand.ink)
                    .frame(width: 44, height: 44)
                    .background(Brand.surface, in: Circle())
                    .overlay(Circle().strokeBorder(Brand.line))
            }
            .accessibilityLabel("Settings")
        }
    }

    // MARK: Feed

    @ViewBuilder private func feed(_ plan: TonightPlan) -> some View {
        Color.clear.frame(height: 0).id("tonight")
        checkInSection(plan)
        VerdictCard(plan: plan, weatherProblem: model.weatherProblem).feedEntrance()
        if model.place?.isFallback == false { skyglowCard }
        SavedSkyTargetsSection(tonight: model, savedTargets: savedTargets, accountID: session.userID,
                               extended: showAllTargets || showAllUpcoming)
        bestShotSection(plan)
        Button { showTonightTargets = true } label: {
            Label("What to observe tonight", systemImage: "sparkles")
                .font(.system(size: 16, weight: .semibold)).foregroundStyle(Brand.ink)
                .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading).padding(.horizontal, 14)
                .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityHint("Opens tonight’s observing targets with viewing details")
        if let equipment = settings.equipment, equipment != .phone {
            DeepSkyTonightSection(plan: plan, equipment: equipment)
        }
        comingSection(plan)
        Text("Weather by Open-Meteo. Sky positions computed on your device.").font(.system(size: 12)).foregroundStyle(Brand.muted).padding(.top, 28)
    }

    /// Re-evaluated every minute so the card appears when an event starts and goes when it ends.
    @ViewBuilder private func checkInSection(_ plan: TonightPlan) -> some View {
        TimelineView(.everyMinute) { context in
            let active = TonightPlanner.activeNow(model.allEvents, now: context.date, latitude: plan.latitude, longitude: plan.longitude)
            if !active.isEmpty {
                VStack(spacing: 12) {
                    ForEach(active.prefix(2)) { event in
                        CheckInCard(event: event, timeZone: plan.timeZone, checkedInAt: checkIns.checkedInAt(event.id), signedIn: session.userID != nil) {
                            if session.userID == nil { session.signOut() } else { checkInEvent = event }
                        }
                        .feedEntrance()
                    }
                }
                .padding(.bottom, 12)
            }
        }
    }

    @ViewBuilder private func bestShotSection(_ plan: TonightPlan) -> some View {
        SectionHead(kicker: plan.targets.count > 1 ? "Best shot tonight" : "Shot tonight").id("photo")
        VStack(spacing: 12) {
            if let first = plan.targets.first {
                TargetCard(target: first, timeZone: plan.timeZone) { detail = .target(first) }.feedEntrance()
                if plan.targets.count > 1 {
                    if showAllTargets {
                        ForEach(plan.targets.dropFirst()) { t in TargetCard(target: t, timeZone: plan.timeZone) { detail = .target(t) } }
                    }
                    ExpandButton(title: showAllTargets ? "Show fewer" : "\(plan.targets.count - 1) more tonight", expanded: showAllTargets) {
                        withAnimation(.smooth(duration: 0.35)) { showAllTargets.toggle() }
                    }
                }
            } else {
                quietCard(plan)
            }
            ExpandButton(title: showTimeline ? "Hide night timeline" : "When to shoot tonight", expanded: showTimeline, symbol: "clock") {
                withAnimation(.smooth(duration: 0.35)) { showTimeline.toggle() }
            }
            if showTimeline { NightCard(plan: plan).transition(.opacity.combined(with: .move(edge: .top))) }
        }
    }

    private func quietCard(_ plan: TonightPlan) -> AnyView {
        let problem = model.eventsProblem
        let detailText: String = problem ?? (plan.rating == .skip
            ? "Clouds are the story tonight, so there are no targets worth the trip."
            : "No marquee events are visible from here tonight. Open Sky Guide to browse what is above the horizon.")
        if problem == nil {
            return AnyView(MessageCard(symbol: "camera.viewfinder", kicker: "Quiet night", title: "Nothing scheduled", detail: detailText).feedEntrance())
        }
        return AnyView(MessageCard(symbol: "wifi.exclamationmark", kicker: "Events unavailable", title: "Couldn't load sky events", detail: detailText,
                                   actionTitle: "Try again", action: { Task { await reload() } })
            .feedEntrance())
    }

    @ViewBuilder private func comingSection(_ plan: TonightPlan) -> some View {
        let showerSoon = model.allEvents.contains { event in
            guard event.kind == "meteor_shower" else { return false }
            let start = event.startsAt
            let end = event.endsAt
            return end >= Date() && start <= Date().addingTimeInterval(14 * 86400)
        }
        if showerSoon {
            Button { showMeteorShowers = true } label: {
                Label("Meteor showers · local viewing times", systemImage: "sparkles")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                    .background(Brand.surface, in: RoundedRectangle(cornerRadius: 12))
            }
            .accessibilityIdentifier("feed-meteor-showers")
            .padding(.bottom, 12)
        }
        SectionHead(kicker: "Coming up", trailing: model.upcoming.isEmpty ? nil : "next \(model.horizonDays) days").id("coming")
        if model.upcoming.isEmpty {
            Text(model.eventsProblem == nil ? "No other events in the next \(model.horizonDays) days." : "Events will appear here once Atlas can reach the calendar.")
                .font(.system(size: 16)).foregroundStyle(Brand.muted)
        } else {
            let shown = showAllUpcoming ? model.upcoming : Array(model.upcoming.prefix(4))
            let groups = DayGroup.make(shown, zone: plan.timeZone)
            LazyVStack(alignment: .leading, spacing: 0) {
                ForEach(groups) { group in
                    DayPill(label: group.label)
                    RowGroup(items: group.events) { e in EventRow(event: e, timeZone: plan.timeZone) { detail = .event(e) } }
                        .feedEntrance()
                }
            }
            if model.upcoming.count > 4 {
                ExpandButton(title: showAllUpcoming ? "Show fewer" : "Show all \(model.upcoming.count)", expanded: showAllUpcoming) {
                    withAnimation(.smooth(duration: 0.35)) { showAllUpcoming.toggle() }
                }
                .padding(.top, 10)
            }
        }
        if !skyPass.isEntitled {
            MessageCard(symbol: "lock.fill", kicker: "Sky Pass",
                        title: "See \(SkyPass.passHorizonDays) days ahead",
                        detail: "Atlas shows the next \(SkyPass.freeHorizonDays) days free. Sky Pass extends the outlook to \(SkyPass.passHorizonDays) days so you can plan trips around eclipses, conjunctions and meteor showers.",
                        actionTitle: "Get Sky Pass", action: { Haptics.tap(); Analytics.capture(.skyPassOpened); showSkyPass = true })
                .padding(.top, 12)
        }
    }

    // MARK: Scroll position

    private func applyPendingRoute(_ proxy: ScrollViewProxy) {
        guard model.phase == .ready else { return }
        guard let route = router.consumePendingTonightRoute() else { return }
        switch route {
        case .tonight(let section):
            let anchorID = section == .stars ? "photo" : section.rawValue
            proxy.scrollTo(anchorID, anchor: .top)
        case .skyEvent(let eventID):
            if let target = model.plan?.targets.first(where: { $0.event.id == eventID }) {
                proxy.scrollTo("photo", anchor: .top)
                detail = .target(target)
                return
            }
            if let event = model.upcoming.first(where: { $0.id == eventID }) {
                proxy.scrollTo("coming", anchor: .top)
                detail = .event(event)
                return
            }
            proxy.scrollTo("coming", anchor: .top)
        case .challenge:
            return
        }
    }
}

/// Placeholder cards while the plan is computed.
private struct Skeleton: View {
    @State private var on = false
    var body: some View {
        VStack(spacing: 12) {
            SectionHead(kicker: "Reading the sky…")
            ForEach(0..<3, id: \.self) { i in
                RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Brand.surface).frame(height: i == 0 ? 190 : 120)
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Brand.line))
                    .opacity(on ? 1 : 0.5)
                    .animation(.easeInOut(duration: 0.9).repeatForever().delay(Double(i) * 0.15), value: on)
            }
        }
        .onAppear { on = true }
        .accessibilityElement(children: .ignore).accessibilityLabel("Reading the sky")
    }
}

/// Quiet full-width row that reveals more, so the first screen stays short.
struct ExpandButton: View {
    let title: String
    let expanded: Bool
    var symbol: String?
    let action: () -> Void

    var body: some View {
        Button { Haptics.tap(); action() } label: {
            HStack(spacing: 8) {
                if let symbol { Image(systemName: symbol) }
                Text(title).font(.system(size: 16, weight: .medium))
                Spacer()
                Image(systemName: expanded ? "chevron.up" : "chevron.down").font(.system(size: 13, weight: .semibold))
            }
            .foregroundStyle(Brand.violet).padding(.horizontal, 16).frame(minHeight: 50).contentShape(Rectangle())
            .background(Brand.surface2.opacity(0.6), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityValue(expanded ? "Expanded" : "Collapsed")
    }
}
