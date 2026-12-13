import AtlasCore
import SwiftUI

struct AtlasTabShell: View {
    let session: SessionStore
    let skyPass: SkyPassStore
    let settings: AppSettings
    let checkIns: CheckInStore
    let tonight: TonightModel
    let client: PocketBaseClient
    let notifications: NotificationManager
    let router: NotificationRouter

    @Environment(\.scenePhase) private var scenePhase
    // `-AtlasOpenTrips` (testing / screenshots): open the trip planner on arrival.
    @State private var selection: AtlasTab = ProcessInfo.processInfo.arguments.contains("-AtlasOpenTrips") ? .trips : .tonight
    @State private var savedTargets = SavedSkyTargetState()

    var body: some View {
        TabView(selection: $selection) {
            TonightView(
                session: session,
                skyPass: skyPass,
                settings: settings,
                checkIns: checkIns,
                model: tonight,
                notifications: notifications,
                router: router,
                savedTargets: savedTargets)
                .tag(AtlasTab.tonight)
                .tabItem {
                    Label("Tonight", systemImage: "moon.stars")
                }

            TripsView(session: session, client: client, tonight: tonight)
                .tag(AtlasTab.trips)
                .tabItem {
                    Label("Trips", systemImage: "map")
                }

            CaptureView(session: session)
                .tag(AtlasTab.capture)
                .tabItem {
                    Label("Capture", systemImage: "camera")
                }

            LearningPathwaysView(session: session, settings: settings, tonight: tonight, router: router) { action in
                switch action {
                case .tonight: selection = .tonight
                case .dictionary: selection = .dictionary
                case .capture: selection = .capture
                }
            }
            .tag(AtlasTab.learningPathways)
            .tabItem {
                Label("Learn", systemImage: "book.closed.fill")
            }

            SkyDictionaryView(tonight: tonight, savedTargets: savedTargets, accountID: session.userID)
                .tag(AtlasTab.dictionary)
                .tabItem {
                    Label("Sky Guide", systemImage: "books.vertical")
                }

            ProfileView(
                session: session,
                skyPass: skyPass,
                service: LiveProfileService(client: client),
                notifications: notifications)
                .tag(AtlasTab.profile)
                .tabItem {
                    Label("Profile", systemImage: "person.crop.circle")
                }
        }
        .tint(Brand.violet)
        .task(id: "\(scenePhase):\(session.userID ?? "guest")") {
            savedTargets.connect(session: session, client: client)
            guard scenePhase == .active, let account = session.userID else { return }
            while !Task.isCancelled {
                await savedTargets.sync(accountID: account)
                try? await Task.sleep(for: .seconds(30))
            }
        }
        .onAppear {
            routeToPendingNotification()
        }
        .onChange(of: router.changeToken) { _, _ in
            routeToPendingNotification()
        }
    }

    private func routeToPendingNotification() {
        guard let route = router.peekPendingRoute() else { return }
        switch route {
        case .challenge:
            selection = .learningPathways
        case .tonight, .skyEvent:
            selection = .tonight
        }
    }
}

private enum AtlasTab: Hashable {
    case tonight
    case trips
    case capture
    case learningPathways
    case dictionary
    case profile
}
