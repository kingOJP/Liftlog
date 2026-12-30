import Foundation

// Port of the read side of src/data/planStore.ts (the journey document).

public enum PlanStore {
    public static func emptyState() -> PlanState { PlanState(version: 1, plans: [], updatedAt: 0) }

    public static func getPlanState() -> PlanState {
        guard let s = LiftLogEnv.store.getJSON(PlanState.self, StorageKey.plan), s.version == 1 else { return emptyState() }
        return s
    }

    public static func planStateHasContent(_ s: PlanState) -> Bool {
        !s.plans.isEmpty || s.profile != nil || !(s.sidePrograms ?? []).isEmpty || (s.strength.map { !$0.maxes.isEmpty || !$0.goals.isEmpty } ?? false)
    }

    public static func getTrainingProfile() -> TrainingProfile? { getPlanState().profile }
    public static func getProfileOrDefault() -> TrainingProfile { getPlanState().profile ?? PlanMath.defaultTrainingProfile() }
    /// The athlete's level for the goal being trained. Every engine that needs a level reads this one.
    /// A workout from a program beside the main one answers to that program's goal.
    public static func getExperience(_ side: SideProgram? = nil) -> ExperienceLevel {
        PlanMath.experienceFor(getProfileOrDefault(), side?.goal ?? getPlannedGoal())
    }
    /// The goals being trained now that the athlete chose: the main program's, then that of the
    /// one beside it. A program built by hand has none.
    public static func getTrainedGoals() -> [Goal] {
        (getPlannedGoal().map { [$0] } ?? []) + SidePrograms.running().filter { SidePrograms.kind($0) != nil }.map(\.goal)
    }
    /// What they answered for every goal so far, by Goal.rawValue.
    public static func getExperienceAnswers() -> [String: ExperienceLevel] {
        PlanMath.experienceAnswers(getTrainingProfile(), getTrainedGoals())
    }
    /// Their best level at any lifting goal, for judging which gym lifts suit them (Catalog.withinLevel).
    public static func getLiftingExperience() -> ExperienceLevel? { PlanMath.liftingExperience(getExperienceAnswers()) }
    public static func hasOnboarded() -> Bool { getPlanState().profile != nil }

    public static func getStrengthState() -> StrengthState { getPlanState().strength ?? StrengthState(maxes: [], goals: []) }
    public static func getOneRepMax(_ id: String) -> OneRepMax? { getStrengthState().maxes.first { $0.exerciseId == id } }
    public static func getStrengthGoal(_ id: String) -> StrengthGoal? { getStrengthState().goals.first { $0.exerciseId == id } }

    public static func getActivePlan() -> TrainingPlan? { getPlanState().plans.first { $0.status == .active } }
    public static func getActiveBlockInfo() -> (plan: TrainingPlan, block: TrainingBlock)? {
        guard let plan = getActivePlan(), let block = plan.blocks.first(where: { $0.status == .active }) else { return nil }
        return (plan, block)
    }
    public static func getActivePhase(_ now: Double = LiftLogEnv.now()) -> PhaseKind? {
        getActiveBlockInfo().flatMap { PlanMath.currentPhase($0.block, now) }
    }
    /// What a published plan's loading rules replay (Loading): every block that
    /// has started, the running one last. Nil when no scheduled block runs.
    public static func getLoadingContext(_ snapshot: TrainingSnapshot, _ program: [WorkoutDay], dayId: Int,
                                         now: Double = LiftLogEnv.now()) -> LoadingContext? {
        guard let active = getActiveBlockInfo()?.block, active.openEnded != true else { return nil }
        let start = PlanMath.blockAnchor(active)
        let earlier = getPlanState().plans.flatMap(\.blocks)
            .filter { $0.status == .completed && PlanMath.blockAnchor($0) < start }
            .jsSorted { PlanMath.blockAnchor($0) - PlanMath.blockAnchor($1) }
        return LoadingContext(snapshot: snapshot, blocks: earlier + [active], program: program, dayId: dayId, now: now, maxOf: getOneRepMax)
    }
    /// The live program, every program the journey has run and those beside it, for telling a plan's way of doing a lift from a habit.
    public static func getFollowedPrograms(_ program: [WorkoutDay]) -> [[WorkoutDay]] {
        [program] + getPlanState().plans.flatMap(\.blocks).filter { $0.status != .pending }.map(\.program) + SidePrograms.all().map(\.days)
    }
    /// The running block's 0-based week, or nil when no scheduled block is running.
    public static func getActiveWeek(_ now: Double = LiftLogEnv.now()) -> Int? { Loading.loadingWeek(getActiveBlockInfo()?.block, now) }
    /// The published plan behind the running block, or the last one finished.
    public static func getLatestTemplateId() -> String? { (getActiveBlockInfo()?.block ?? getLatestCompletedBlock())?.templateId }

    /// What the coach may suggest training with: their equipment, inside the plan they are running.
    /// A workout from a program beside the main one answers to that program's plan and equipment, not the block's.
    public static func getGear(_ side: SideProgram? = nil) -> Gear {
        let templateId = side.map(\.templateId) ?? getActiveBlockInfo()?.block.templateId
        return Gear(access: side?.equipment ?? getProfileOrDefault().equipment, only: PlanTemplates.template(templateId)?.only)
    }

    public static func getPhaseResolver() -> PlanMath.PhaseResolver { PlanMath.phaseResolverFor(getPlanState().plans) }

    public static func planHasChosenGoal(_ plan: TrainingPlan) -> Bool {
        plan.origin == .planned || plan.blocks.contains { $0.openEnded != true }
    }
    public static func getPlannedGoal() -> Goal? {
        let s = getPlanState()
        if let active = s.plans.first(where: { $0.status == .active }), planHasChosenGoal(active) { return active.goal }
        return s.pendingActivation?.goal
    }
    public static func getTrainingGoal() -> Goal { getPlannedGoal() ?? .general }

    // MARK: The main program and the one beside it: two at most, never two of the same kind

    /// A queued block already counts as the main program: a second one has to go with it too.
    public static func mainProgramKind() -> ProgramKind {
        PlanMath.programKind(getPlanState().pendingActivation?.goal ?? getPlannedGoal() ?? .general)
    }

    /// Why a stopped program can't be started again right now, or nil when it can.
    public static func restartBlocker(_ p: SideProgram) -> String? {
        if let running = SidePrograms.running().first(where: { $0.id != p.id }) {
            return "Two programs is the most you can run. Stop \(running.name) to start this one again."
        }
        return SidePrograms.kind(p) == mainProgramKind()
            ? "Your main program does the same kind of work as this one now, so they can't run together."
            : nil
    }
}
