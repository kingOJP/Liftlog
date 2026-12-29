import Foundation

/// One logged set as the atomic writers take it (database.ts `SetInput`).
public struct SetInput: Hashable, Sendable {
    public var exerciseId: String
    public var setNumber: Int
    public var weight: Double
    public var reps: Double
    public var order: Int?
    public var warmup: Bool?
    public var repLow: Int?
    public var repHigh: Int?
    public var technique: SetTechnique?
    public var grip: Grip?
    public var limb: Limb?
    /// When the set was logged (epoch ms), if known.
    public var at: Double?

    public init(exerciseId: String, setNumber: Int, weight: Double, reps: Double, order: Int? = nil, warmup: Bool? = nil,
                repLow: Int? = nil, repHigh: Int? = nil, technique: SetTechnique? = nil, grip: Grip? = nil, limb: Limb? = nil,
                at: Double? = nil) {
        self.at = at
        self.exerciseId = exerciseId; self.setNumber = setNumber; self.weight = weight; self.reps = reps; self.order = order
        self.warmup = warmup; self.repLow = repLow; self.repHigh = repHigh; self.technique = technique; self.grip = grip
        self.limb = limb
    }

    /// database.ts `setLogRecord`: only the fields that carry information are stored.
    func record(sessionId: Int) -> SetLog {
        SetLog(sessionId: sessionId, exerciseId: exerciseId, setNumber: setNumber, weight: weight, reps: reps, order: order,
               warmup: warmup == true ? true : nil,
               repLow: repLow != nil && repHigh != nil ? repLow : nil, repHigh: repLow != nil && repHigh != nil ? repHigh : nil,
               technique: technique, grip: grip, limb: limb, at: (at ?? 0) > 0 ? at : nil)
    }
}

/// Deleted-session tombstones (sessionTombstones.ts). User-scoped, synced both ways.
public enum SessionTombstones {
    public static func all(store: KeyValueStore = LiftLogEnv.store) -> [String] {
        store.getJSON([String].self, StorageKey.deletedSessions) ?? []
    }

    public static func add(_ guids: [String], store: KeyValueStore = LiftLogEnv.store) {
        guard !guids.isEmpty else { return }
        var list = all(store: store)
        var seen = Set(list)
        for g in guids where seen.insert(g).inserted { list.append(g) }
        store.setJSON(list, StorageKey.deletedSessions)
    }

    public static func clear(store: KeyValueStore = LiftLogEnv.store) { store.removeItem(StorageKey.deletedSessions) }
}

// The write paths and startup maintenance the PWA runs in database.ts, on
// SQLite. Every multi-row write is one transaction: a session row never
// exists without its sets, and an interrupted edit leaves the original intact.
extension LiftLogStore {
    /// A session younger than this is never purged (database.ts PURGE_GRACE_MS).
    public static let purgeGraceMs: Double = 60 * 60_000

    /// database.ts `saveWorkout`: the session row AND every set, atomically.
    /// Returns the new local session id.
    @discardableResult
    public func saveWorkout(dayId: Int, weekNumber: Int, startedAt: Double, completedAt: Double, sets: [SetInput],
                            note: String? = nil, now: Double = LiftLogEnv.now()) throws -> Int {
        let trimmed = note?.trimmingCharacters(in: .whitespacesAndNewlines)
        let session = Session(guid: UUID().uuidString.lowercased(), dayId: dayId, weekNumber: weekNumber, startedAt: startedAt,
                              completedAt: completedAt, updatedAt: now, note: (trimmed?.isEmpty ?? true) ? nil : trimmed)
        return try saveSession(session, sets: sets.map { $0.record(sessionId: 0) })
    }

    /// database.ts `rewriteSessionSets`: old logs out, new logs in, `updatedAt`
    /// bumped (and the session optionally re-dated / its note changed) in ONE
    /// transaction so merge sync carries the edit and nothing can be half-applied.
    /// `note`: `.none` leaves it alone; `.some(nil)` or `.some("")` clears it.
    public func rewriteSessionSets(sessionId: Int, sets: [SetInput], redate: (completedAt: Double, weekNumber: Int)? = nil,
                                   note: String?? = .none, now: Double = LiftLogEnv.now()) throws {
        try db.transaction {
            guard var session = try self.session(id: sessionId) else { throw SQLiteError.step("session \(sessionId) not found") }
            session.updatedAt = now
            if let redate {
                session.completedAt = redate.completedAt
                session.startedAt = Swift.min(session.startedAt, redate.completedAt)
                session.weekNumber = redate.weekNumber
            }
            if case .some(let n) = note {
                let t = n?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                session.note = t.isEmpty ? nil : t
            }
            try db.run("UPDATE sessions SET startedAt = ?, completedAt = ?, weekNumber = ?, updatedAt = ?, note = ? WHERE id = ?",
                       [.double(session.startedAt), .opt(session.completedAt), .int(Int64(session.weekNumber)),
                        .opt(session.updatedAt), .opt(session.note), .int(Int64(sessionId))])
            try db.run("DELETE FROM set_logs WHERE sessionId = ?", [.int(Int64(sessionId))])
            for s in sets { try insertSet(s.record(sessionId: sessionId), sessionId: sessionId) }
        }
    }

    public func session(id: Int) throws -> Session? {
        try db.query("SELECT * FROM sessions WHERE id = ?", [.int(Int64(id))]).first.map { r in
            Session(id: r["id"]?.int, guid: r["guid"]?.text, dayId: r["dayId"]?.int ?? 0, weekNumber: r["weekNumber"]?.int ?? 0,
                    startedAt: r["startedAt"]?.double ?? 0, completedAt: r["completedAt"]?.double,
                    updatedAt: r["updatedAt"]?.double, note: r["note"]?.text)
        }
    }

    /// database.ts `ensureSessionGuids`: pins `legacy-<startedAt>` onto pre-sync-v2
    /// sessions so every device computes the same identity for the same workout.
    /// Returns how many were pinned.
    @discardableResult
    public func ensureSessionGuids() throws -> Int {
        let missing = try allSessions().filter { $0.guid == nil }
        guard !missing.isEmpty else { return 0 }
        try db.transaction {
            for s in missing {
                guard let id = s.id else { continue }
                try db.run("UPDATE sessions SET guid = ? WHERE id = ? AND guid IS NULL",
                           [.text("legacy-\(JS.string(s.startedAt))"), .int(Int64(id))])
            }
        }
        return missing.count
    }

    /// database.ts `purgeEmptySessions`: a session with no set logs is a ghost.
    /// Only ones older than the grace window go, each leaving a tombstone so
    /// the deletion syncs instead of resurrecting. Returns the purged guids.
    @discardableResult
    public func purgeEmptySessions(now: Double = LiftLogEnv.now(), tombstones: KeyValueStore? = nil) throws -> [String] {
        let withSets = Set(try db.query("SELECT DISTINCT sessionId FROM set_logs").compactMap { $0["sessionId"]?.int })
        let empty = try allSessions().filter { s in
            guard let id = s.id, !withSets.contains(id) else { return false }
            return now - Swift.max(s.startedAt, s.completedAt ?? 0, s.updatedAt ?? 0) > Self.purgeGraceMs
        }
        guard !empty.isEmpty else { return [] }
        let guids = empty.map(SyncMerge.sessionGuid)
        SessionTombstones.add(guids, store: tombstones ?? self)
        try db.transaction {
            for s in empty { try db.run("DELETE FROM sessions WHERE id = ?", [.int(Int64(s.id!))]) }
        }
        return guids
    }

    /// database.ts `migrateExerciseIds`: legacy `-d1/-d2/-d4` set-log ids → canonical.
    /// Returns how many rows were remapped.
    @discardableResult
    public func migrateExerciseIds(now: Double = LiftLogEnv.now()) throws -> Int {
        var fixed = 0
        try db.transaction {
            for (legacy, canonical) in ProgramStore.legacyIdMap {
                let n = try db.query("SELECT COUNT(*) AS n FROM set_logs WHERE exerciseId = ?", [.text(legacy)]).first?["n"]?.int ?? 0
                if n == 0 { continue }
                try db.run("UPDATE set_logs SET exerciseId = ? WHERE exerciseId = ?", [.text(canonical), .text(legacy)])
                fixed += n
            }
        }
        // Retired exercises fold into their survivor as a variation; each folded
        // session is replaced in one transaction and bumped so the fold syncs.
        let all = try allSetLogs()
        let folded = Self.foldVariationMerges(all)
        for sessionId in Set(folded.map(\.sessionId)).sorted() {
            let byId = Dictionary(folded.filter { $0.sessionId == sessionId }.compactMap { s in s.id.map { ($0, s) } }, uniquingKeysWith: { a, _ in a })
            let next = all.filter { $0.sessionId == sessionId }.map { s in s.id.flatMap { byId[$0] } ?? s }
            try replaceSets(sessionId: sessionId, sets: next, updatedAt: now)
        }
        return fixed + folded.count
    }

    /// database.ts `foldVariationMerges`: set logs of a retired exercise rewritten
    /// as its survivor, carrying only the variation dimensions the set doesn't
    /// already record, numbered after the survivor's own sets in that session.
    public static func foldVariationMerges(_ logs: [SetLog]) -> [SetLog] {
        var out: [SetLog] = []
        var sessionOrder: [Int] = []
        var bySession: [Int: [SetLog]] = [:]
        for l in logs where ProgramStore.variationMerges[l.exerciseId] != nil {
            if bySession[l.sessionId] == nil { sessionOrder.append(l.sessionId) }
            bySession[l.sessionId, default: []].append(l)
        }
        for sessionId in sessionOrder {
            let merged = bySession[sessionId] ?? []
            var fromIds: [String] = []
            for l in merged where !fromIds.contains(l.exerciseId) { fromIds.append(l.exerciseId) }
            for from in fromIds {
                guard let merge = ProgramStore.variationMerges[from] else { continue }
                let offset = logs.filter { $0.sessionId == sessionId && $0.exerciseId == merge.to }.map(\.setNumber).max() ?? 0
                let mine = merged.filter { $0.exerciseId == from }.enumerated()
                    .sorted { $0.element.setNumber != $1.element.setNumber ? $0.element.setNumber < $1.element.setNumber : $0.offset < $1.offset }
                    .map(\.element)
                for var l in mine {
                    l.exerciseId = merge.to
                    l.setNumber += max(0, offset)
                    if l.technique == nil, let t = merge.variation.technique { l.technique = t }
                    if l.grip == nil, let g = merge.variation.grip { l.grip = g }
                    if l.limb == nil, let lb = merge.variation.limb { l.limb = lb }
                    out.append(l)
                }
            }
        }
        return out
    }

    /// database.ts `clearIDB`: every workout row. Used only by the account-switch wipe.
    public func clearSessionsAndSets() throws {
        try db.transaction {
            try db.run("DELETE FROM set_logs")
            try db.run("DELETE FROM sessions")
        }
    }

    /// The analytics snapshot every screen reads (analytics.ts `loadTrainingSnapshot`).
    public func loadSnapshot() throws -> TrainingSnapshot {
        Analytics.buildSnapshot(try allSessions(), try allSetLogs(), lightDays: SidePrograms.lightDayIds())
    }
}
