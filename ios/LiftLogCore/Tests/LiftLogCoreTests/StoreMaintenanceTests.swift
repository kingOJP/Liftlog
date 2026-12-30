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

    /// Today and Settings show this text as is, so it must never be a raw error dump.
    func testSyncFailuresReadAsPlainWords() throws {
        let store = try LiftLogStore()
        LiftLogEnv.store = store
        let client = SyncClient(baseURL: URL(string: "https://liftlog.test")!, store: store, tokens: InMemoryTokenStore("t"))
        func shown(_ error: Error, pulledBefore: Bool = true) -> String {
            store.setJSON(SyncStatus(lastSuccessAt: pulledBefore ? 1 : nil, lastPullAt: pulledBefore ? 1 : nil, hasUnpushed: true, authExpired: false),
                          StorageKey.syncStatus)
            client.markSyncFailed(error)
            XCTAssertTrue(client.currentStatus.syncTrouble)
            XCTAssertTrue(client.currentStatus.hasUnpushed, "a failure never forgets the pending upload")
            return client.currentStatus.describe()
        }
        let offline = "Can't reach the server. Your workouts are saved on this phone and will upload when you're back online."
        #if canImport(Darwin)
        // The refused connection from the field report, as iOS delivers it: an NSError with its details attached.
        let refused = NSError(domain: NSURLErrorDomain, code: NSURLErrorCannotConnectToHost,
                              userInfo: [NSLocalizedDescriptionKey: "Could not connect to the server.", "_kCFStreamErrorCodeKey": 61])
        XCTAssertEqual(shown(refused), offline)
        #endif
        for code in [URLError.Code.cannotConnectToHost, .notConnectedToInternet, .timedOut, .networkConnectionLost, .cannotFindHost] {
            XCTAssertEqual(shown(URLError(code)), offline)
        }
        XCTAssertEqual(shown(URLError(.cannotConnectToHost), pulledBefore: false), "Can't reach the server. Check your connection and try again.",
                       "nothing has been downloaded yet, so nothing is promised to be on the phone")
        XCTAssertEqual(shown(URLError(.cancelled)), "Sync failing — it was interrupted and will try again")
        XCTAssertEqual(shown(LiftLogAPIError.http(500, "{\"error\":\"boom\"}")), "Sync failing — the server answered with error 500")
        XCTAssertEqual(shown(LiftLogAPIError.nonJSON), "Sync failing — the server's answer couldn't be read")
        XCTAssertThrowsError(try JSONDecoder().decode([Int].self, from: Data("{}".utf8))) {
            XCTAssertEqual(shown($0), "Sync failing — the server's answer couldn't be read")
        }
    }
}

/// Stage 0: when each set was logged. Additive on every layer — the SQLite column,
/// the draft, the session document — and absent stays absent.
final class SetTimestampTests: XCTestCase {
    func testSetTimesSurviveSaveRewriteAndTheSessionDocument() throws {
        let store = try LiftLogStore()
        LiftLogEnv.store = store
        let id = try store.saveWorkout(dayId: 1, weekNumber: 1, startedAt: 1_000, completedAt: 400_000, sets: [
            SetInput(exerciseId: "leg-press", setNumber: 1, weight: 100, reps: 8, at: 120_000),
            SetInput(exerciseId: "leg-press", setNumber: 2, weight: 100, reps: 8, at: 300_000),
            SetInput(exerciseId: "leg-press", setNumber: 3, weight: 100, reps: 7),
        ])
        XCTAssertEqual(try store.sets(forSession: id).map(\.at), [120_000, 300_000, nil])
        let docs = SyncMerge.groupWireSessions(try store.allSessions(), try store.allSetLogs())
        XCTAssertEqual(docs[0].sets.map(\.at), [120_000, 300_000, nil])
        // An unstamped set encodes with no `at` key at all, so legacy documents stay byte-identical.
        let json = String(decoding: try JSONEncoder().encode(docs[0].sets[2]), as: UTF8.self)
        XCTAssertFalse(json.contains("\"at\""))
        XCTAssertEqual(try JSONDecoder().decode(SetLog.self, from: Data(#"{"sessionId":1,"exerciseId":"x","setNumber":1,"weight":0,"reps":5,"at":"soon"}"#.utf8)).at, nil,
                       "a malformed time is dropped, never fatal to the session")
    }

    func testAnExistingDatabaseGainsTheColumnWithoutLosingARow() throws {
        let path = NSTemporaryDirectory() + "liftlog-v1-\(UUID().uuidString).sqlite"
        defer { try? FileManager.default.removeItem(atPath: path) }
        do {
            // A database exactly as schema v1 created it.
            let db = try SQLiteDatabase(path: path)
            try db.exec("""
            CREATE TABLE kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
            CREATE TABLE sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE, dayId INTEGER NOT NULL, weekNumber INTEGER NOT NULL,
              startedAt REAL NOT NULL, completedAt REAL, updatedAt REAL, note TEXT);
            CREATE TABLE set_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, sessionId INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
              exerciseId TEXT NOT NULL, setNumber INTEGER NOT NULL, weight REAL NOT NULL, reps REAL NOT NULL, "order" INTEGER, warmup INTEGER,
              repLow INTEGER, repHigh INTEGER, technique TEXT, grip TEXT);
            INSERT INTO sessions(guid, dayId, weekNumber, startedAt) VALUES('old', 1, 1, 5);
            INSERT INTO set_logs(sessionId, exerciseId, setNumber, weight, reps, technique) VALUES(1, 'leg-press', 1, 200, 10, 'paused');
            PRAGMA user_version = 1;
            """)
        }
        for _ in 0..<2 {   // opening twice proves the migration is idempotent
            let store = try LiftLogStore(path: path)
            let logs = try store.allSetLogs()
            XCTAssertEqual(logs.count, 1)
            XCTAssertEqual(logs[0].weight, 200); XCTAssertEqual(logs[0].technique, .paused); XCTAssertNil(logs[0].at)
            XCTAssertNil(logs[0].limb, "a set from before the limb column reads as two-sided")
            XCTAssertEqual(try store.allSessions().first?.guid, "old")
        }
    }
}

/// One side at a time: an additive column, carried through every layer, absent stays absent.
final class SingleArmSetTests: XCTestCase {
    func testALimbSurvivesSaveRewriteTheDocumentAndAPull() throws {
        let store = try LiftLogStore()
        LiftLogEnv.store = store
        let id = try store.saveWorkout(dayId: 1, weekNumber: 1, startedAt: 1_000, completedAt: 400_000, sets: [
            SetInput(exerciseId: "seated-cable-row", setNumber: 1, weight: 60, reps: 10, limb: .singleArm),
            SetInput(exerciseId: "seated-cable-row", setNumber: 2, weight: 60, reps: 9, technique: .paused, limb: .singleArm),
            SetInput(exerciseId: "seated-cable-row", setNumber: 3, weight: 120, reps: 10),
        ])
        XCTAssertEqual(try store.sets(forSession: id).map(\.limb), [.singleArm, .singleArm, nil])
        let docs = SyncMerge.groupWireSessions(try store.allSessions(), try store.allSetLogs())
        XCTAssertEqual(docs[0].sets.map(\.limb), [.singleArm, .singleArm, nil])
        // A two-sided set encodes with no `limb` key, so older documents stay byte-identical.
        let json = String(decoding: try JSONEncoder().encode(docs[0].sets[2]), as: UTF8.self)
        XCTAssertFalse(json.contains("\"limb\""))
        let decoded = try JSONDecoder().decode(SessionDoc.self, from: try JSONEncoder().encode(docs[0]))
        XCTAssertEqual(decoded.sets.map(\.limb), [.singleArm, .singleArm, nil])
        // A limb from a newer vocabulary is dropped, never fatal to the session.
        XCTAssertNil(try JSONDecoder().decode(SetLog.self, from: Data(#"{"sessionId":1,"exerciseId":"x","setNumber":1,"weight":0,"reps":5,"limb":"tail"}"#.utf8)).limb)
    }
}

final class RetiredExerciseFoldTests: XCTestCase {
    func testCloseGripBenchFoldsIntoTheBenchPressAsCloseGripAndBumpsTheSession() throws {
        let store = try LiftLogStore()
        LiftLogEnv.store = store
        let id = try store.saveWorkout(dayId: 1, weekNumber: 1, startedAt: 1_000, completedAt: 400_000, sets: [
            SetInput(exerciseId: "flat-barbell-bench-press", setNumber: 1, weight: 225, reps: 5),
            SetInput(exerciseId: "flat-barbell-bench-press", setNumber: 2, weight: 225, reps: 5),
            SetInput(exerciseId: "close-grip-bench-press", setNumber: 1, weight: 185, reps: 8),
            SetInput(exerciseId: "close-grip-bench-press", setNumber: 2, weight: 185, reps: 7, technique: .paused),
        ])
        XCTAssertEqual(try store.migrateExerciseIds(now: 9_999_999), 2)
        let sets = try store.sets(forSession: id).sorted { $0.setNumber < $1.setNumber }
        XCTAssertEqual(sets.map(\.exerciseId), Array(repeating: "flat-barbell-bench-press", count: 4))
        // Numbered after the bench sets, close grip added, the pause kept.
        XCTAssertEqual(sets.map(\.setNumber), [1, 2, 3, 4])
        XCTAssertEqual(sets.map(\.grip), [nil, nil, .close, .close])
        XCTAssertEqual(sets.map(\.technique), [nil, nil, nil, .paused])
        XCTAssertEqual(try store.allSessions().first { $0.id == id }?.updatedAt, 9_999_999)
        XCTAssertEqual(try store.migrateExerciseIds(), 0)
    }

    func testAProgramSlotMovesUnlessTheDayAlreadyHasTheBenchPress() {
        let moved = ProgramStore.canonicalizeProgram([WorkoutDay(id: 1, label: "Push", muscleGroups: "Chest", exercises: [
            Exercise(id: "close-grip-bench-press", name: "Close Grip Bench Press", sets: 3),
        ])])
        XCTAssertTrue(moved.1)
        XCTAssertEqual(moved.0[0].exercises[0].id, "flat-barbell-bench-press")
        XCTAssertEqual(moved.0[0].exercises[0].grip, .close)
        XCTAssertEqual(ProgramMath.slotDisplayName(moved.0[0].exercises[0]), "Close Grip Flat Barbell Bench Press")
        let kept = ProgramStore.canonicalizeProgram([WorkoutDay(id: 1, label: "Push", muscleGroups: "Chest", exercises: [
            Exercise(id: "flat-barbell-bench-press", name: "Flat Barbell Bench Press", sets: 3),
            Exercise(id: "close-grip-bench-press", name: "Close Grip Bench Press", sets: 3),
        ])])
        XCTAssertFalse(kept.1)
        XCTAssertEqual(kept.0[0].exercises.map(\.id), ["flat-barbell-bench-press", "close-grip-bench-press"])
    }
}
