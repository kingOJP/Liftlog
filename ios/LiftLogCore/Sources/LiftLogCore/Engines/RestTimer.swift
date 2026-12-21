import Foundation

/// The rest timer as a value: a wall-clock deadline, not a ticking counter.
///
/// Native-first, with no web counterpart to keep in parity (the PWA's timer is
/// a React component). A deadline is what every iOS surface needs — the
/// in-app bar, a local notification scheduled for `endsAt`, a Live Activity
/// countdown — and it is the only form that stays right while the app is
/// suspended, because nothing has to keep running. It is persisted on every
/// change, so killing the app mid-rest does not lose the countdown.
public struct RestTimer: Codable, Hashable, Sendable {
    /// Epoch ms the rest began (the moment the set was logged).
    public var startedAt: Double
    /// Epoch ms the rest ends.
    public var endsAt: Double
    /// The duration this rest was started with, in seconds (the progress bar's full width).
    public var duration: Int

    public init(startedAt: Double, endsAt: Double, duration: Int) {
        self.startedAt = startedAt; self.endsAt = endsAt; self.duration = duration
    }

    public static func start(seconds: Int, now: Double = LiftLogEnv.now()) -> RestTimer {
        let d = max(0, seconds)
        return RestTimer(startedAt: now, endsAt: now + Double(d) * 1000, duration: d)
    }

    /// Whole seconds left, never negative.
    public func remaining(now: Double = LiftLogEnv.now()) -> Int {
        max(0, Int(((endsAt - now) / 1000).rounded()))
    }

    public func isOver(now: Double = LiftLogEnv.now()) -> Bool { remaining(now: now) == 0 }

    /// 1 → 0 across the rest, for a progress bar.
    public func fraction(now: Double = LiftLogEnv.now()) -> Double {
        duration > 0 ? min(1, max(0, (endsAt - now) / (Double(duration) * 1000))) : 0
    }

    /// How long the lifter has actually rested so far, in seconds (keeps counting past the deadline).
    public func elapsed(now: Double = LiftLogEnv.now()) -> Int { max(0, Int(((now - startedAt) / 1000).rounded())) }

    /// ±15 s: moves the deadline, never into the past. Extending a finished rest restarts the countdown from now.
    public mutating func adjust(by seconds: Int, now: Double = LiftLogEnv.now()) {
        endsAt = max(now, max(endsAt, now) + Double(seconds) * 1000)
    }

    /// A different preset mid-rest: the full new duration, counted from now.
    public mutating func restart(seconds: Int, now: Double = LiftLogEnv.now()) {
        let d = max(0, seconds)
        endsAt = now + Double(d) * 1000
        duration = d
    }
}

/// Device-local persistence for the running rest (never synced).
public enum RestTimerStore {
    public static let key = "liftlog_ios_rest_timer"
    /// A rest that ended longer ago than this belongs to a workout that moved on.
    public static let staleAfterMs: Double = 10 * 60_000

    public static func save(_ timer: RestTimer, store: KeyValueStore = LiftLogEnv.store) { store.setJSON(timer, key) }

    public static func clear(store: KeyValueStore = LiftLogEnv.store) { store.removeItem(key) }

    /// The running (or just-finished) rest, if any. A stale one is cleared.
    public static func current(now: Double = LiftLogEnv.now(), store: KeyValueStore = LiftLogEnv.store) -> RestTimer? {
        guard let t = store.getJSON(RestTimer.self, key) else { return nil }
        if now - t.endsAt > staleAfterMs { store.removeItem(key); return nil }
        return t
    }
}
