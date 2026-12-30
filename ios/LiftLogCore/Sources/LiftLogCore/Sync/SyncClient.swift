import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// One metadata row on the wire. The server stores an override as two rows
/// (muscles + details) and serves the global layer as one combined row; all
/// three decode through `ExerciseMetaOverride` so legacy taxonomy names map
/// the same way a stored override's do.
struct MetaWireRow: Decodable {
    var exerciseId: String
    var meta: ExerciseMetaOverride

    enum CodingKeys: String, CodingKey { case exerciseId }

    init(from decoder: Decoder) throws {
        exerciseId = try decoder.container(keyedBy: CodingKeys.self).decode(String.self, forKey: .exerciseId)
        meta = try ExerciseMetaOverride(from: decoder)
    }
}

struct MergeWireRow: Decodable { var fromId: String?; var toId: String? }

/// What the worker's GET /api/sync returns (sync.ts `pullSyncUnlocked`).
struct PullBody: Decodable {
    var sessions: [Session]
    var setLogs: [SetLog]
    var deletedSessionGuids: [String]?
    var program: [WorkoutDay]?
    var programUpdatedAt: Double?
    var exercises: [LibraryExercise]?
    var deletedExerciseIds: [String]?
    var plan: PlanState?
    var role: String?
    var exerciseMuscles: [MetaWireRow]?
    var exerciseDetails: [MetaWireRow]?
    var globalExerciseMetadata: [MetaWireRow]?
    var exerciseMerges: [MergeWireRow]?

    enum CodingKeys: String, CodingKey {
        case sessions, setLogs, deletedSessionGuids, program, programUpdatedAt, exercises, deletedExerciseIds, plan, role
        case exerciseMuscles, exerciseDetails, globalExerciseMetadata, exerciseMerges
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        sessions = try c.decodeIfPresent([Session].self, forKey: .sessions) ?? []
        setLogs = try c.decodeIfPresent([SetLog].self, forKey: .setLogs) ?? []
        deletedSessionGuids = try c.decodeIfPresent([String].self, forKey: .deletedSessionGuids)
        program = try c.decodeIfPresent([WorkoutDay].self, forKey: .program)
        programUpdatedAt = try c.decodeIfPresent(Double.self, forKey: .programUpdatedAt)
        exercises = try c.decodeIfPresent([LibraryExercise].self, forKey: .exercises)
        deletedExerciseIds = try c.decodeIfPresent([String].self, forKey: .deletedExerciseIds)
        // A plan document this build can't read is left alone (planMerge `isPlanDoc`), never half-applied.
        plan = try? c.decodeIfPresent(PlanState.self, forKey: .plan)
        role = try? c.decodeIfPresent(String.self, forKey: .role)
        // Application-owned layers and metadata: a malformed block is skipped, never fatal to the pull.
        exerciseMuscles = try? c.decodeIfPresent([MetaWireRow].self, forKey: .exerciseMuscles)
        exerciseDetails = try? c.decodeIfPresent([MetaWireRow].self, forKey: .exerciseDetails)
        globalExerciseMetadata = try? c.decodeIfPresent([MetaWireRow].self, forKey: .globalExerciseMetadata)
        exerciseMerges = try? c.decodeIfPresent([MergeWireRow].self, forKey: .exerciseMerges)
    }

    /// sync.ts `recombineMeta`: the two server rows back into one override per exercise.
    func recombinedMeta() -> [String: ExerciseMetaOverride] {
        var map: [String: ExerciseMetaOverride] = [:]
        for m in exerciseMuscles ?? [] {
            var o = map[m.exerciseId] ?? ExerciseMetaOverride()
            o.primaryMuscle = m.meta.primaryMuscle; o.secondaryMuscle1 = m.meta.secondaryMuscle1
            o.secondaryMuscle2 = m.meta.secondaryMuscle2; o.secondaryMuscle3 = m.meta.secondaryMuscle3
            map[m.exerciseId] = o
        }
        for d in exerciseDetails ?? [] {
            var o = map[d.exerciseId] ?? ExerciseMetaOverride()
            o.workoutType = d.meta.workoutType; o.legacyPress = d.meta.legacyPress
            o.equipment = d.meta.equipment; o.weightType = d.meta.weightType
            if let t = d.meta.updatedAt, t > 0 { o.updatedAt = t }
            map[d.exerciseId] = o
        }
        return map
    }
}

/// What POST /api/sync accepts (sync.ts `pushSyncUnlocked`).
struct PushBody: Encodable {
    struct WireSession: Encodable {
        var id: Int, guid: String, dayId: Int, weekNumber: Int, startedAt: Double
        var completedAt: Double?, updatedAt: Double, note: String?
    }
    struct MusclesRow: Encodable {
        var exerciseId: String
        var primaryMuscle: MuscleGroup?, secondaryMuscle1: MuscleGroup?, secondaryMuscle2: MuscleGroup?, secondaryMuscle3: MuscleGroup?
    }
    struct DetailsRow: Encodable {
        var exerciseId: String
        var workoutType: String?, equipment: Equipment?, weightType: WeightType?
        var updatedAt: Double?
    }
    var sessions: [WireSession]
    var setLogs: [SetLog]
    var exerciseLogs: [Int] = []
    var deletedSessionGuids: [String]
    var program: [WorkoutDay]
    var programUpdatedAt: Double
    var exercises: [LibraryExercise]
    var deletedExerciseIds: [String]
    var restoredExerciseIds: [String]
    var plan: PlanState?
    /// The user's metadata overrides, split into the server's two rows (sync.ts `splitMeta`).
    var exerciseMuscles: [MusclesRow] = []
    var exerciseDetails: [DetailsRow] = []

    static func splitMeta(_ meta: [String: ExerciseMetaOverride]) -> (muscles: [MusclesRow], details: [DetailsRow]) {
        var muscles: [MusclesRow] = [], details: [DetailsRow] = []
        for id in meta.keys.sorted() {
            let m = meta[id]!
            muscles.append(.init(exerciseId: id, primaryMuscle: m.primaryMuscle, secondaryMuscle1: m.secondaryMuscle1,
                                 secondaryMuscle2: m.secondaryMuscle2, secondaryMuscle3: m.secondaryMuscle3))
            details.append(.init(exerciseId: id, workoutType: m.workoutType?.rawValue ?? (m.legacyPress ? "Press" : nil),
                                 equipment: m.equipment, weightType: m.weightType,
                                 updatedAt: (m.updatedAt ?? 0) > 0 ? m.updatedAt : nil))
        }
        return (muscles, details)
    }
}

/// Sync v2 for the native app. Merge rules are the PWA's, byte for byte:
/// per-session `updatedAt` with tombstones, LWW plan document (plans and
/// profile independently), clocked program and library, conditional (ETag) pull.
///
/// No-data-loss guarantees on top:
/// - A device never pushes before its first complete pull (`hasCompletedInitialPull`):
///   a new iPhone downloads the account's full history first.
/// - A pull only adds, replaces with a strictly newer copy, or applies a
///   tombstone; local-only sessions survive and upload on the next push.
/// - The merge plan commits in one SQLite transaction.
///
/// `LiftLogEnv.store` must be this `store` (the engines read the program,
/// library and plan document through it).
public final class SyncClient: @unchecked Sendable {
    public enum PullResult: Equatable, Sendable { case unchanged, merged(changed: Bool), unauthorized }
    public enum PushResult: Equatable, Sendable { case pushed, unauthorized }

    public static let initialPullKey = "liftlog_ios_initial_pull_done"

    let baseURL: URL
    let store: LiftLogStore
    let tokens: TokenStore
    let transport: HTTPTransport

    public init(baseURL: URL, store: LiftLogStore, tokens: TokenStore, transport: HTTPTransport = URLSessionTransport()) {
        self.baseURL = baseURL; self.store = store; self.tokens = tokens; self.transport = transport
    }

    public var hasCompletedInitialPull: Bool { store.getItem(Self.initialPullKey) == "1" }

    var status: SyncStatus {
        get { store.getJSON(SyncStatus.self, StorageKey.syncStatus) ?? SyncStatus(hasUnpushed: false, authExpired: false) }
        set { store.setJSON(newValue, StorageKey.syncStatus) }
    }

    /// Call after any local write (a logged set, an edited plan, …).
    public func markLocalChange() { var s = status; s.hasUnpushed = true; status = s }

    public func tombstones() -> [String] { SessionTombstones.all(store: store) }

    public func addTombstones(_ guids: [String]) { SessionTombstones.add(guids, store: store) }

    /// sync.ts `markSyncFailed`: a thrown pull/push is recorded so the UI can show
    /// it and the background tick retries, instead of looking synced.
    public func markSyncFailed(_ error: Error) {
        var s = status
        s.lastError = (error as? LocalizedError)?.errorDescription ?? "\(error)"
        s.lastErrorAt = LiftLogEnv.now()
        status = s
    }

    /// The current device-local sync status (liftlog_sync_status).
    public var currentStatus: SyncStatus { status }

    /// Deletes a session locally and records its tombstone so the deletion syncs.
    public func deleteSession(_ session: Session) throws {
        addTombstones([SyncMerge.sessionGuid(session)])
        if let id = session.id { try store.deleteSession(id: id) }
        markLocalChange()
    }

    /// Pull, then push. The push never runs if the pull did not complete.
    public func sync() async throws -> (pull: PullResult, push: PushResult?) {
        let pulled = try await pull()
        if pulled == .unauthorized { return (pulled, nil) }
        return (pulled, try await push())
    }

    public func pull() async throws -> PullResult {
        var r = try jsonRequest(baseURL.appendingPathComponent("/api/sync"), method: "GET", token: tokens.token())
        if hasCompletedInitialPull, let etag = store.getItem(StorageKey.syncEtag) { r.setValue(etag, forHTTPHeaderField: "If-None-Match") }
        let (data, res) = try await transport.send(r)
        if res.statusCode == 401 { markAuthExpired(); return .unauthorized }
        if res.statusCode == 304 { markPulled(); return .unchanged }
        guard (200..<300).contains(res.statusCode) else { throw LiftLogAPIError.http(res.statusCode, String(decoding: data, as: UTF8.self)) }
        guard (res.value(forHTTPHeaderField: "Content-Type") ?? "").contains("application/json") else { throw LiftLogAPIError.nonJSON }
        let body = try JSONDecoder().decode(PullBody.self, from: data)
        let (changed, hold) = try apply(body)
        if let tag = res.value(forHTTPHeaderField: "ETag"), !hold { store.setItem(StorageKey.syncEtag, tag) }
        else { store.removeItem(StorageKey.syncEtag) }
        store.setItem(Self.initialPullKey, "1")
        markPulled()
        return .merged(changed: changed)
    }

    public func push() async throws -> PushResult {
        if !hasCompletedInitialPull {
            if try await pull() == .unauthorized { return .unauthorized }
        }
        let sessions = try store.allSessions()
        let plan = PlanStore.getPlanState()
        let deleted = ProgramStore.getDeletedExerciseIds()
        let meta = PushBody.splitMeta(Catalog.getAllExerciseMeta().filter { !deleted.contains($0.key) })
        let body = PushBody(
            sessions: sessions.map {
                .init(id: $0.id ?? 0, guid: SyncMerge.sessionGuid($0), dayId: $0.dayId, weekNumber: $0.weekNumber, startedAt: $0.startedAt,
                      completedAt: $0.completedAt, updatedAt: SyncMerge.sessionUpdatedAt($0), note: ($0.note?.isEmpty ?? true) ? nil : $0.note)
            },
            setLogs: try store.allSetLogs(),
            deletedSessionGuids: tombstones(),
            program: ProgramStore.getStoredProgram(),
            programUpdatedAt: ProgramStore.getProgramUpdatedAt(),
            exercises: ProgramStore.getExerciseLibrary(),
            deletedExerciseIds: deleted.sorted(),
            restoredExerciseIds: ProgramStore.getRestoredExerciseIds().sorted(),
            plan: PlanStore.planStateHasContent(plan) ? plan : nil,
            exerciseMuscles: meta.muscles, exerciseDetails: meta.details)
        let r = try jsonRequest(baseURL.appendingPathComponent("/api/sync"), method: "POST", token: tokens.token(), body: body)
        let (data, res) = try await transport.send(r)
        if res.statusCode == 401 { markAuthExpired(); return .unauthorized }
        guard (200..<300).contains(res.statusCode) else { throw LiftLogAPIError.http(res.statusCode, String(decoding: data, as: UTF8.self)) }
        var s = status
        s.hasUnpushed = false; s.authExpired = false; s.lastSuccessAt = LiftLogEnv.now(); s.lastError = nil; s.lastErrorAt = nil
        status = s
        return .pushed
    }

    /// The pull's merge, in sync.ts order. Returns (changed, heldUnstampedProgram).
    func apply(_ data: PullBody) throws -> (Bool, Bool) {
        if let role = data.role { store.setItem(StorageKey.role, role) }

        // Layer 1 global metadata: server-authoritative, replaced wholesale. Sits below the
        // user's own overrides in Catalog.getExerciseMeta precedence.
        if let global = data.globalExerciseMetadata {
            Catalog.saveGlobalExerciseMeta(Dictionary(global.map { ($0.exerciseId, $0.meta) }, uniquingKeysWith: { _, b in b }))
        }

        // Exercise tombstones are permanent — except one this device knowingly lifted and hasn't pushed yet.
        let serverDeleted = Set(data.deletedExerciseIds ?? [])
        let restored = ProgramStore.getRestoredExerciseIds()
        ProgramStore.addDeletedExerciseIds((data.deletedExerciseIds ?? []).filter { !restored.contains($0) })
        ProgramStore.clearRestoredExerciseIds(restored.filter { !serverDeleted.contains($0) }.sorted())
        let deleted = ProgramStore.getDeletedExerciseIds()
        if !deleted.isEmpty {
            var meta = store.getJSON([String: ExerciseMetaOverride].self, StorageKey.exerciseMeta) ?? [:]
            for id in deleted { meta.removeValue(forKey: id) }
            store.setJSON(meta, StorageKey.exerciseMeta)
            ProgramStore.saveExerciseLibrary(ProgramStore.getExerciseLibrary())
        }
        // The user's metadata overrides: merged per exercise by clock, never replaced.
        Catalog.mergeExerciseMeta(data.recombinedMeta().filter { !deleted.contains($0.key) })
        if let exercises = data.exercises { _ = ProgramStore.mergeExerciseLibrary(exercises) }

        // Sessions: merged per document, applied atomically.
        addTombstones(data.deletedSessionGuids ?? [])
        let docs = SyncMerge.groupWireSessions(data.sessions, data.setLogs)
        let plan = SyncMerge.planSessionMerge(local: try store.allSessions(), incoming: docs, tombstones: Set(tombstones()))
        var changed = false
        if !plan.isEmpty { try store.applySessionMergePlan(plan); changed = true }

        // Journey document: newer plans, newer profile and the newer copy of each side program win independently.
        if let server = data.plan {
            let current = store.getJSON(PlanState.self, StorageKey.plan)
            let merged = SyncMerge.mergePlanDocs(current: current, incoming: server)
            if merged.changed { store.setJSON(merged.doc, StorageKey.plan); changed = true }
        }

        // Program: clocked adoption (an unstamped local program with unpushed edits waits).
        let serverClock = data.programUpdatedAt ?? 0
        let localClock = ProgramStore.getProgramUpdatedAt()
        let (adopt, hold) = SyncMerge.shouldAdoptProgram(serverProgram: data.program, serverClock: serverClock,
                                                         localClock: localClock, hasUnpushed: status.hasUnpushed)
        if let program = data.program, adopt {
            let incoming = program.map { d -> WorkoutDay in var d = d; d.exercises = d.exercises.filter { !deleted.contains($0.id) }; return d }
            if incoming != ProgramStore.getStoredProgram() || serverClock != localClock {
                ProgramStore.saveStoredProgram(incoming, now: serverClock); changed = true
            }
        } else if !deleted.isEmpty {
            let current = ProgramStore.getStoredProgram()
            let scrubbed = current.map { d -> WorkoutDay in var d = d; d.exercises = d.exercises.filter { !deleted.contains($0.id) }; return d }
            if scrubbed != current { ProgramStore.saveStoredProgram(scrubbed); changed = true }
        }

        // Admin exercise merges: the map is replaced wholesale, then applied to everything
        // local. After the session merge, so server documents still carrying a merged-away
        // id are remapped too; only when the map changed or this pull brought something new.
        var mapChanged = false
        if let rows = data.exerciseMerges {
            var map: ExerciseMerges.MergeMap = [:]
            for m in rows { if let f = m.fromId, let t = m.toId, !f.isEmpty, !t.isEmpty, f != t { map[f] = t } }
            mapChanged = ExerciseMerges.saveExerciseMerges(map, store: store)
        }
        if mapChanged || changed, try ExerciseMerges.applyExerciseMerges(store: store) {
            changed = true
            // The remap bumped session clocks: this device owes the server those documents.
            markLocalChange()
        }

        ProgramStore.ensureProgramExercisesInLibrary(ProgramStore.getStoredProgram() + SidePrograms.all().flatMap(\.days))
        return (changed, hold)
    }

    private func markPulled() {
        var s = status
        let now = LiftLogEnv.now()
        s.lastPullAt = now; s.lastSuccessAt = now; s.authExpired = false; s.lastError = nil; s.lastErrorAt = nil
        status = s
    }
    private func markAuthExpired() { var s = status; s.authExpired = true; status = s }
}
