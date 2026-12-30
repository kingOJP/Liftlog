import Foundation
import LiftLogCore

/// Date and number copy shared by the screens.
enum Fmt {
    static func date(_ ts: Double) -> Date { Date(timeIntervalSince1970: ts / 1000) }

    /// "Today", "Yesterday", "Mon, Feb 3"
    static func relativeDay(_ ts: Double) -> String {
        let d = date(ts), cal = Calendar.current
        if cal.isDateInToday(d) { return "Today" }
        if cal.isDateInYesterday(d) { return "Yesterday" }
        return d.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
    }

    /// "Feb 3"
    static func shortDate(_ ts: Double) -> String { date(ts).formatted(.dateTime.month(.abbreviated).day()) }
    /// This calendar week, Monday to Sunday, short enough for one line:
    /// "Dec 28 – Jan 3", or "Feb 2–8" inside one month.
    static func weekRange(now: Double = LiftLogEnv.now()) -> String {
        let monday = ProgramMath.startOfWeek(now)
        let sunday = JSDate.addDays(monday, 6)
        let sameMonth = Calendar.current.isDate(date(monday), equalTo: date(sunday), toGranularity: .month)
        let end = sameMonth ? date(sunday).formatted(.dateTime.day()) : shortDate(sunday)
        return sameMonth ? "\(shortDate(monday))–\(end)" : "\(shortDate(monday)) – \(end)"
    }
    /// "Feb 3, 2026"
    static func longDate(_ ts: Double) -> String { date(ts).formatted(.dateTime.month(.abbreviated).day().year()) }

    /// A yyyy-mm-dd plan date → "Feb 3"
    static func planDate(_ value: String, year: Bool = false) -> String {
        guard let ts = PlanMath.parsePlanDate(value) else { return value }
        return year ? longDate(ts) : shortDate(ts)
    }

    /// Dashboard.tsx `lastTrainedLabel`
    static func lastTrained(_ ts: Double?, now: Double = LiftLogEnv.now()) -> String {
        guard let ts else { return "not trained yet" }
        let days = Int(((now - ts) / 86_400_000).rounded(.down))
        if days <= 0 { return "trained today" }
        if days == 1 { return "trained yesterday" }
        return "trained \(days) days ago"
    }

    /// ExerciseCard.tsx `lastSessionLabel`
    static func ago(_ ts: Double, now: Double = LiftLogEnv.now()) -> String {
        let days = Int(((now - ts) / 86_400_000).rounded(.down))
        if days <= 0 { return "today" }
        if days == 1 { return "yesterday" }
        if days < 14 { return "\(days)d ago" }
        return shortDate(ts)
    }

    static func count(_ n: Double) -> String { JS.string(n) }

    static func plural(_ n: Int, _ word: String) -> String { "\(n) \(word)\(n == 1 ? "" : "s")" }

    /// Whole numbers with separators; seven figures abbreviate (MetricsView.tsx `formatVolume`).
    static func volume(_ v: Double) -> String {
        if v >= 1_000_000 { return String(format: "%.2fM", v / 1_000_000) }
        return Int(v.rounded()).formatted(.number.grouping(.automatic))
    }

    static func delta(_ pct: Double?) -> String {
        guard let pct else { return "—" }
        return "\(pct > 0 ? "+" : "")\(Int(pct.rounded()))%"
    }

    static func minutes(_ s: Int) -> String { String(format: "%d:%02d", s / 60, s % 60) }

    /// Day label for a session whose day the program may no longer have (HistoryView.tsx).
    static func dayTitle(_ session: Session, program: [WorkoutDay]) -> String {
        if let day = program.first(where: { $0.id == session.dayId }) {
            return [day.label, day.muscleGroups].filter { !$0.isEmpty }.joined(separator: " — ")
        }
        if session.dayId == QuickWorkout.dayId { return "Quick workout" }
        if session.dayId == -1 { return "Shared workout" }
        return SidePrograms.isSideDay(session.dayId) ? "Workout" : "Day \(session.dayId)"
    }
}

// `QuickWorkout` (quickWorkout.ts) and the exercise search (search.ts) live in
// LiftLogCore, where the parity fixtures hold them to the web app's behaviour.

/// search.ts: every typed word must appear in the name, any order.
enum Search {
    static func matches(_ name: String, _ query: String) -> Bool { ExerciseSearch.matches(name, query) }
}
