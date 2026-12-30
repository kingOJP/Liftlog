import Foundation

// Port of the write side of src/data/planStore.ts: the journey lifecycle.
// Activation is the only place the journey touches the rest of the app — the
// block's program becomes the live program and its start date the week anchor.

extension PlanStore {
    static var store: KeyValueStore { LiftLogEnv.store }

    public static func savePlanState(_ state: PlanState) { store.setJSON(state, StorageKey.plan) }
    public static func clearPlanState() { store.removeItem(StorageKey.plan) }

    // MARK: Training profile

    /// The profile carries its own clock and does NOT bump the document's (audit H4).
    public static func saveTrainingProfile(_ profile: TrainingProfile, now: Double = LiftLogEnv.now()) {
        var state = getPlanState()
        var p = profile; p.updatedAt = now
        state.profile = p
        savePlanState(state)
    }

    /// Raise (or change) the level for one goal; the answers for the others stand.
    /// `profile.experience` follows the main program: it is what a goal nobody asked
    /// about falls back to, and all an older client reads.
    public static func saveExperience(_ goal: Goal, _ level: ExperienceLevel, now: Double = LiftLogEnv.now()) {
        var p = getProfileOrDefault()
        var answers = getExperienceAnswers()
        answers[goal.rawValue] = level
        if goal == getPlannedGoal() { p.experience = level }
        p.experienceByGoal = answers
        saveTrainingProfile(p, now: now)
    }

    // MARK: Strength records (1RMs + goals)

    static func updateStrength(_ mutate: (inout StrengthState) -> Void, now: Double) {
        var state = getPlanState()
        var strength = state.strength ?? Strength.emptyStrengthState()
        mutate(&strength)
        state.strength = strength
        state.updatedAt = now
        savePlanState(state)
    }

    @discardableResult
    public static func saveOneRepMax(exerciseId: String, weight: Double, source: MaxSource, date: String,
                                     now: Double = LiftLogEnv.now()) -> OneRepMax {
        let record = OneRepMax(exerciseId: exerciseId, weight: weight, source: source, date: date, updatedAt: now)
        updateStrength({ $0.maxes = $0.maxes.filter { $0.exerciseId != exerciseId } + [record] }, now: now)
        return record
    }

    public static func removeOneRepMax(_ exerciseId: String, now: Double = LiftLogEnv.now()) {
        updateStrength({ $0.maxes = $0.maxes.filter { $0.exerciseId != exerciseId } }, now: now)
    }

    @discardableResult
    public static func saveStrengthGoal(_ exerciseId: String, targetWeight: Double, now: Double = LiftLogEnv.now()) -> StrengthGoal {
        let goal = StrengthGoal(exerciseId: exerciseId, targetWeight: targetWeight, createdAt: getStrengthGoal(exerciseId)?.createdAt ?? now)
        updateStrength({ $0.goals = $0.goals.filter { $0.exerciseId != exerciseId } + [goal] }, now: now)
        return goal
    }

    public static func removeStrengthGoal(_ exerciseId: String, now: Double = LiftLogEnv.now()) {
        updateStrength({ $0.goals = $0.goals.filter { $0.exerciseId != exerciseId } }, now: now)
    }

    // MARK: Readers the lifecycle needs

    public static func getLatestCompletedBlock() -> TrainingBlock? {
        var best: TrainingBlock?
        for plan in getPlanState().plans {
            for block in plan.blocks where block.status == .completed && block.completedAt != nil {
                if best == nil || block.completedAt! > (best!.completedAt ?? 0) { best = block }
            }
        }
        return best
    }

    public static func getLatestRetrospective() -> BlockRetrospective? {
        var best: (at: Double, retro: BlockRetrospective)?
        for plan in getPlanState().plans {
            for block in plan.blocks where block.status == .completed {
                if let retro = block.retrospective, let at = block.completedAt, best == nil || at > best!.at { best = (at, retro) }
            }
        }
        return best?.retro
    }

    public static func getPendingActivation() -> PendingActivation? { getPlanState().pendingActivation }

    // MARK: Self-healing + anchors

    /// The active block's program IS the live program. If the live program is
    /// empty while the active block still holds workouts, restore it. Never
    /// fires when the live program is non-empty (so it can't undo edits).
    @discardableResult
    public static func reconcileActiveProgram() -> Bool {
        guard let info = getActiveBlockInfo(), !info.block.program.isEmpty else { return false }
        if !ProgramStore.getStoredProgram().isEmpty { return false }
        ProgramStore.saveStoredProgram(info.block.program)
        return true
    }

    /// Keep the device-local week anchor consistent with the synced journey:
    /// an active block anchors at its start; between blocks, at the last end.
    @discardableResult
    public static func ensureWeekAnchor() -> Bool {
        let state = getPlanState()
        let active = state.plans.first { $0.status == .active }?.blocks.first { $0.status == .active }
        var desired: String?
        if let active {
            desired = active.startDate
        } else {
            var lastEnd = 0.0
            for plan in state.plans {
                for block in plan.blocks where block.status == .completed && (block.completedAt ?? 0) > lastEnd {
                    lastEnd = block.completedAt!
                }
            }
            if lastEnd > 0 { desired = PlanMath.toPlanDate(lastEnd) }
        }
        guard let desired, SettingsStore.getProgramStartValue() != desired else { return false }
        SettingsStore.saveProgramStart(desired)
        return true
    }

    // MARK: Lifecycle

    /// Close out the active block with its retrospective. The plan stays active
    /// (it may receive another block) unless `alsoPlan`.
    public static func completeActiveBlock(_ retro: BlockRetrospective?, now: Double = LiftLogEnv.now(), alsoPlan: Bool = false) {
        var state = getPlanState()
        guard let pi = state.plans.firstIndex(where: { $0.status == .active }) else { return }
        let bi = state.plans[pi].blocks.firstIndex { $0.status == .active }
        if let bi {
            state.plans[pi].blocks[bi].status = .completed
            state.plans[pi].blocks[bi].completedAt = now
            state.plans[pi].blocks[bi].completedBy = .user
            if let retro { state.plans[pi].blocks[bi].retrospective = retro }
        }
        if alsoPlan {
            state.plans[pi].status = .completed
            state.plans[pi].completedAt = now
        }
        state.updatedAt = now
        savePlanState(state)
        if bi != nil { SettingsStore.saveProgramStart(PlanMath.toPlanDate(now)) }
    }

    /// Activate an approved proposal: immediately when its start Monday has
    /// arrived, otherwise queued as a pending activation (one rule, one direction).
    @discardableResult
    public static func activateProposal(_ proposal: PlanProposal, outgoingRetro: BlockRetrospective? = nil,
                                        now: Double = LiftLogEnv.now()) -> (started: Bool, plan: TrainingPlan?) {
        var state = getPlanState()
        state.pendingActivation = nil

        var block = TrainingBlock(
            id: PlanMath.generatePlanId(), name: "", focus: proposal.input.goal, startDate: proposal.input.startDate,
            phases: proposal.phases, openEnded: nil, program: proposal.days, intent: proposal.intent,
            progression: proposal.progression, status: .pending, activatedAt: now, completedAt: nil, completedBy: nil,
            replacedBlockId: nil, replacedProgram: nil, experience: proposal.input.experience, templateId: proposal.input.templateId,
            retrospective: nil, coachDecisions: nil)
        if let title = proposal.title, !title.isEmpty { block.title = title; block.titleAt = now }
        let notes = proposal.input.notes.trimmingCharacters(in: .whitespacesAndNewlines)
        let pending = PendingActivation(goal: proposal.input.goal, goalNotes: notes.isEmpty ? nil : notes, block: block, createdAt: now)

        if PlanMath.blockAnchor(block) > now {
            state.pendingActivation = pending
            state.updatedAt = now
            savePlanState(state)
            return (false, nil)
        }
        let plan = commitActivation(&state, pending, outgoingRetro, now)
        return (true, plan)
    }

    /// Commit the pending activation once its start date arrives (or with `force`).
    /// The outgoing block's retrospective is computed from `snapshot` — everything
    /// logged, including the final week the deferral protected.
    @discardableResult
    public static func startPendingActivation(now: Double = LiftLogEnv.now(), force: Bool = false,
                                              snapshot: () throws -> TrainingSnapshot) rethrows -> Bool {
        var state = getPlanState()
        guard var pending = state.pendingActivation else { return false }
        if !force && PlanMath.blockAnchor(pending.block) > now { return false }

        var outgoing: BlockRetrospective?
        if let running = state.plans.first(where: { $0.status == .active })?.blocks.first(where: { $0.status == .active }) {
            let snap = try snapshot()
            if !snap.sessions.isEmpty { outgoing = Retrospective.computeBlockRetrospective(running, snap, now: now) }
        }
        // Started ahead of its date: the block begins today, or it would run
        // with no current phase until that date came round.
        if PlanMath.blockAnchor(pending.block) > now { pending.block.startDate = PlanMath.toPlanDate(now) }
        state.pendingActivation = nil
        _ = commitActivation(&state, pending, outgoing, now)
        return true
    }

    @discardableResult
    public static func cancelPendingActivation(now: Double = LiftLogEnv.now()) -> Bool {
        var state = getPlanState()
        guard state.pendingActivation != nil else { return false }
        state.pendingActivation = nil
        state.updatedAt = now
        savePlanState(state)
        return true
    }

    static func commitActivation(_ state: inout PlanState, _ pending: PendingActivation, _ outgoingRetro: BlockRetrospective?,
                                 _ now: Double) -> TrainingPlan {
        var block = pending.block
        let activeIndex = state.plans.firstIndex { $0.status == .active }

        if let ai = activeIndex, let ri = state.plans[ai].blocks.firstIndex(where: { $0.status == .active }) {
            state.plans[ai].blocks[ri].status = .completed
            state.plans[ai].blocks[ri].completedAt = now
            state.plans[ai].blocks[ri].completedBy = .activation
            if let outgoingRetro { state.plans[ai].blocks[ri].retrospective = outgoingRetro }
            block.replacedBlockId = state.plans[ai].blocks[ri].id
            block.replacedProgram = ProgramStore.getStoredProgram()
        }

        let planIndex: Int
        if let ai = activeIndex, state.plans[ai].goal == pending.goal {
            planIndex = ai
            if let notes = pending.goalNotes { state.plans[ai].goalNotes = notes }
        } else {
            if let ai = activeIndex {
                state.plans[ai].status = .completed
                state.plans[ai].completedAt = now
            }
            state.plans.append(TrainingPlan(id: PlanMath.generatePlanId(), goal: pending.goal, goalNotes: pending.goalNotes,
                                            origin: .planned, status: .active, createdAt: now, completedAt: nil, blocks: []))
            planIndex = state.plans.count - 1
        }

        let seq = state.plans.reduce(0) { $0 + $1.blocks.count } + 1
        block.name = "Block \(seq) · \(PlanMath.goalLabel(pending.goal))"
        block.status = .active
        state.plans[planIndex].blocks.append(block)
        state.updatedAt = now
        savePlanState(state)

        ProgramStore.saveStoredProgram(block.program, now: now)
        SettingsStore.saveProgramStart(block.startDate)
        return state.plans[planIndex]
    }

    /// Name the running main program; "" goes back to the automatic name. Only the title's own clock moves.
    public static func renameActiveBlock(_ title: String, now: Double = LiftLogEnv.now()) {
        var state = getPlanState()
        guard let p = state.plans.firstIndex(where: { $0.status == .active }),
              let b = state.plans[p].blocks.firstIndex(where: { $0.status == .active }) else { return }
        state.plans[p].blocks[b].title = title.trimmingCharacters(in: .whitespacesAndNewlines)
        state.plans[p].blocks[b].titleAt = now
        savePlanState(state)
    }

    // MARK: Undoing a premature activation

    /// The block the active one displaced at activation — only if that
    /// activation is what closed it. A block the user wrapped up deliberately
    /// is never reactivated by the undo path, and nothing is offered while
    /// another block is already queued (the undo would silently overwrite it).
    static func undoableActivation(_ state: PlanState) -> (plan: Int, block: Int)? {
        if state.pendingActivation != nil { return nil }
        guard let active = state.plans.first(where: { $0.status == .active })?.blocks.first(where: { $0.status == .active }),
              active.openEnded != true, let replaced = active.replacedBlockId else { return nil }
        for (pi, plan) in state.plans.enumerated() {
            if let bi = plan.blocks.firstIndex(where: { $0.id == replaced }) {
                let b = plan.blocks[bi]
                return b.status == .completed && b.completedBy == .activation ? (pi, bi) : nil
            }
        }
        return nil
    }

    /// True when a started block can be postponed back to the program that
    /// preceded it — the user activated mid-week and can still finish the week
    /// on their previous workouts.
    public static func canDeferActiveBlock() -> Bool { undoableActivation(getPlanState()) != nil }

    /// Undo a premature activation: restore the live program as it was (edits
    /// included) and reschedule the just-activated block to next Monday as a
    /// pending activation. The faithful inverse of `commitActivation`; nothing
    /// is deleted. Returns false when there is nothing to restore.
    @discardableResult
    public static func deferActiveBlockToNextWeek(now: Double = LiftLogEnv.now()) -> Bool {
        var state = getPlanState()
        guard let ai = state.plans.firstIndex(where: { $0.status == .active }),
              let abi = state.plans[ai].blocks.firstIndex(where: { $0.status == .active }),
              state.plans[ai].blocks[abi].openEnded != true,
              let prev = undoableActivation(state) else { return false }

        var activeBlock = state.plans[ai].blocks[abi]
        let activePlanId = state.plans[ai].id
        let goalNotes = state.plans[ai].goalNotes
        let prevPlanId = state.plans[prev.plan].id
        let prevStart = state.plans[prev.plan].blocks[prev.block].startDate
        let restoreProgram = activeBlock.replacedProgram ?? state.plans[prev.plan].blocks[prev.block].program

        // Reactivate the previous block (and its plan, if a goal transition had completed
        // it) — clearing the retrospective that activation auto-generated.
        state.plans[prev.plan].blocks[prev.block].status = .active
        state.plans[prev.plan].blocks[prev.block].completedAt = nil
        state.plans[prev.plan].blocks[prev.block].completedBy = nil
        state.plans[prev.plan].blocks[prev.block].retrospective = nil
        state.plans[prev.plan].status = .active
        state.plans[prev.plan].completedAt = nil

        // Pull the just-activated block out of its plan; drop a now-empty plan that
        // activation had freshly created for a goal transition.
        state.plans[ai].blocks.remove(at: abi)
        if activePlanId != prevPlanId, state.plans[ai].blocks.isEmpty { state.plans.remove(at: ai) }

        // Queue it for next Monday instead.
        activeBlock.status = .pending
        activeBlock.startDate = PlanMath.nextMonday(now)
        activeBlock.replacedBlockId = nil
        activeBlock.replacedProgram = nil
        state.pendingActivation = PendingActivation(goal: activeBlock.focus, goalNotes: (goalNotes?.isEmpty ?? true) ? nil : goalNotes,
                                                    block: activeBlock, createdAt: now)

        ProgramStore.saveStoredProgram(restoreProgram, now: now)
        SettingsStore.saveProgramStart(prevStart)

        state.updatedAt = now
        savePlanState(state)
        return true
    }

    // MARK: Migration of pre-journey training

    /// Wrap a program + history that predate the journey in a "Foundation" plan
    /// with one open-ended block. Returns true when it migrated.
    @discardableResult
    public static func ensureJourneyMigrated(snapshot: () throws -> TrainingSnapshot, now: Double = LiftLogEnv.now()) rethrows -> Bool {
        var state = getPlanState()
        if !state.plans.isEmpty { return false }
        let snap = try snapshot()
        if snap.sessions.isEmpty { return false }

        let oldest = snap.sessions.map { $0.completedAt ?? $0.startedAt }.min()!
        let configured = SettingsStore.getProgramStartValue()
        let configuredTs = SettingsStore.parseLocalDate(configured) ?? .infinity
        let startDate = oldest < configuredTs ? PlanMath.toPlanDate(oldest) : configured

        let block = TrainingBlock(
            id: PlanMath.generatePlanId(), name: "Foundation training", focus: .general, startDate: startDate, phases: [],
            openEnded: true, program: ProgramStore.getStoredProgram(),
            intent: "Your training from before the journey existed — it now counts as your foundation block, and everything you logged feeds the first planned block.",
            progression: "Double progression with reactive deloads, exactly as you've been training.",
            status: .active, activatedAt: now, completedAt: nil, completedBy: nil, replacedBlockId: nil, replacedProgram: nil,
            experience: nil, retrospective: nil, coachDecisions: nil)
        let plan = TrainingPlan(id: PlanMath.generatePlanId(), goal: .general, goalNotes: nil, origin: .migrated, status: .active,
                                createdAt: now, completedAt: nil, blocks: [block])
        state.plans = [plan]
        state.updatedAt = now
        savePlanState(state)
        return true
    }

    // MARK: Coach decisions (the in-block coach's memory, stored on the active block)

    public static func getCoachDecisions() -> [CoachDecision] { getActiveBlockInfo()?.block.coachDecisions ?? [] }

    public static func recordCoachDecision(_ key: String, accepted: Bool, now: Double = LiftLogEnv.now()) {
        var state = getPlanState()
        guard let pi = state.plans.firstIndex(where: { $0.status == .active }),
              let bi = state.plans[pi].blocks.firstIndex(where: { $0.status == .active }) else { return }
        var decisions = (state.plans[pi].blocks[bi].coachDecisions ?? []).filter { $0.key != key }
        decisions.append(CoachDecision(key: key, accepted: accepted, at: now))
        state.plans[pi].blocks[bi].coachDecisions = decisions
        state.updatedAt = now
        savePlanState(state)
    }
}
