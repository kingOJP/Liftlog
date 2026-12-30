import Foundation

/// merges.ts — admin exercise merges. The server records a from→to id mapping
/// and serves it on every pull; each client applies it to ITS OWN data (set
/// logs, program, library, metadata) so all history lands under the surviving
/// id and the remap propagates through the normal merge sync. The map itself
/// is application-owned: replaced wholesale on every pull, never edited locally.
public enum ExerciseMerges {
    /// fromId → toId. May chain (a→b, b→c); resolve transitively.
    public typealias MergeMap = [String: String]

    public static func getExerciseMerges(store: KeyValueStore = LiftLogEnv.store) -> MergeMap {
        store.getJSON(MergeMap.self, StorageKey.exerciseMerges) ?? [:]
    }

    /// Store the server's map; true when it differs from what was stored.
    @discardableResult
    public static func saveExerciseMerges(_ map: MergeMap, store: KeyValueStore = LiftLogEnv.store) -> Bool {
        if store.getItem(StorageKey.exerciseMerges) != nil, getExerciseMerges(store: store) == map { return false }
        store.setJSON(map, StorageKey.exerciseMerges)
        return true
    }

    /// Follow the merge chain to the surviving id (cycle-guarded).
    public static func resolveMergedId(_ id: String, _ map: MergeMap) -> String {
        var seen = Set<String>()
        var cur = id
        while let next = map[cur], !next.isEmpty, next != cur, !seen.contains(cur) {
            seen.insert(cur)
            cur = next
        }
        return cur
    }

    /// Reduce a (possibly chained) map to direct from→final-id entries, dropping self-loops.
    public static func flattenMerges(_ map: MergeMap) -> MergeMap {
        var flat: MergeMap = [:]
        for from in map.keys {
            let to = resolveMergedId(from, map)
            if to != from { flat[from] = to }
        }
        return flat
    }

    /// Remap merged-away ids in a program, collapsing a slot into an existing
    /// sibling when the remap would duplicate it within the same day. Pure.
    public static func mergeProgramIds(_ program: [WorkoutDay], _ flat: MergeMap,
                                       nameFor: (String) -> String) -> (program: [WorkoutDay], changed: Bool) {
        var changed = false
        let next = program.map { day -> WorkoutDay in
            var seen = Set<String>()
            var exercises: [Exercise] = []
            for ex in day.exercises {
                let id = flat[ex.id] ?? ex.id
                if id != ex.id { changed = true }
                if seen.contains(id) { changed = true; continue }
                seen.insert(id)
                if id == ex.id { exercises.append(ex) } else {
                    var e = ex; e.id = id; e.name = nameFor(id)
                    exercises.append(e)
                }
            }
            var d = day; d.exercises = exercises
            return d
        }
        return (next, changed)
    }

    /// Remap a library: merged-from entries disappear; the surviving id is ensured present. Pure.
    public static func mergeLibraryIds(_ library: [LibraryExercise], _ flat: MergeMap,
                                       nameFor: (String) -> String) -> (library: [LibraryExercise], changed: Bool) {
        var changed = false
        var byId: [String: LibraryExercise] = [:]
        for e in library { byId[e.id] = e }   // last copy wins, like `new Map(entries)`
        var out: [LibraryExercise] = []
        var emitted = Set<String>()
        for e in library {
            let id = flat[e.id] ?? e.id
            if emitted.contains(id) { changed = true; continue }
            emitted.insert(id)
            if id == e.id { out.append(e); continue }
            changed = true
            if let survivor = byId[id] { out.append(survivor) } else {
                var s = e; s.id = id; s.name = nameFor(id)
                out.append(s)
            }
        }
        return (out, changed)
    }

    /// Apply the stored merge map to everything on this device: set-log history
    /// (bumping affected sessions so the remap syncs), the stored program, the
    /// library, and metadata overrides for merged-away ids. True if anything changed.
    /// `LiftLogEnv.store` must be `store`.
    @discardableResult
    public static func applyExerciseMerges(store: LiftLogStore) throws -> Bool {
        let flat = flattenMerges(getExerciseMerges(store: store))
        if flat.isEmpty { return false }

        let logs = try store.remapSetLogExerciseIds(flat)
        var changed = logs.remapped > 0

        let program = ProgramStore.getStoredProgram()
        let library = ProgramStore.getExerciseLibrary()

        // The merged-from ids this device actually holds data under.
        var inUse = logs.fromIds
        for day in program + SidePrograms.all().flatMap(\.days) { for ex in day.exercises where flat[ex.id] != nil && !inUse.contains(ex.id) { inUse.append(ex.id) } }
        for e in library where flat[e.id] != nil && !inUse.contains(e.id) { inUse.append(e.id) }

        // Audit H3: a tombstoned survivor comes back to life when data moves onto it.
        let deleted = ProgramStore.getDeletedExerciseIds()
        var revive: [String] = []
        for from in inUse { if let to = flat[from], deleted.contains(to), !revive.contains(to) { revive.append(to) } }
        if !revive.isEmpty { ProgramStore.liftExerciseTombstones(revive); changed = true }

        // Audit M12: a survivor with no override of its own inherits the merged exercise's.
        var overrides = Catalog.getAllExerciseMeta()
        for from in inUse {
            guard let to = flat[from], let o = overrides[from], overrides[to] == nil else { continue }
            Catalog.saveExerciseMeta(to, o)
            overrides[to] = o
            changed = true
        }

        let prog = mergeProgramIds(program, flat, nameFor: ProgramStore.getExerciseName)
        if prog.changed { ProgramStore.saveStoredProgram(prog.program); changed = true }
        if SidePrograms.mapDays({ mergeProgramIds($0, flat, nameFor: ProgramStore.getExerciseName) }) { changed = true }

        let lib = mergeLibraryIds(ProgramStore.getExerciseLibrary(), flat, nameFor: ProgramStore.getExerciseName)
        if lib.changed { ProgramStore.saveExerciseLibrary(lib.library); changed = true }

        for from in flat.keys { Catalog.deleteExerciseMeta(from) }
        return changed
    }
}

extension LiftLogStore {
    /// database.ts `remapSetLogExerciseIds`: moves set logs onto the surviving
    /// ids and bumps every touched session's `updatedAt` (one transaction) so
    /// merge sync carries the remap to the server and the other devices.
    public func remapSetLogExerciseIds(_ map: [String: String], now: Double = LiftLogEnv.now()) throws -> (remapped: Int, fromIds: [String]) {
        let toFix = try allSetLogs().filter { map[$0.exerciseId] != nil }
        if toFix.isEmpty { return (0, []) }
        var fromIds: [String] = [], sessionIds: [Int] = []
        for l in toFix {
            if !fromIds.contains(l.exerciseId) { fromIds.append(l.exerciseId) }
            if !sessionIds.contains(l.sessionId) { sessionIds.append(l.sessionId) }
        }
        try db.transaction {
            for from in fromIds {
                try db.run("UPDATE set_logs SET exerciseId = ? WHERE exerciseId = ?", [.text(map[from]!), .text(from)])
            }
            for id in sessionIds {
                try db.run("UPDATE sessions SET updatedAt = ? WHERE id = ?", [.double(now), .int(Int64(id))])
            }
        }
        return (toFix.count, fromIds)
    }
}
