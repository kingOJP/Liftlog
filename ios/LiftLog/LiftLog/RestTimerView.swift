import SwiftUI
import LiftLogCore

/// The rest timer (RestTimer.tsx): wall-clock deadline, ±15 s, presets, a
/// haptic when it ends. Appears when a working set is logged.
struct RestTimerView: View {
    let runId: Int
    let onDismiss: () -> Void

    @State private var duration = SettingsStore.getRestDuration()
    @State private var endAt = Date()
    @State private var fired = false
    @State private var seenRun = 0

    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.25)) { ctx in
            let left = max(0, Int((endAt.timeIntervalSince(ctx.date)).rounded()))
            let pct = duration > 0 ? min(1, max(0, Double(left) / Double(duration))) : 0
            let done = left == 0
            VStack(spacing: 0) {
                GeometryReader { g in
                    Capsule().fill(done ? Theme.green : Theme.accent).frame(width: g.size.width * pct, height: 3)
                        .animation(.linear(duration: 0.25), value: pct)
                }
                .frame(height: 3)
                HStack(spacing: 12) {
                    Text(done ? "Rest over" : "Rest").font(.caption.weight(.semibold)).foregroundStyle(done ? Theme.greenBright : Theme.muted)
                    Text(Fmt.minutes(left)).font(.title2.weight(.bold)).monospacedDigit().foregroundStyle(Theme.text)
                    Spacer()
                    Button("−15") { adjust(-15) }
                    Button("+15") { adjust(15) }
                    Menu {
                        ForEach(SettingsStore.restPresets, id: \.self) { p in
                            Button(p < 60 ? "\(p)s" : "\(p / 60) min") {
                                duration = p; SettingsStore.saveRestDuration(p)
                                endAt = Date().addingTimeInterval(TimeInterval(p)); fired = false
                            }
                        }
                    } label: { Image(systemName: "timer") }
                    Button(action: onDismiss) { Image(systemName: "xmark") }.accessibilityLabel("Dismiss rest timer")
                }
                .font(.footnote.weight(.semibold)).foregroundStyle(Theme.text)
                .padding(.horizontal, 14).padding(.vertical, 10)
            }
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(.ultraThinMaterial))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Theme.hairline))
            .onChange(of: done) { _, d in if d && !fired { fired = true; Haptics.success() } }
        }
        .onAppear { restart() }
        .onChange(of: runId) { _, _ in restart() }
    }

    private func restart() {
        guard runId != seenRun else { return }
        seenRun = runId
        duration = SettingsStore.getRestDuration()
        endAt = Date().addingTimeInterval(TimeInterval(duration))
        fired = false
    }

    private func adjust(_ delta: Int) {
        endAt = max(Date(), endAt.addingTimeInterval(TimeInterval(delta)))
        if endAt > Date() { fired = false }
    }
}
