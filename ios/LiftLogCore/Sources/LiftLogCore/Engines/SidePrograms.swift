import Foundation

// Port of src/data/sidePrograms.ts: programs that run beside the main one (a
// couple of mobility days next to a strength block). Each is its own record on
// the journey document with its own clock, so nothing that happens to a block
// touches it. A side day's id is the moment it was created (epoch ms), which is
// how every engine tells a side workout from the main program's. One runs beside
// the main program at a time; two that devices started offline are both kept.

public enum SidePrograms {
    static let sideDayMin = 1_000_000_000_000

    /// Is this a day of a program running beside the main one?
    public static func isSideDay(_ dayId: Int) -> Bool { dayId >= sideDayMin }

    static func nextDayId(_ now: Double) -> Int {
        let used = (PlanStore.getPlanState().sidePrograms ?? []).flatMap(dayIds).max() ?? 0
        return Swift.max(Int(now), sideDayMin, used + 1)
    }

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

    /// Building or supporting; nil for one built by hand, which has no goal to go by and never rules anything out.
    public static func kind(_ p: SideProgram) -> ProgramKind? { p.equipment == nil ? nil : PlanMath.programKind(p.goal) }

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
    /// days' own ids are ignored; side days get theirs here. Nil when one is
    /// already running: the main program and one more is the limit.
    @discardableResult
    public static func start(name: String, days: [WorkoutDay] = [], goal: Goal = .general, light: Bool = false,
                             templateId: String? = nil, equipment: EquipmentAccess? = nil, now: Double = LiftLogEnv.now()) -> SideProgram? {
        guard running().isEmpty else { return nil }
        let first = nextDayId(now)
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let program = SideProgram(
            id: UUID().uuidString.lowercased(), name: trimmed.isEmpty ? "Second program" : trimmed, goal: goal,
            days: days.enumerated().map { i, d in var d = d; d.id = first + i; return d },
            light: light ? true : nil, status: .active, templateId: templateId,
            equipment: equipment, pastDays: nil, createdAt: now, updatedAt: now)
        write { $0 + [program] }
        return program
    }

    /// Change a program's name or purpose, stop it, start it again, or remove it
    /// from every list (history keeps it). What isn't given stays as it is.
    public static func update(_ id: String, name: String? = nil, light: Bool? = nil, status: SideProgramStatus? = nil,
                              now: Double = LiftLogEnv.now()) {
        write { $0.map { p in
            guard p.id == id else { return p }
            var p = p
            if let name { p.name = name }
            if let light { p.light = light }
            if let status { p.status = status }
            p.updatedAt = now
            return p
        } }
    }

    /// A blank day for the program, not stored until it is saved.
    public static func newDay(_ p: SideProgram, now: Double = LiftLogEnv.now()) -> WorkoutDay {
        WorkoutDay(id: nextDayId(now), label: "Day \(p.days.count + 1)", muscleGroups: "", exercises: [])
    }

    /// `edit` returns false when there is nothing to change: that must not look like a newer copy to sync.
    private static func editDays(_ id: String, now: Double, _ edit: (inout SideProgram) -> Bool) {
        guard var next = all().first(where: { $0.id == id }), edit(&next) else { return }
        next.updatedAt = now
        let edited = next
        write { $0.map { $0.id == id ? edited : $0 } }
    }

    /// Save an edited day, or add a new one at the end.
    public static func saveDay(_ id: String, _ day: WorkoutDay, now: Double = LiftLogEnv.now()) {
        editDays(id, now: now) { p in
            if let i = p.days.firstIndex(where: { $0.id == day.id }) { p.days[i] = day } else { p.days.append(day) }
            return true
        }
    }

    public static func moveDay(_ id: String, _ dayId: Int, by dir: Int, now: Double = LiftLogEnv.now()) {
        editDays(id, now: now) { p in
            guard let from = p.days.firstIndex(where: { $0.id == dayId }), p.days.indices.contains(from + dir) else { return false }
            p.days.swapAt(from, from + dir)
            return true
        }
    }

    /// Take a day out of the program. Its workouts stay, and so does its name.
    public static func removeDay(_ id: String, _ dayId: Int, now: Double = LiftLogEnv.now()) {
        editDays(id, now: now) { p in
            guard let i = p.days.firstIndex(where: { $0.id == dayId }) else { return false }
            let day = p.days.remove(at: i)
            p.pastDays = (p.pastDays ?? []) + [SideProgram.PastDay(id: day.id, label: day.label)]
            return true
        }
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
