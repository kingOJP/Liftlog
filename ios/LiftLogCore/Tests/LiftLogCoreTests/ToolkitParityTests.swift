import XCTest
@testable import LiftLogCore

/// search.ts, quickWorkout.ts, merges.ts (pure half), share.ts and instructions.ts.
final class ToolkitParityTests: XCTestCase {
    func testSearchParity() throws {
        try Parity.run("search", [
            "matches": { c in ExerciseSearch.matches(try c.arg(0), try c.arg(1)) },
            "filter": { c in ExerciseSearch.filter(try c.arg(0, [LibraryExercise].self), try c.arg(1)).map(\.id) },
            "quickDay": { c in QuickWorkout.day(try c.arg(0)) },
            "isQuick": { c in QuickWorkout.isQuickWorkout(try c.arg(0)) },
        ])
    }

    func testMergesParity() throws {
        try Parity.run("merges", [
            "resolve": { c in ExerciseMerges.resolveMergedId(try c.arg(0), try c.arg(1)) },
            "flatten": { c in ExerciseMerges.flattenMerges(try c.arg(0)) },
            "program": { c in
                let r = ExerciseMerges.mergeProgramIds(try c.arg(0), ExerciseMerges.flattenMerges(try c.arg(1)), nameFor: ProgramStore.getExerciseName)
                return obj(["program": r.program, "changed": r.changed])
            },
            "library": { c in
                let r = ExerciseMerges.mergeLibraryIds(try c.arg(0), ExerciseMerges.flattenMerges(try c.arg(1)), nameFor: ProgramStore.getExerciseName)
                return obj(["library": r.library, "changed": r.changed])
            },
            "save": { c in
                let m: [String: String] = try c.arg(0)
                let first = ExerciseMerges.saveExerciseMerges(m), second = ExerciseMerges.saveExerciseMerges(m)
                return obj(["first": first, "second": second, "stored": ExerciseMerges.getExerciseMerges()])
            },
            "stored": { _ in ExerciseMerges.getExerciseMerges() },
        ])
    }

    func testShareParity() throws {
        try Parity.run("share", [
            "sharedDayId": { _ in WorkoutShare.sharedDayId },
            "encode": { c in WorkoutShare.encode(try c.arg(0)) },
            "decode": { c in WorkoutShare.decode(try c.arg(0)).json },
            "resolve": { c in WorkoutShare.resolve(try XCTUnwrap(WorkoutShare.decode(try c.arg(0)))) },
            "accept": { c in
                let day = WorkoutShare.accept(try XCTUnwrap(WorkoutShare.decode(try c.arg(0))), dayId: try c.arg(1), label: try c.arg(2, String?.self))
                return obj(["day": day, "library": ProgramStore.getExerciseLibrary(),
                            "deleted": ProgramStore.readIdList(StorageKey.deletedExercises)])
            },
        ])
    }

    func testInstructionsParity() throws {
        try Parity.run("instructions", [
            "ids": { _ in Instructions.instructedIds.sorted() },
            "for": { c in Instructions.instructionsFor(try c.arg(0)).json },
        ])
    }

    /// A share made on one client must open on the other: encode → decode is lossless
    /// for the design, and a scanned link yields the same workout.
    func testShareRoundTripAndLink() throws {
        LiftLogEnv.store = InMemoryKeyValueStore([:])
        let day = WorkoutDay(id: 3, label: "Pull", muscleGroups: "Back", exercises: [
            Exercise(id: "lat-pull-down", name: "Lat Pull Down", sets: 3, repLow: 8, repHigh: 12),
            Exercise(id: "plank", name: "Plank", sets: 2)])
        let link = WorkoutShare.url(day, origin: "https://liftlog.example")
        let shared = try XCTUnwrap(WorkoutShare.payload(fromURL: link))
        XCTAssertEqual(shared.exercises.map(\.name), ["Lat Pull Down", "Plank"])
        XCTAssertEqual(shared.exercises[0].repHigh, 12); XCTAssertNil(shared.exercises[1].repLow)
        XCTAssertNil(WorkoutShare.payload(fromURL: "https://liftlog.example/#other=1"))
        WorkoutShare.stashPending(WorkoutShare.encode(day)); XCTAssertEqual(WorkoutShare.pending(), shared)
        WorkoutShare.stashPending("garbage"); XCTAssertEqual(WorkoutShare.pending(), shared)
        WorkoutShare.clearPending(); XCTAssertNil(WorkoutShare.pending())
    }
}
