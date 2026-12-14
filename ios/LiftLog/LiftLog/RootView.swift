import SwiftUI
import LiftLogCore

/// Auth gate + the tab shell. Screens arrive in their own files.
struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Group {
            switch model.phase {
            case .loading:
                ProgressView().tint(Theme.accent).frame(maxWidth: .infinity, maxHeight: .infinity).screenBackground()
            case .signedOut:
                SignInView()
            case .ready:
                MainTabView()
            }
        }
        .animation(.easeInOut(duration: 0.25), value: model.phase)
    }
}

enum AppTab: Hashable { case today, history, progress, journey, settings }

struct MainTabView: View {
    @State private var tab: AppTab = .today

    var body: some View {
        TabView(selection: $tab) {
            TodayView(switchTab: { tab = $0 })
                .tabItem { Label("Today", systemImage: "figure.strengthtraining.traditional") }
                .tag(AppTab.today)
            HistoryView()
                .tabItem { Label("History", systemImage: "clock.arrow.circlepath") }
                .tag(AppTab.history)
            MetricsView()
                .tabItem { Label("Progress", systemImage: "chart.line.uptrend.xyaxis") }
                .tag(AppTab.progress)
            JourneyView()
                .tabItem { Label("Journey", systemImage: "map") }
                .tag(AppTab.journey)
            SettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape") }
                .tag(AppTab.settings)
        }
        .toolbarBackground(Theme.bg.opacity(0.9), for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
    }
}

#Preview { RootView().environment(AppModel()) }
