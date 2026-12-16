import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import LiftLogCore

/// The PWA's database.ts write paths and startup maintenance, on SQLite.
final class StoreMaintenanceTests: XCTestCase {
    let T = 1_770_000_000_000.0
    override func setUp() { LiftLogEnv.nowProvider = { 1_775_000_000_000 } }

    func testSaveWorkoutIsOneAtomicDocumentWithAGuidAndClock() throws {
        let store = try LiftLogStore()
        let id = try store.saveWorkout(dayId: 2, weekNumber: 3, startedAt: T, completedAt: T + 3_000_000,
                                       sets: [SetInput(exerciseId: "bench-press", setNumber: 1, weight: 185, reps: 8, order: 0, repLow: 6, repHigh: 10),
                                              SetInput(exerciseId: "bench-press", setNumber: 0, weight: 95, reps: 10, warmup: true, repLow: 6, repHigh: nil)],
                                       note: "  felt good  ", now: 5)
        let s = try store.session(id: id)!
        XCTAssertEqual(s.guid?.count, 36)
        XCTAssertEqual(s.guid, s.guid?.lowercased())
        XCTAssertEqual(s.updatedAt, 5)
        XCTAssertEqual(s.note, "felt good")
        let sets = try store.sets(forSession: id)
        XCTAssertEqual(sets.count, 2)
        XCTAssertEqual(sets[0].repLow, 6); XCTAssertEqual(sets[0].repHigh, 10)
        XCTAssertNil(sets[1].repLow, "a half range is not stored")
        XCTAssertEqual(sets[1].warmup, true)
        XCTAssertNil(sets[0].warmup)
    }

    func testRewriteSessionSetsReplacesRedatesAndBumpsClockAtomically() throws {
        let store = try LiftLogStore()
        let id = try store.saveWorkout(dayId: 1, weekNumber: 1, startedAt: T, completedAt: T + 1000,
                                       sets: [SetInput(exerciseId: "a", setNumber: 1, weight: 1, reps: 1)], note: "old", now: 1)
        try store.rewriteSessionSets(sessionId: id, sets: [SetInput(exerciseId: "b", setNumber: 1, weight: 2, reps: 2)],
                                     redate: (completedAt: T - 86_400_000, weekNumber: 7), note: .some(""), now: 9)
        let s = try store.session(id: id)!
        XCTAssertEqual(try store.sets(forSession: id).map(\.exerciseId), ["b"])
        XCTAssertEqual(s.updatedAt, 9)
        XCTAssertEqual(s.weekNumber, 7)
        XCTAssertEqual(s.completedAt, T - 86_400_000)
        XCTAssertEqual(s.startedAt, T - 86_400_000, "re-dating earlier pulls startedAt back so duration stays non-negative")
        XCTAssertNil(s.note, "an empty note clears it")

        try store.rewriteSessionSets(sessionId: id, sets: [SetInput(exerciseId: "c", setNumber: 1, weight: 3, reps: 3)], now: 10)
        XCTAssertNil(try store.session(id: id)!.note, ".none leaves the note alone")

        // A missing session aborts without touching anything.
        XCTAssertThrowsError(try store.rewriteSessionSets(sessionId: 999, sets: []))
        XCTAssertEqual(try store.allSetLogs().count, 1)
    }

    func testEnsureSessionGuidsPinsALegacyIdentityOnce() throws {
        let store = try LiftLogStore()
        _ = try store.saveSession(Session(dayId: 1, weekNumber: 1, startedAt: 1_700_000_000_000), sets: [])
        _ = try store.saveSession(Session(guid: "keep", dayId: 1, weekNumber: 1, startedAt: 2), sets: [])
        XCTAssertEqual(try store.ensureSessionGuids(), 1)
        XCTAssertEqual(Set(try store.allSessions().compactMap(\.guid)), ["legacy-1700000000000", "keep"])
        XCTAssertEqual(try store.ensureSessionGuids(), 0)
    }

    func testPurgeEmptySessionsRespectsGraceAndLeavesTombstones() throws {
        let store = try LiftLogStore()
        let now = LiftLogEnv.now()
        _ = try store.saveSession(Session(guid: "ghost", dayId: 1, weekNumber: 1, startedAt: now - 2 * LiftLogStore.purgeGraceMs), sets: [])
        _ = try store.saveSession(Session(guid: "fresh", dayId: 1, weekNumber: 1, startedAt: now - 60_000), sets: [])
        _ = try store.saveSession(Session(guid: "touched", dayId: 1, weekNumber: 1, startedAt: now - 10 * LiftLogStore.purgeGraceMs,
                                          updatedAt: now - 1000), sets: [])
        _ = try store.saveSession(Session(guid: "real", dayId: 1, weekNumber: 1, startedAt: now - 2 * LiftLogStore.purgeGraceMs),
                                  sets: [SetLog(sessionId: 0, exerciseId: "x", setNumber: 1, weight: 1, reps: 1)])
        XCTAssertEqual(try store.purgeEmptySessions(), ["ghost"])
        XCTAssertEqual(Set(try store.allSessions().compactMap(\.guid)), ["fresh", "touched", "real"])
        XCTAssertEqual(SessionTombstones.all(store: store), ["ghost"])
        XCTAssertEqual(try store.purgeEmptySessions(), [])
    }

    func testMigrateExerciseIdsRemapsLegacySuffixedIds() throws {
        let store = try LiftLogStore()
        _ = try store.saveSession(Session(guid: "g", dayId: 1, weekNumber: 1, startedAt: 1),
                                  sets: [SetLog(sessionId: 0, exerciseId: "face-pulls-d2", setNumber: 1, weight: 1, reps: 1),
                                         SetLog(sessionId: 0, exerciseId: "face-pulls-d4", setNumber: 2, weight: 1, reps: 1),
                                         SetLog(sessionId: 0, exerciseId: "bench-press", setNumber: 1, weight: 1, reps: 1)])
        XCTAssertEqual(try store.migrateExerciseIds(), 2)
        XCTAssertEqual(try store.allSetLogs().map(\.exerciseId), ["face-pulls", "face-pulls", "bench-press"])
        XCTAssertEqual(try store.migrateExerciseIds(), 0)
    }

    func testAccountSwitchWipesUserDataButKeepsDeviceSettings() throws {
        let store = try LiftLogStore()
        LiftLogEnv.store = store
        _ = try store.saveWorkout(dayId: 1, weekNumber: 1, startedAt: 1, completedAt: 2, sets: [SetInput(exerciseId: "a", setNumber: 1, weight: 1, reps: 1)])
        ProgramStore.saveStoredProgram([WorkoutDay(id: 1, label: "A", muscleGroups: "x", exercises: [])])
        PlanStore.savePlanState(PlanState(version: 1, plans: [], updatedAt: 1))
        DraftStore.save(DraftSession(dayId: 1, startedAt: 1, savedAt: LiftLogEnv.now(), sets: ["a": [DraftSet(weight: 1, reps: 1)]]))
        SessionTombstones.add(["t"], store: store)
        store.setItem(SyncClient.initialPullKey, "1")
        store.setItem(StorageKey.syncEtag, "\"v1\"")
        Units.saveWeightUnit(.kg)
        SettingsStore.saveRestDuration(180)

        // Same account (by id), then the same account seen by email only: nothing happens.
        XCTAssertFalse(try LocalDataOwner.ensure(userId: "u1", email: "a@x.com", store: store))
        XCTAssertFalse(try LocalDataOwner.ensure(userId: "u1", email: "b@x.com", store: store), "a linked identity's other email is not a switch")
        XCTAssertFalse(try LocalDataOwner.ensure(userId: nil, email: "u1", store: store))
        XCTAssertEqual(try store.allSessions().count, 1)

        // A different account: user-scoped data goes, device settings stay, and the
        // device must pull before it can push again.
        XCTAssertTrue(try LocalDataOwner.ensure(userId: "u2", email: "c@x.com", store: store))
        XCTAssertEqual(try store.allSessions().count, 0)
        XCTAssertEqual(try store.allSetLogs().count, 0)
        XCTAssertEqual(ProgramStore.getStoredProgram(), [])
        XCTAssertEqual(PlanStore.getPlanState().plans.count, 0)
        XCTAssertNil(DraftStore.unfinished())
        XCTAssertEqual(SessionTombstones.all(store: store), [])
        XCTAssertNil(store.getItem(SyncClient.initialPullKey))
        XCTAssertNil(store.getItem(StorageKey.syncEtag))
        XCTAssertEqual(LocalDataOwner.currentOwner(store: store), "u2")
        XCTAssertEqual(Units.getWeightUnit(), .kg)
        XCTAssertEqual(SettingsStore.getRestDuration(), 180)
    }

    func testSyncStatusDescribes() {
        let now = 1_775_000_000_000.0
        XCTAssertEqual(SyncStatus.empty.describe(now: now), "Not synced yet")
        var s = SyncStatus.empty
        s.lastSuccessAt = now - 3 * 60_000; s.lastPullAt = s.lastSuccessAt
        XCTAssertEqual(s.describe(now: now), "Synced 3 min ago")
        s.hasUnpushed = true
        XCTAssertEqual(s.describe(now: now), "Last synced 3 min ago — changes waiting to upload")
        s.lastError = "boom"; s.lastErrorAt = now
        XCTAssertEqual(s.describe(now: now), "Sync failing — boom")
        XCTAssertTrue(s.syncTrouble)
        XCTAssertFalse(s.accountNotLoaded, "it has pulled before")
        s.authExpired = true
        XCTAssertEqual(s.describe(now: now), "Signed out — sign in again to keep syncing")
        XCTAssertTrue(SyncStatus(lastError: "offline", hasUnpushed: false, authExpired: false).accountNotLoaded)
    }

    func testSyncClientRecordsThrownFailures() async throws {
        struct Down: HTTPTransport { func send(_ r: URLRequest) async throws -> (Data, HTTPURLResponse) { throw URLError(.notConnectedToInternet) } }
        let store = try LiftLogStore()
        LiftLogEnv.store = store
        let client = SyncClient(baseURL: URL(string: "https://liftlog.test")!, store: store, tokens: InMemoryTokenStore("t"), transport: Down())
        do { _ = try await client.pull(); XCTFail("should throw") } catch { client.markSyncFailed(error) }
        XCTAssertNotNil(client.currentStatus.lastError)
        XCTAssertTrue(client.currentStatus.accountNotLoaded)
    }
}
