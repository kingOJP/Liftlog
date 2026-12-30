import Foundation

// Port of src/data/program.ts (labels, Monday-anchored week math) and
// src/data/settings.ts (program start, rest duration).

public enum ProgramMath {
    public static let seedProgram: [WorkoutDay] = {
        try! JSONDecoder().decode([WorkoutDay].self, from: Data(CatalogData.seedProgramJSON.utf8))
    }()

    public static func dayInPhase(_ day: WorkoutDay, _ phase: PhaseKind?) -> Bool {
        guard let phases = day.phases, !phases.isEmpty else { return true }
        guard let phase else { return true }
        return phases.contains(phase)
    }

    public static func rangeLabel(_ lo: Int, _ hi: Int) -> String { lo == hi ? "\(lo)" : "\(lo)–\(hi)" }

    public static func prescriptionLabel(sets: Int, repLow: Int?, repHigh: Int?) -> String {
        if let lo = repLow, let hi = repHigh { return "\(sets) × \(rangeLabel(lo, hi))" }
        return "\(sets) set\(sets == 1 ? "" : "s")"
    }
    public static func prescriptionLabel(_ ex: Exercise) -> String { prescriptionLabel(sets: ex.sets, repLow: ex.repLow, repHigh: ex.repHigh) }

    public static func prescriptionDetail(_ ex: Exercise) -> String {
        let sets = "\(ex.sets) set\(ex.sets == 1 ? "" : "s")"
        var base = sets
        if let lo = ex.repLow, let hi = ex.repHigh { base = "\(sets) · \(rangeLabel(lo, hi)) reps" }
        if let weeks = ex.weeks { base = "\(base) · \(weeksLabel(weeks))" }
        return ex.progression == .manual ? "\(base) · your own progression" : base
    }

    /// "From week 4: Wide Grip Seated Cable Row" — a slot's planned change; nil when it has none.
    public static func laterLabel(_ ex: Exercise) -> String? {
        ex.later.map { "From week \($0.week): \(Variations.variationName(ex.name, $0.variation))" }
    }

    /// The name a slot is shown under, its pinned variation included (program.ts `slotDisplayName`).
    public static func slotDisplayName(_ ex: Exercise) -> String {
        Variations.variationName(ex.name, SetVariation(technique: ex.technique, grip: ex.grip, limb: ex.limb))
    }

    /// "odd weeks", "even weeks" or "weeks 2, 4" — when a slot isn't trained every week.
    public static func weeksLabel(_ weeks: [Int]) -> String {
        if weeks.count > 2, weeks[0] <= 2, weeks.enumerated().allSatisfy({ $1 == weeks[0] + 2 * $0 }) {
            return weeks[0] == 1 ? "odd weeks" : "even weeks"
        }
        return "week\(weeks.count == 1 ? "" : "s") \(weeks.map(String.init).joined(separator: ", "))"
    }

    public static func startOfWeek(_ ts: Double) -> Double {
        let p = JSDate.parts(ts)
        return JSDate.make(p.year, p.month, p.day - (p.weekday == 0 ? 6 : p.weekday - 1))
    }

    public static func addWeeks(_ weekStart: Double, _ n: Int) -> Double { JSDate.addDays(weekStart, n * 7) }

    public static func weeksBetween(_ a: Double, _ b: Double) -> Int { Int(JS.round((b - a) / (7 * 86_400_000))) }

    public static func toLocalDateValue(_ ts: Double) -> String {
        let p = JSDate.parts(ts)
        return String(format: "%04d-%02d-%02d", p.year, p.month + 1, p.day)
    }

    public static func shortDateLabel(_ ts: Double) -> String {
        let p = JSDate.parts(ts)
        return "\(p.month + 1)/\(p.day)"
    }
    public static func weekStartLabel(_ ts: Double) -> String { shortDateLabel(ts) }

    public static func getWeekNumberForDate(_ ts: Double, programStart: Double? = nil) -> Int {
        let start = startOfWeek(programStart ?? SettingsStore.getProgramStart())
        let days = JS.round((JSDate.startOfDay(ts) - start) / 86_400_000)
        return Swift.max(1, Int((days / 7).rounded(.down)) + 1)
    }

    public static func getWeekNumber() -> Int { getWeekNumberForDate(LiftLogEnv.now()) }

    public static func getWeekDateRange() -> String {
        let monday = startOfWeek(LiftLogEnv.now())
        let sunday = JSDate.addDays(monday, 6)
        let m = JSDate.parts(monday), s = JSDate.parts(sunday)
        // Short months keep it on one line on a phone: "Feb 2–8", "Dec 28 – Jan 3".
        let month = { (ts: Double) in JSDate.shortMonthNames[JSDate.parts(ts).month] }
        if m.month == s.month { return "\(month(monday)) \(m.day)–\(s.day)" }
        return "\(month(monday)) \(m.day) – \(month(sunday)) \(s.day)"
    }
}

public enum SettingsStore {
    public static let restPresets = [60, 120, 180, 300]
    public static let defaultRestSeconds = 120
    static let restKey = StorageKey.restSeconds

    static func load() -> Settings { LiftLogEnv.store.getJSON(Settings.self, StorageKey.settings) ?? Settings() }

    /// yyyy-mm-dd → local-midnight timestamp, rejecting rolled-over dates (2026-13-01).
    public static func parseLocalDate(_ value: String) -> Double? {
        let parts = value.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3, parts[0].count == 4, parts[1].count == 2, parts[2].count == 2,
              parts.allSatisfy({ $0.allSatisfy(\.isASCIIDigit) }),
              let y = Int(parts[0]), let m = Int(parts[1]), let d = Int(parts[2]) else { return nil }
        let ts = JSDate.make(y, m - 1, d)
        let p = JSDate.parts(ts)
        return p.year == y && p.month == m - 1 && p.day == d ? ts : nil
    }

    public static func getProgramStartValue() -> String {
        var s = load()
        if let v = s.programStart, parseLocalDate(v) != nil { return v }
        let today = ProgramMath.toLocalDateValue(LiftLogEnv.now())
        s.programStart = today
        LiftLogEnv.store.setJSON(s, StorageKey.settings)
        return today
    }

    public static func getProgramStart() -> Double { parseLocalDate(getProgramStartValue())! }

    @discardableResult
    public static func saveProgramStart(_ value: String) -> Bool {
        guard parseLocalDate(value) != nil else { return false }
        var s = load(); s.programStart = value
        LiftLogEnv.store.setJSON(s, StorageKey.settings)
        return true
    }

    public static func getRestDuration() -> Int {
        guard let raw = LiftLogEnv.store.getItem(restKey), let n = Double(raw.trimmingCharacters(in: .whitespaces)),
              restPresets.contains(where: { Double($0) == n }) else { return defaultRestSeconds }
        return Int(n)
    }

    public static func saveRestDuration(_ seconds: Int) { LiftLogEnv.store.setItem(restKey, String(seconds)) }
}

extension Character { var isASCIIDigit: Bool { isASCII && isNumber } }
