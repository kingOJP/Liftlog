import SwiftUI
import LiftLogCore

@main
struct LiftLogApp: App {
    @State private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .preferredColorScheme(.dark)
                .tint(Theme.accent)
        }
        .onChange(of: scenePhase) { _, phase in
            // The PWA pulls on window focus and every 60 s while visible; the
            // same two triggers here, through one serialized entry point.
            if phase == .active { model.appBecameActive() } else { model.appResigned() }
        }
    }
}
