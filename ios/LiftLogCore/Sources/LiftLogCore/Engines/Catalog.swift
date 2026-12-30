import Foundation

// Port of src/data/exercises.ts (catalog lookups, difficulty, metadata layers)
// and the pure helpers in src/data/taxonomy.ts. Catalog tables are generated
// into Generated/CatalogData.swift from the TS source.

public enum ExerciseDifficulty: String, Codable, Hashable, Sendable, CaseIterable {
    case beginner, intermediate, advanced
    public var rank: Int { switch self { case .beginner: 0; case .intermediate: 1; case .advanced: 2 } }
}

public struct ExerciseDef: Codable, Hashable, Sendable {
    public var id: String
    public var name: String
    public var primaryMuscle: MuscleGroup?
    public var secondaryMuscles: [MuscleGroup?]
    public var workoutType: MovementPattern?
    public var equipment: Equipment?
    public var weightType: WeightType?
    public var unit: MeasureUnit?

    public init(id: String, name: String, primaryMuscle: MuscleGroup?, secondaryMuscles: [MuscleGroup?],
                workoutType: MovementPattern?, equipment: Equipment?, weightType: WeightType?, unit: MeasureUnit? = nil) {
        self.id = id; self.name = name; self.primaryMuscle = primaryMuscle; self.secondaryMuscles = secondaryMuscles
        self.workoutType = workoutType; self.equipment = equipment; self.weightType = weightType; self.unit = unit
    }

    enum CodingKeys: String, CodingKey { case id, name, primaryMuscle, secondaryMuscles, workoutType, equipment, weightType, unit }
    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(id, forKey: .id); try c.encode(name, forKey: .name)
        try c.encode(primaryMuscle, forKey: .primaryMuscle); try c.encode(secondaryMuscles, forKey: .secondaryMuscles)
        try c.encode(workoutType, forKey: .workoutType); try c.encode(equipment, forKey: .equipment)
        try c.encode(weightType, forKey: .weightType); try c.encodeIfPresent(unit, forKey: .unit)
    }
}

public enum Taxonomy {
    public static func regionFor(_ m: MuscleGroup) -> MuscleRegion {
        switch m {
        case .chest: .chest
        case .delts: .shoulders
        case .lats, .upperBack, .lowerBack, .traps: .back
        case .biceps, .triceps, .forearms: .arms
        case .abs, .obliques: .core
        case .quads, .hamstrings, .glutes, .calves, .abductors, .adductors: .legs
        }
    }

    public static func patternCategoryFor(_ p: MovementPattern) -> MovementCategory {
        switch p {
        case .squat, .legPress, .lunge: .squat
        case .hipHinge, .hipThrust: .hinge
        case .horizontalPress, .verticalPress, .dip: .push
        case .row, .pullDown, .pullUp, .pullOver, .facePull: .pull
        case .crunch, .antiRotation, .plank: .core
        case .carry: .carry
        case .jump, .olympicLift: .power
        case .curl, .tricepExtension, .fly, .reverseFly, .lateralRaise, .legExtension, .legCurl, .calfRaise,
             .abduction, .adduction, .shrug, .rotation: .isolation
        }
    }

    public static func unitLabel(_ unit: MeasureUnit, plural: Bool = true) -> String {
        if unit == .seconds { return "sec" }
        return plural ? "reps" : "rep"
    }
}

public enum Catalog {
    public static let exercises: [ExerciseDef] = CatalogData.exercises
    public static let exerciseMap: [String: ExerciseDef] = {
        var m: [String: ExerciseDef] = [:]
        for e in CatalogData.exercises where m[e.id] == nil { m[e.id] = e }
        return m
    }()
    public static let muscleHeads = CatalogData.muscleHeads

    private static let timestampSuffix = try! NSRegularExpression(pattern: "-\\d{10,}$")

    public static func catalogDefFor(_ id: String) -> ExerciseDef? {
        if let d = exerciseMap[id] { return d }
        let range = NSRange(id.startIndex..., in: id)
        let base = timestampSuffix.stringByReplacingMatches(in: id, range: range, withTemplate: "")
        return base != id ? exerciseMap[base] : nil
    }

    /// Mirrors `selectionTier` in exercises.ts: 0 for the established catalog
    /// and custom exercises, 1 for the December 2026 library expansion (from
    /// `decline-barbell-bench-press` on), 2 for the functional strength
    /// additions after it. The planner prefers tier 0 on a tie, and the
    /// replacement picks let tier 2 give way.
    private static let libraryExpansionStart: Int =
        CatalogData.exercises.firstIndex { $0.id == "decline-barbell-bench-press" } ?? CatalogData.exercises.count
    private static let functionalStart: Int =
        CatalogData.exercises.firstIndex { $0.id == "kettlebell-around-the-world" } ?? CatalogData.exercises.count

    public static func selectionTier(_ id: String) -> Int {
        guard let def = catalogDefFor(id),
              let idx = CatalogData.exercises.firstIndex(where: { $0.id == def.id }) else { return 0 }
        return idx >= functionalStart ? 2 : idx >= libraryExpansionStart ? 1 : 0
    }

    /// Mirrors `onlyPlannedOnRequest` in exercises.ts: Olympic lifts and the
    /// sleds, which the planner uses only once they are the athlete's own.
    public static func onlyPlannedOnRequest(_ id: String) -> Bool {
        guard let def = catalogDefFor(id) else { return false }
        return def.workoutType == .olympicLift || def.id == "sled-push" || def.id == "sled-pull"
    }

    public static func difficultyFor(_ id: String) -> ExerciseDifficulty {
        guard let def = catalogDefFor(id) else { return .intermediate }
        return CatalogData.difficulty[def.id] ?? .intermediate
    }

    public static func hasCatalogDifficulty(_ id: String) -> Bool {
        guard let def = catalogDefFor(id) else { return false }
        return CatalogData.difficulty[def.id] != nil
    }

    /// The level as the UI names it; nil for a custom exercise, which has no rating.
    public static func levelLabel(_ id: String) -> String? {
        catalogDefFor(id) == nil ? nil : difficultyFor(id).rawValue.capitalized
    }

    static let functionalPatterns: Set<MovementPattern> = [.antiRotation, .carry, .jump, .olympicLift, .plank, .rotation]
    static let functionalIds: Set<String> = [
        "dumbbell-step-up", "kettlebell-swing", "lateral-lunges", "pistol-squat", "single-leg-calf-raise", "single-leg-rdl",
    ]
    static let functionalPlanGymLifts: Set<String> = ["landmine-squat", "single-arm-landmine-row"]

    /// Balance, power and trunk control more than load — see `isFunctional` in exercises.ts.
    public static func isFunctional(_ id: String) -> Bool {
        guard let def = catalogDefFor(id), !functionalPlanGymLifts.contains(def.id) else { return false }
        return selectionTier(def.id) == 2 || functionalIds.contains(def.id) || (def.workoutType.map { functionalPatterns.contains($0) } ?? false)
    }

    /// The level one exercise is judged at — see `levelForExercise` in exercises.ts. A gym
    /// lift goes by the better of the two levels, a functional movement by `experience` alone.
    public static func levelForExercise(_ id: String, _ experience: ExperienceLevel, _ lifting: ExperienceLevel?) -> ExperienceLevel {
        guard let lifting, !isFunctional(id), Experience.rank[lifting]! > Experience.rank[experience]! else { return experience }
        return lifting
    }

    /// THE level gate — see `withinLevel` in exercises.ts. Beginners get
    /// beginner-rated exercises and no barbells; custom exercises always pass.
    public static func withinLevel(_ id: String, _ experience: ExperienceLevel, _ lifting: ExperienceLevel? = nil) -> Bool {
        guard let def = catalogDefFor(id) else { return true }
        let level = levelForExercise(id, experience, lifting)
        if level == .beginner && def.weightType == .barbell { return false }
        let rank = difficultyFor(id).rank
        switch level {
        case .beginner: return rank <= ExerciseDifficulty.beginner.rank
        case .intermediate: return rank <= ExerciseDifficulty.intermediate.rank
        case .advanced: return true
        }
    }

    public static func unitFor(_ id: String) -> MeasureUnit { catalogDefFor(id)?.unit ?? .reps }
    public static func isTimedExercise(_ id: String) -> Bool { unitFor(id) == .seconds }

    public static func prerequisitesFor(_ id: String) -> [String] {
        guard let def = catalogDefFor(id) else { return [] }
        return CatalogData.prerequisites[def.id] ?? []
    }

    public static func headsFor(_ id: String) -> [String] {
        guard let def = catalogDefFor(id) else { return [] }
        return CatalogData.primaryHeads[def.id] ?? []
    }

    // MARK: metadata layers (user override → admin global → catalog)

    static let metaKey = StorageKey.exerciseMeta
    static let globalMetaKey = "liftlog_global_meta"

    private static let legacyMuscles = ["Front Delts": "Delts", "Side Delts": "Delts", "Rear Delts": "Delts"]
    private static let legacyWorkoutTypes = ["Chest Press": "Horizontal Press", "Push Up": "Horizontal Press",
                                             "Overhead Press": "Vertical Press"]
    private static let verticalPressWords = try! NSRegularExpression(
        pattern: "overhead|shoulder-press|military|arnold|push-press|z-press|landmine-press|viking|behind-the-neck")

    private static func legacyPressPlane(_ id: String) -> String {
        if let wt = catalogDefFor(id)?.workoutType, wt == .verticalPress || wt == .horizontalPress { return wt.rawValue }
        let lower = id.lowercased()
        return verticalPressWords.firstMatch(in: lower, range: NSRange(lower.startIndex..., in: lower)) != nil
            ? "Vertical Press" : "Horizontal Press"
    }

    private static func normalize(_ raw: [String: Any], id: String) -> [String: Any] {
        var o = raw
        let keys = ["primaryMuscle", "secondaryMuscle1", "secondaryMuscle2", "secondaryMuscle3"]
        for k in keys {
            if let m = o[k] as? String, !m.isEmpty { o[k] = legacyMuscles[m] ?? m } else { o[k] = NSNull() }
        }
        var seen = Set<String>()
        if let p = o["primaryMuscle"] as? String { seen.insert(p) }
        for k in keys.dropFirst() {
            guard let m = o[k] as? String else { continue }
            if seen.contains(m) { o[k] = NSNull() } else { seen.insert(m) }
        }
        if let wt = o["workoutType"] as? String, !wt.isEmpty {
            o["workoutType"] = wt == "Press" ? legacyPressPlane(id) : (legacyWorkoutTypes[wt] ?? wt)
        }
        if (o["equipment"] as? String) == "Leg Press Machine" { o["equipment"] = "Machine" }
        return o
    }

    static func readMetaMap(_ key: String) -> [String: ExerciseMetaOverride] {
        guard let raw = LiftLogEnv.store.getItem(key), let data = raw.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
        var out: [String: ExerciseMetaOverride] = [:]
        for (id, v) in obj {
            guard let dict = v as? [String: Any] else { continue }
            let norm = normalize(dict, id: id)
            guard let d = try? JSONSerialization.data(withJSONObject: norm),
                  let o = try? JSONDecoder().decode(ExerciseMetaOverride.self, from: d) else { continue }
            out[id] = o
        }
        return out
    }

    private static func writeMetaOverrides(_ map: [String: ExerciseMetaOverride]) {
        LiftLogEnv.store.setJSON(map, StorageKey.exerciseMeta)
    }

    public static func saveGlobalExerciseMeta(_ meta: [String: ExerciseMetaOverride]) {
        LiftLogEnv.store.setJSON(meta, globalMetaKey)
    }

    public static func getExerciseMeta(_ id: String) -> ExerciseMetaOverride {
        if let o = readMetaMap(metaKey)[id] { return o }
        if let g = readMetaMap(globalMetaKey)[id] { return g }
        let def = catalogDefFor(id)
        func sec(_ i: Int) -> MuscleGroup? { guard let d = def, i < d.secondaryMuscles.count else { return nil }; return d.secondaryMuscles[i] }
        return ExerciseMetaOverride(primaryMuscle: def?.primaryMuscle, secondaryMuscle1: sec(0), secondaryMuscle2: sec(1),
                                    secondaryMuscle3: sec(2), workoutType: def?.workoutType, equipment: def?.equipment,
                                    weightType: def?.weightType)
    }

    public static func saveExerciseMeta(_ id: String, _ meta: ExerciseMetaOverride, now: Double = LiftLogEnv.now()) {
        var all = readMetaMap(metaKey)
        var m = meta; m.updatedAt = now
        all[id] = m
        writeMetaOverrides(all)
    }

    public static func deleteExerciseMeta(_ id: String) {
        var all = readMetaMap(metaKey)
        guard all[id] != nil else { return }
        all[id] = nil
        writeMetaOverrides(all)
    }

    public static func getAllExerciseMeta() -> [String: ExerciseMetaOverride] { readMetaMap(metaKey) }

    /// Newer `updatedAt` wins per exercise; a stamped local copy beats an older incoming one.
    public static func mergeExerciseMeta(_ incoming: [String: ExerciseMetaOverride]) {
        if incoming.isEmpty { return }
        let local = readMetaMap(metaKey)
        var merged = local
        for (id, inc) in incoming {
            if let loc = local[id], (loc.updatedAt ?? 0) > (inc.updatedAt ?? 0) { continue }
            merged[id] = inc
        }
        writeMetaOverrides(merged)
    }

    public static func clearExerciseMeta() { LiftLogEnv.store.removeItem(metaKey) }
}
