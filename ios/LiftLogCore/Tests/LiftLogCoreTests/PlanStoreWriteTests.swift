import XCTest
@testable import LiftLogCore

/// The journey lifecycle (planStore.ts write side) against the SQLite store.
final class PlanStoreWriteTests: XCTestCase {
    var store: LiftLogStore!
    // Wednesday 2026-02-04 12:00 local (America/Chicago in CI; the Monday math is TZ-relative, so derive from it).
    let now = 1_770_228_000_000.0

    override func setUpWithError() throws {
        store = try LiftLogStore()
        LiftLogEnv.store = store
        LiftLogEnv.nowProvider = { [now] in now }
    }

    func day(_ id: Int) -> WorkoutDay { WorkoutDay(id: id, label: "Day \(id)", muscleGroups: "Legs", exercises: [Exercise(id: "leg-press", name: "Leg Press", sets: 3)]) }

    func proposal(goal: Goal, startDate: String, notes: String = "") -> PlanProposal {
        let input = PlannerInput(goal: goal, daysPerWeek: 3, weeks: 6, includeDeload: true, openWithRecovery: false, startDate: startDate,
                                 notes: notes, experience: .intermediate, equipmentAccess: nil, priorityMuscles: nil, injuries: nil,
                                 injuryAreas: nil, sport: nil, previousGoal: nil, focusExerciseIds: nil)
        return PlanProposal(input: input, confidence: PlannerConfidence(level: .low, sessions: 0, detail: ""), splitName: "Full body",
                            splitReason: "", phases: [.accumulation, .accumulation, .intensification, .deload], phaseNotes: [],
                            days: [day(1), day(2)], decisions: [], guidanceNotes: [], muscleWeeklySets: [], longestWorkout: 0, intent: "i", progression: "p", warnings: [])
    }

    func testJourneyMigrationWrapsHistoryInAFoundationBlock() throws {
        XCTAssertFalse(try PlanStore.ensureJourneyMigrated(snapshot: { try self.store.loadSnapshot() }), "a fresh user plans, not migrates")
        let oldest = now - 40 * 86_400_000
        _ = try store.saveWorkout(dayId: 1, weekNumber: 1, startedAt: oldest, completedAt: oldest + 1000,
                                  sets: [SetInput(exerciseId: "leg-press", setNumber: 1, weight: 100, reps: 8)])
        ProgramStore.saveStoredProgram([day(1)])
        PlanStore.saveTrainingProfile(PlanMath.defaultTrainingProfile())
        XCTAssertTrue(try PlanStore.ensureJourneyMigrated(snapshot: { try self.store.loadSnapshot() }))
        let state = PlanStore.getPlanState()
        XCTAssertEqual(state.plans.count, 1)
        XCTAssertEqual(state.plans[0].origin, .migrated)
        XCTAssertEqual(state.plans[0].blocks[0].openEnded, true)
        XCTAssertEqual(state.plans[0].blocks[0].startDate, PlanMath.toPlanDate(oldest), "anchored where the history starts")
        XCTAssertEqual(state.plans[0].blocks[0].program, [day(1)])
        XCTAssertNotNil(state.profile, "the profile saved before the first plan survives")
        XCTAssertFalse(PlanStore.planHasChosenGoal(state.plans[0]))
        XCTAssertFalse(try PlanStore.ensureJourneyMigrated(snapshot: { try self.store.loadSnapshot() }))
    }

    func testActivationNowInstallsTheProgramAndAnchorsTheWeek() throws {
        let start = PlanMath.toPlanDate(PlanMath.mondayOf(now))
        let r = PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: start, notes: " bigger arms "), now: now)
        XCTAssertTrue(r.started)
        XCTAssertEqual(r.plan?.goalNotes, "bigger arms")
        XCTAssertEqual(ProgramStore.getStoredProgram(), [day(1), day(2)])
        XCTAssertEqual(SettingsStore.getProgramStartValue(), start)
        let info = PlanStore.getActiveBlockInfo()!
        XCTAssertEqual(info.block.name, "Block 1 · Muscle Growth")
        XCTAssertEqual(info.block.status, .active)
        XCTAssertEqual(PlanStore.getTrainingGoal(), .hypertrophy)
        XCTAssertEqual(PlanStore.getActivePhase(now), .accumulation)
    }

    func testABlockNeverTouchesAProgramRunningBesideIt() throws {
        let side = SidePrograms.start(name: "Mobility", days: [day(1)], light: true, now: now)!
        PlanStore.activateProposal(proposal(goal: .strength, startDate: PlanMath.toPlanDate(PlanMath.mondayOf(now))), now: now)
        PlanStore.completeActiveBlock(Retrospective.computeBlockRetrospective(PlanStore.getActiveBlockInfo()!.block, try store.loadSnapshot(), now: now))
        XCTAssertEqual(SidePrograms.running(), [side])
        XCTAssertFalse(ProgramStore.getStoredProgram().contains { SidePrograms.isSideDay($0.id) })
    }

    func testEachGoalIsTrainedAtItsOwnAnswer() throws {
        var p = PlanMath.defaultTrainingProfile(); p.experience = .advanced // saved before the question was per goal
        PlanStore.saveTrainingProfile(p, now: now)
        _ = PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: PlanMath.toPlanDate(PlanMath.mondayOf(now))), now: now)
        XCTAssertEqual(PlanStore.getExperience(), .advanced)

        PlanStore.saveExperience(.sportSupport, .beginner, now: now)
        XCTAssertEqual(PlanStore.getExperience(), .advanced, "the running block keeps its own level")
        XCTAssertEqual(PlanStore.getLiftingExperience(), .advanced)
        XCTAssertEqual(PlanStore.getTrainingProfile()?.experienceByGoal, ["general": .advanced, "hypertrophy": .advanced, "sport-support": .beginner])
    }

    func testASecondProgramIsTrainedAtItsOwnAnswer() throws {
        var p = PlanMath.defaultTrainingProfile(); p.experience = .advanced
        p.experienceByGoal = ["hypertrophy": .advanced, "athletic": .beginner]
        PlanStore.saveTrainingProfile(p, now: now)
        _ = PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: PlanMath.toPlanDate(PlanMath.mondayOf(now))), now: now)
        let side = SidePrograms.start(name: "Movement", days: [day(1)], goal: .athletic, equipment: .fullGym, now: now)!
        XCTAssertEqual(PlanStore.getExperience(side), .beginner)
        XCTAssertEqual(PlanStore.getExperience(), .advanced)
        XCTAssertEqual(PlanStore.getTrainedGoals(), [.hypertrophy, .athletic])

        PlanStore.saveExperience(.athletic, .intermediate, now: now)
        XCTAssertEqual(PlanStore.getExperience(side), .intermediate)
        XCTAssertEqual(PlanStore.getExperience(), .advanced, "leveling up the second program leaves the main one alone")
        XCTAssertEqual(PlanStore.getTrainingProfile()?.experience, .advanced)
    }

    func testFutureActivationWaitsThenCommitsWithTheOutgoingRetrospective() throws {
        let thisMonday = PlanMath.toPlanDate(PlanMath.mondayOf(now))
        _ = PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: thisMonday), now: now)
        _ = try store.saveWorkout(dayId: 1, weekNumber: 1, startedAt: now - 1000, completedAt: now - 500,
                                  sets: [SetInput(exerciseId: "leg-press", setNumber: 1, weight: 100, reps: 8)])
        ProgramStore.saveStoredProgram([day(1)], now: now) // a mid-block edit to the live program

        let nextMonday = PlanMath.nextMonday(now)
        let r = PlanStore.activateProposal(proposal(goal: .strength, startDate: nextMonday), now: now)
        XCTAssertFalse(r.started)
        XCTAssertEqual(PlanStore.getPendingActivation()?.goal, .strength)
        XCTAssertEqual(ProgramStore.getStoredProgram(), [day(1)], "this week's workouts stay put")
        XCTAssertEqual(PlanStore.getActiveBlockInfo()?.block.focus, .hypertrophy)

        XCTAssertFalse(try PlanStore.startPendingActivation(now: now, snapshot: { try self.store.loadSnapshot() }), "not Monday yet")
        let later = (PlanMath.parsePlanDate(nextMonday) ?? 0) + 3_600_000
        XCTAssertTrue(try PlanStore.startPendingActivation(now: later, snapshot: { try self.store.loadSnapshot() }))

        let state = PlanStore.getPlanState()
        XCTAssertNil(state.pendingActivation)
        XCTAssertEqual(state.plans.count, 2, "a goal change starts a new plan")
        XCTAssertEqual(state.plans[0].status, .completed)
        let outgoing = state.plans[0].blocks[0]
        XCTAssertEqual(outgoing.status, .completed)
        XCTAssertEqual(outgoing.completedBy, .activation)
        XCTAssertNotNil(outgoing.retrospective, "the final week counted")
        let incoming = state.plans[1].blocks[0]
        XCTAssertEqual(incoming.name, "Block 2 · Strength")
        XCTAssertEqual(incoming.replacedBlockId, outgoing.id)
        XCTAssertEqual(incoming.replacedProgram, [day(1)], "the LIVE program with its edits, not the activation snapshot")
        XCTAssertEqual(ProgramStore.getStoredProgram(), [day(1), day(2)])
        XCTAssertEqual(SettingsStore.getProgramStartValue(), nextMonday)
    }

    /// "Finish the week on the previous workouts": the undo restores the LIVE program
    /// (a day edit made before the swap survives), re-queues the new block for next
    /// Monday, and a later commit closes the previous block normally. Nothing is lost.
    func testDeferRestoresThePreviousProgramAndRequeuesTheBlock() throws {
        let start = PlanMath.toPlanDate(PlanMath.mondayOf(now))
        XCTAssertFalse(PlanStore.canDeferActiveBlock())
        let earlier = now - 30 * 86_400_000
        PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: PlanMath.toPlanDate(PlanMath.mondayOf(earlier))), now: earlier)
        XCTAssertFalse(PlanStore.canDeferActiveBlock(), "a first block replaced nothing")
        // The user edited a day after activation: the live program is what must come back.
        let edited = [day(1), day(2), day(9)]
        ProgramStore.saveStoredProgram(edited, now: now - 86_400_000)

        var next = proposal(goal: .strength, startDate: start)
        next.days = [day(5)]
        XCTAssertTrue(PlanStore.activateProposal(next, now: now).started)
        XCTAssertEqual(ProgramStore.getStoredProgram(), [day(5)])
        XCTAssertEqual(PlanStore.getTrainingGoal(), .strength)
        XCTAssertTrue(PlanStore.canDeferActiveBlock())

        XCTAssertTrue(PlanStore.deferActiveBlockToNextWeek(now: now + 1))
        XCTAssertEqual(ProgramStore.getStoredProgram(), edited)
        XCTAssertEqual(PlanStore.getTrainingGoal(), .hypertrophy)
        var state = PlanStore.getPlanState()
        XCTAssertEqual(state.plans.count, 1, "the plan the goal transition created is dropped once empty")
        XCTAssertEqual(state.plans[0].status, .active)
        XCTAssertEqual(state.plans[0].blocks[0].status, .active)
        XCTAssertNil(state.plans[0].blocks[0].completedAt); XCTAssertNil(state.plans[0].blocks[0].retrospective)
        XCTAssertEqual(state.pendingActivation?.block.startDate, PlanMath.nextMonday(now + 1))
        XCTAssertEqual(state.pendingActivation?.block.program, [day(5)])
        XCTAssertNil(state.pendingActivation?.block.replacedProgram)
        XCTAssertEqual(state.updatedAt, now + 1, "the undo must outrank the activation on merge")
        XCTAssertFalse(PlanStore.canDeferActiveBlock(), "never while a block is queued")
        XCTAssertFalse(PlanStore.deferActiveBlockToNextWeek(now: now + 2))

        // Next Monday the queued block starts as any pending activation does.
        let monday = PlanMath.blockAnchor(state.pendingActivation!.block)
        XCTAssertTrue(try PlanStore.startPendingActivation(now: monday + 1, snapshot: { try self.store.loadSnapshot() }))
        state = PlanStore.getPlanState()
        XCTAssertEqual(ProgramStore.getStoredProgram(), [day(5)])
        XCTAssertEqual(PlanStore.getTrainingGoal(), .strength)
        XCTAssertEqual(state.plans.count, 2)
    }

    func testABlockTheUserWrappedUpIsNeverReactivatedByTheUndo() {
        let start = PlanMath.toPlanDate(PlanMath.mondayOf(now))
        let earlier = now - 30 * 86_400_000
        PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: PlanMath.toPlanDate(PlanMath.mondayOf(earlier))), now: earlier)
        PlanStore.completeActiveBlock(nil, now: now - 1000)
        PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: start), now: now)
        XCTAssertFalse(PlanStore.canDeferActiveBlock())
        XCTAssertFalse(PlanStore.deferActiveBlockToNextWeek(now: now + 1))
    }

    /// "Start it today instead" on a block queued weeks ahead: it must begin today,
    /// not sit active with no phase until its original date.
    func testStartingAQueuedBlockEarlyRedatesItToToday() throws {
        let monday = PlanMath.toPlanDate(PlanMath.mondayOf(now))
        PlanStore.activateProposal(proposal(goal: .hypertrophy, startDate: monday), now: now)
        let ahead = PlanMath.toPlanDate(PlanMath.mondayOf(now) + 21.5 * 86_400_000)
        PlanStore.activateProposal(proposal(goal: .strength, startDate: ahead), now: now)
        XCTAssertTrue(try PlanStore.startPendingActivation(now: now, force: true, snapshot: { try self.store.loadSnapshot() }))
        let block = try XCTUnwrap(PlanStore.getActiveBlockInfo()?.block)
        XCTAssertEqual(block.focus, .strength)
        XCTAssertEqual(block.startDate, PlanMath.toPlanDate(now))
        XCTAssertNotNil(PlanMath.currentPhase(block, now))
    }

    func testCancelPendingBumpsTheClockSoItWinsOnMerge() {
        _ = PlanStore.activateProposal(proposal(goal: .strength, startDate: PlanMath.nextMonday(now)), now: now)
        XCTAssertTrue(PlanStore.cancelPendingActivation(now: now + 5))
        XCTAssertNil(PlanStore.getPendingActivation())
        XCTAssertEqual(PlanStore.getPlanState().updatedAt, now + 5)
        XCTAssertFalse(PlanStore.cancelPendingActivation())
    }

    func testReconcileRestoresAWipedLiveProgramFromTheActiveBlockOnly() {
        XCTAssertFalse(PlanStore.reconcileActiveProgram(), "no block")
        _ = PlanStore.activateProposal(proposal(goal: .general, startDate: PlanMath.toPlanDate(PlanMath.mondayOf(now))), now: now)
        XCTAssertFalse(PlanStore.reconcileActiveProgram(), "live program intact")
        ProgramStore.saveStoredProgram([day(9)])
        XCTAssertFalse(PlanStore.reconcileActiveProgram(), "never undoes a real edit")
        ProgramStore.clearStoredProgram()
        XCTAssertTrue(PlanStore.reconcileActiveProgram())
        XCTAssertEqual(ProgramStore.getStoredProgram(), [day(1), day(2)])
    }

    func testWeekAnchorFollowsTheSyncedJourney() {
        XCTAssertFalse(PlanStore.ensureWeekAnchor(), "no journey → nothing to derive")
        let start = PlanMath.toPlanDate(PlanMath.mondayOf(now) - 7 * 86_400_000)
        _ = PlanStore.activateProposal(proposal(goal: .general, startDate: start), now: now)
        SettingsStore.saveProgramStart("2020-01-06") // drift from another device
        XCTAssertTrue(PlanStore.ensureWeekAnchor())
        XCTAssertEqual(SettingsStore.getProgramStartValue(), start)
        XCTAssertFalse(PlanStore.ensureWeekAnchor())

        PlanStore.completeActiveBlock(nil, now: now)
        XCTAssertEqual(SettingsStore.getProgramStartValue(), PlanMath.toPlanDate(now), "between blocks: the last end")
        SettingsStore.saveProgramStart("2020-01-06")
        XCTAssertTrue(PlanStore.ensureWeekAnchor())
        XCTAssertEqual(SettingsStore.getProgramStartValue(), PlanMath.toPlanDate(now))
        XCTAssertNil(PlanStore.getActiveBlockInfo())
        XCTAssertEqual(PlanStore.getActivePlan()?.status, .active, "the plan stays open for another block")
    }

    func testCoachDecisionsLiveOnTheActiveBlock() {
        PlanStore.recordCoachDecision("k", accepted: true, now: now)
        XCTAssertEqual(PlanStore.getCoachDecisions(), [], "no block, nothing recorded")
        _ = PlanStore.activateProposal(proposal(goal: .general, startDate: PlanMath.toPlanDate(PlanMath.mondayOf(now))), now: now)
        PlanStore.recordCoachDecision("k", accepted: true, now: now + 1)
        PlanStore.recordCoachDecision("k", accepted: false, now: now + 2)
        PlanStore.recordCoachDecision("j", accepted: true, now: now + 3)
        XCTAssertEqual(PlanStore.getCoachDecisions(), [CoachDecision(key: "k", accepted: false, at: now + 2), CoachDecision(key: "j", accepted: true, at: now + 3)])
        XCTAssertEqual(PlanStore.getPlanState().updatedAt, now + 3)
    }

    func testStrengthRecordsUpsertAndSyncClock() {
        PlanStore.saveOneRepMax(exerciseId: "bench-press", weight: 225, source: .tested, date: "2026-02-01", now: now)
        PlanStore.saveOneRepMax(exerciseId: "bench-press", weight: 235, source: .tested, date: "2026-02-03", now: now + 1)
        XCTAssertEqual(PlanStore.getOneRepMax("bench-press")?.weight, 235)
        XCTAssertEqual(PlanStore.getStrengthState().maxes.count, 1)
        PlanStore.saveStrengthGoal("bench-press", targetWeight: 275, now: now + 2)
        PlanStore.saveStrengthGoal("bench-press", targetWeight: 285, now: now + 3)
        XCTAssertEqual(PlanStore.getStrengthGoal("bench-press")?.createdAt, now + 2, "an updated goal keeps its creation date")
        XCTAssertTrue(PlanStore.planStateHasContent(PlanStore.getPlanState()))
        PlanStore.removeStrengthGoal("bench-press"); PlanStore.removeOneRepMax("bench-press")
        XCTAssertFalse(PlanStore.planStateHasContent(PlanStore.getPlanState()))
    }

    func testProfileSaveDoesNotBumpTheDocumentClock() {
        PlanStore.savePlanState(PlanState(version: 1, plans: [], updatedAt: 42))
        PlanStore.saveTrainingProfile(PlanMath.defaultTrainingProfile(), now: now)
        XCTAssertEqual(PlanStore.getPlanState().updatedAt, 42)
        XCTAssertEqual(PlanStore.getTrainingProfile()?.updatedAt, now)
    }
}
