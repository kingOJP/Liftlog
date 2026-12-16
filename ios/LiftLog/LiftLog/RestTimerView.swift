import SwiftUI
import LiftLogCore

/// The rest timer (RestTimer.tsx): ±15 s, presets, a haptic when it ends.
/// Appears when a working set is logged. The countdown itself is LiftLogCore's
/// `RestTimer` — a persisted wall-clock deadline — so it stays right across
/// suspension and is what a local notification or Live Activity would read.
struct RestTimerView: View {
    let runId: Int
    let onDismiss: () -> Void

    @State private var timer = RestTimer.start(seconds: SettingsStore.getRestDuration(), now: Date().timeIntervalSince1970 * 1000)
    @State private var fired = false
    @State private var seenRun = 0

    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.25)) { ctx in
            let now = ctx.date.timeIntervalSince1970 * 1000
            let left = timer.remaining(now: now)
            let pct = timer.fraction(now: now)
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
                                SettingsStore.saveRestDuration(p)
                                timer.restart(seconds: p, now: nowMs); RestTimerStore.save(timer); fired = false
                            }
                        }
                    } label: { Image(systemName: "timer") }
                    Button { RestTimerStore.clear(); onDismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel("Dismiss rest timer")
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
        timer = .start(seconds: SettingsStore.getRestDuration(), now: nowMs)
        RestTimerStore.save(timer)
        fired = false
    }

    private var nowMs: Double { Date().timeIntervalSince1970 * 1000 }

    private func adjust(_ delta: Int) {
        timer.adjust(by: delta, now: nowMs)
        RestTimerStore.save(timer)
        if !timer.isOver(now: nowMs) { fired = false }
    }
}
