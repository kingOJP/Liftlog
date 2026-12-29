import Foundation

// Port of src/data/sidePrograms.ts: programs that run beside the main one (a
// couple of mobility days next to a strength block). Each is its own record on
// the journey document with its own clock, so nothing that happens to a block
// touches it. A side day's id is the moment it was created (epoch ms), which is
// how every engine tells a side workout from the main program's.
//
// Editing a side program's days is not here: the phone has no day editor yet.

public enum SidePrograms {
    static let sideDayMin = 1_000_000_000_000

    /// Is this a day of a program running beside the main one?
    public static func isSideDay(_ dayId: Int) -> Bool { dayId >= sideDayMin }

    /// Every day the program has now or ever had.
    public static func dayIds(_ p: SideProgram) -> Set<Int> { Set(p.days.map(\.id) + (p.pastDays ?? []).map(\.id)) }

    // MARK: Reading

    /// Every record, oldest first, stopped and removed ones included, without
    /// the exercises the user has deleted.
    public static func all() -> [SideProgram] {
        let programs = PlanStore.getPlanState().sidePrograms ?? []
        if programs.isEmpty { return [] }
        let deleted = ProgramStore.getDeletedExerciseIds()
        return programs.map { p in
            var p = p
            p.days = ProgramStore.canonicalizeProgram(p.days).0.map { d in
                var d = d
                d.exercises = d.exercises.filter { !deleted.contains($0.id) }
                return d
            }
            return p
        }
    }

    /// The ones being trained now.
    public static func running() -> [SideProgram] { all().filter { $0.status == .active } }

    /// The side program a workout day belongs (or belonged) to; nil for every other day.
    public static func of(_ dayId: Int) -> SideProgram? {
        isSideDay(dayId) ? all().first { dayIds($0).contains(dayId) } : nil
    }

    /// Days whose sets stay out of weekly muscle volume (`SideProgram.light`).
    public static func lightDayIds() -> Set<Int> {
        (PlanStore.getPlanState().sidePrograms ?? []).filter { $0.light == true }.reduce(into: []) { $0.formUnion(dayIds($1)) }
    }

    /// "Mobility · Day 1": two programs can both have a Day 1.
    public static func dayLabel(_ programName: String, _ label: String) -> String { "\(programName) · \(label)" }

    static func named(_ p: SideProgram) -> [WorkoutDay] {
        p.days.map { d in var d = d; d.label = dayLabel(p.name, d.label); return d }
    }

    /// Every side day there has been, named for display. A removed day has a name and nothing else.
    public static func namedDays() -> [WorkoutDay] {
        all().flatMap { p in
            named(p) + (p.pastDays ?? []).map { WorkoutDay(id: $0.id, label: dayLabel(p.name, $0.label), muscleGroups: "", exercises: []) }
        }
    }

    // MARK: Writing (stamps only the program touched, never the document's clock)

    static func write(_ change: ([SideProgram]) -> [SideProgram]) {
        var state = PlanStore.getPlanState()
        state.sidePrograms = change(state.sidePrograms ?? [])
        PlanStore.savePlanState(state)
    }

    /// Start a program beside the main one: THE way in for a designed plan. The
    /// days' own ids are ignored; side days get theirs here.
    @discardableResult
    public static func start(name: String, days: [WorkoutDay] = [], goal: Goal = .general, light: Bool = false,
                             templateId: String? = nil, now: Double = LiftLogEnv.now()) -> SideProgram {
        let used = (PlanStore.getPlanState().sidePrograms ?? []).flatMap(dayIds).max() ?? 0
        let first = Swift.max(Int(now), sideDayMin, used + 1)
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let program = SideProgram(
            id: UUID().uuidString.lowercased(), name: trimmed.isEmpty ? "Second program" : trimmed, goal: goal,
            days: days.enumerated().map { i, d in var d = d; d.id = first + i; return d },
            light: light ? true : nil, status: .active, templateId: templateId, pastDays: nil, createdAt: now, updatedAt: now)
        write { $0 + [program] }
        return program
    }

    /// Stop a program, start it again, or remove it from every list (history keeps it).
    public static func setStatus(_ id: String, _ status: SideProgramStatus, now: Double = LiftLogEnv.now()) {
        write { $0.map { p in
            guard p.id == id else { return p }
            var p = p; p.status = status; p.updatedAt = now
            return p
        } }
    }

    /// Rewrite the exercises of every side program (an admin merge). Stamps only what changed.
    @discardableResult
    static func mapDays(now: Double = LiftLogEnv.now(), _ change: ([WorkoutDay]) -> (program: [WorkoutDay], changed: Bool)) -> Bool {
        var any = false
        let next = (PlanStore.getPlanState().sidePrograms ?? []).map { p -> SideProgram in
            let r = change(p.days)
            if !r.changed { return p }
            any = true
            var p = p; p.days = r.program; p.updatedAt = now
            return p
        }
        if any { write { _ in next } }
        return any
    }
}
