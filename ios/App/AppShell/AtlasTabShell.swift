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

    @State private var selection: AtlasTab = .tonight

    var body: some View {
        TabView(selection: $selection) {
            TonightView(
                session: session,
                skyPass: skyPass,
                settings: settings,
                checkIns: checkIns,
                model: tonight,
                notifications: notifications,
                router: router)
                .tag(AtlasTab.tonight)
                .tabItem {
                    Label("Tonight", systemImage: "moon.stars")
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

            SkyDictionaryView(tonight: tonight)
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
    case capture
    case learningPathways
    case dictionary
    case profile
}
