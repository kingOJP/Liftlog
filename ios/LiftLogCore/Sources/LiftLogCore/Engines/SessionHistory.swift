import Foundation

// Port of src/data/sessionHistory.ts — how the prescription engine reads an
// exercise's past: like-for-like by rep style, grip and limb, with a one-sided
// first session started from two-sided sets cut to a safe load.

public struct ExerciseHistory: Hashable, Sendable {
    public var history: [ExerciseSession]
    public var borrowed: Bool
    /// The borrowed sets were two-sided and their loads were cut for a one-sided start.
    public var shaded: Bool = false
}

public enum SessionHistory {
    /// Every way these programs prescribe an exercise, on any day or in any week.
    static func plannedStyles(_ id: String, _ programs: [[WorkoutDay]]) -> Set<String> {
        let slots = programs.flatMap { $0 }.flatMap(\.exercises).filter { $0.id == id }
        return Set(slots.flatMap { [$0.variation, $0.later?.variation].compactMap { $0 } }
            .filter { Variations.hasVariation($0) }.map { Variations.variationKey(Variations.styleOf($0)) })
    }

    /// The way the lifter is expected to do this exercise today. `programs` are the ones
    /// they have been following: a plan that rows wide on Thursday, or from week 4, has
    /// not taught them a habit, so a plain slot never picks up another slot's way.
    public static func expectedVariation(_ ex: Exercise, _ snap: TrainingSnapshot?, _ programs: [[WorkoutDay]] = []) -> SetVariation {
        if ex.technique != nil || ex.grip != nil || ex.limb != nil {
            return Variations.styleOf(SetVariation(technique: ex.technique, grip: ex.grip, limb: ex.limb))
        }
        guard let snap else { return SetVariation() }
        let planned = plannedStyles(ex.id, programs)
        for session in snap.sessions {
            let sets = (snap.setsBySession[session.id ?? -1] ?? [])
                .filter { $0.exerciseId == ex.id && !Variations.isExtension($0.technique) }
            if sets.isEmpty { continue }
            let way = dominantVariation(sets)
            if planned.contains(Variations.variationKey(way)) { continue }
            return way
        }
        return SetVariation()
    }

    static func dominantVariation(_ sets: [SetLog]) -> SetVariation {
        var keys: [String] = [], counts: [String: (n: Int, v: SetVariation)] = [:]
        for s in sets {
            let v = Variations.styleOf(s), k = Variations.variationKey(v)
            if counts[k] != nil { counts[k]!.n += 1 } else { keys.append(k); counts[k] = (1, v) }
        }
        var best: (n: Int, v: SetVariation)?
        for k in keys { let e = counts[k]!; if best == nil || e.n > best!.n { best = e } }
        return best?.v ?? SetVariation()
    }

    /// The log as one program sees it: each program's sets are prescribed from its own
    /// sessions (`side` nil = the main program and one-off workouts). A lift this
    /// program has never trained is read from the whole log.
    public static func programSnapshot(_ snap: TrainingSnapshot, _ exerciseId: String, _ side: SideProgram?) -> TrainingSnapshot {
        let days = side.map(SidePrograms.dayIds)
        let own = snap.sessions.filter { s in days.map { $0.contains(s.dayId) } ?? !SidePrograms.isSideDay(s.dayId) }
        if own.count == snap.sessions.count { return snap }
        let trained = own.contains { s in (snap.setsBySession[s.id ?? -1] ?? []).contains { $0.exerciseId == exerciseId } }
        if !trained { return snap }
        var out = snap
        out.sessions = own
        return out
    }

    public static func exerciseHistory(_ snap: TrainingSnapshot, _ exerciseId: String, _ depth: Int,
                                       _ positions: [Int: [String: Int]], _ variation: SetVariation,
                                       weightType: WeightType? = nil, skip: ((Session) -> Bool)? = nil) -> ExerciseHistory {
        // Sessions that trained this lift at another dose (Loading.otherDose)
        let skip = skip ?? lightSessions(snap, exerciseId)
        let matched = collect(snap, exerciseId, depth, positions, skip) {
            Variations.sameVariation(SetVariation(technique: $0.technique, grip: $0.grip, limb: $0.limb), variation)
        }
        if !matched.isEmpty || !Variations.hasVariation(variation) { return ExerciseHistory(history: matched, borrowed: false) }
        if let limb = variation.limb {
            let sameSide = collect(snap, exerciseId, depth, positions, skip) { $0.limb == limb }
            if !sameSide.isEmpty { return ExerciseHistory(history: sameSide, borrowed: true) }
            let twoSided = collect(snap, exerciseId, depth, positions, skip, { $0.limb == nil }) { Variations.oneSidedLoad($0, weightType) }
            return ExerciseHistory(history: twoSided, borrowed: !twoSided.isEmpty, shaded: !twoSided.isEmpty)
        }
        let plain = collect(snap, exerciseId, depth, positions, skip) { _ in true }
        return ExerciseHistory(history: plain, borrowed: !plain.isEmpty)
    }

    /// The light days of a published plan that trains the lift twice: not what
    /// the next heavy session should be read from.
    static func lightSessions(_ snap: TrainingSnapshot, _ exerciseId: String) -> (Session) -> Bool {
        let rows: [Analytics.DoseSession] = snap.sessions.compactMap { s in
            let sets = (snap.setsBySession[s.id ?? -1] ?? []).filter { $0.exerciseId == exerciseId && !Variations.isExtension($0.technique) }
            if sets.isEmpty { return nil }
            return .init(ts: Analytics.sessionTimestamp(s), dayId: s.dayId,
                         e1rm: JS.max(sets.map { $0.reps <= Recommendations.e1rmValidReps ? Analytics.epley1RM($0.weight, $0.reps) : 0 }),
                         exact: Analytics.hasExactTarget(sets))
        }
        let light = Analytics.lighterDays(rows)
        return { light.contains($0.dayId) }
    }

    static func collect(_ snap: TrainingSnapshot, _ exerciseId: String, _ depth: Int,
                        _ positions: [Int: [String: Int]], _ skip: (Session) -> Bool, _ keep: (SetLog) -> Bool,
                        load: (Double) -> Double = { $0 }) -> [ExerciseSession] {
        var history: [ExerciseSession] = []
        for session in snap.sessions where !skip(session) {
            let sets = (snap.setsBySession[session.id ?? -1] ?? [])
                .filter { $0.exerciseId == exerciseId && !Variations.isExtension($0.technique) && keep($0) }
                .jsSorted { Double($0.setNumber - $1.setNumber) }
                .map { s -> LoggedSet in
                    s.repLow != nil && s.repHigh != nil
                        ? LoggedSet(weight: load(s.weight), reps: s.reps, repLow: s.repLow, repHigh: s.repHigh)
                        : LoggedSet(weight: load(s.weight), reps: s.reps)
                }
            if !sets.isEmpty {
                history.append(ExerciseSession(completedAt: Analytics.sessionTimestamp(session), sets: sets,
                                               position: session.id.flatMap { positions[$0]?[exerciseId] }))
            }
            if history.count >= depth { break }
        }
        return history
    }
}
