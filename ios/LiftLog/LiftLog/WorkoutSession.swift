import Foundation
import Observation
import LiftLogCore

/// One row of the in-progress log (WorkoutView.tsx `SetEntry`).
struct SetEntry: Hashable {
    var weight: Double
    var reps: Double
    var warmup = false
    var technique: SetTechnique?
    var grip: Grip?
    /// One side at a time (single arm / single leg); nil = both sides.
    var limb: Limb?
    /// When the set was logged (epoch ms) — stamped by `WorkoutSession.logSet`, never by the card.
    var at: Double?
    /// The set's own target, when a published plan's loading rule set one.
    var repLow: Int?
    var repHigh: Int?

    var variation: SetVariation { SetVariation(technique: technique, grip: grip, limb: limb) }
    var isExtension: Bool { Variations.isExtension(technique) }
    /// A numbered working set — warm-ups and extension rows never count toward the plan.
    var isWorking: Bool { !warmup && !isExtension }

    var draft: DraftSet { DraftSet(weight: weight, reps: reps, warmup: warmup, technique: technique, grip: grip, limb: limb, at: at,
                                       repLow: repLow, repHigh: repHigh) }
    init(weight: Double, reps: Double, warmup: Bool = false, technique: SetTechnique? = nil, grip: Grip? = nil,
         limb: Limb? = nil, at: Double? = nil, repLow: Int? = nil, repHigh: Int? = nil) {
        self.weight = weight; self.reps = reps; self.warmup = warmup; self.technique = technique; self.grip = grip
        self.limb = limb; self.at = at; self.repLow = repLow; self.repHigh = repHigh
    }
    init(_ d: DraftSet) {
        self.init(weight: d.weight, reps: d.reps, warmup: d.warmup == true, technique: d.technique, grip: d.grip, limb: d.limb, at: d.at,
                  repLow: d.repLow, repHigh: d.repHigh)
    }
    init(_ s: SetLog) {
        self.init(weight: s.weight, reps: s.reps, warmup: s.warmup == true, technique: s.technique, grip: s.grip, limb: s.limb, at: s.at,
                  repLow: s.repLow, repHigh: s.repHigh)
    }
}

/// Per-exercise coaching context (WorkoutView.tsx `contextForExercise`).
struct ExerciseContext {
    var plan: SetPlan
    var last: ExerciseSession?
    var history: [ExerciseSession]
    var oneRepMax: Double?
    var variation: SetVariation
    var regression: ReplacementSuggestion?
}

/// The state of one open workout — the native WorkoutView.tsx. The day and
/// program are FROZEN for its lifetime; every set change is written to the
/// draft slot synchronously, so an app kill loses nothing; Finish writes the
/// session and its sets in one SQLite transaction.
@MainActor
@Observable
final class WorkoutSession {
    let day: WorkoutDay
    let program: [WorkoutDay]
    let origin: DraftOrigin
    let existingSessionId: Int?
    var isEditMode: Bool { existingSessionId != nil }
    /// The program beside the main one this day belongs to. It answers to that program: the
    /// block's phases, weeks, loading rules and coach adjustments aren't about it.
    let side: SideProgram?
    let phase: PhaseKind?
    let goal: Goal
    /// The block week, and the day as it is trained in it (a plan can alternate lifts).
    let week: Int?
    let thisWeek: WorkoutDay

    private(set) var effectiveDay: WorkoutDay
    private(set) var added: [Exercise] = []
    private(set) var sets: [String: [SetEntry]] = [:]
    private(set) var order: [String] = []
    var activeId: String?
    var note = ""
    private(set) var sessionStart: Double
    private var lastSetAt: Double?
    private(set) var snapshot: TrainingSnapshot?
    private(set) var contexts: [String: ExerciseContext] = [:]
    private(set) var planChanges: [PlanChange] = []
    private(set) var coachDecisions: [CoachDecision]
    var planDismissed = false
    /// A draft for a DIFFERENT day holds logged sets: hold everything until the user decides.
    private(set) var conflict: DraftSession?
    private(set) var restoredDraft = false
    private(set) var restRunId = 0
    private(set) var finishing = false
    private(set) var saveError: String?
    /// Edit mode: the stored completedAt and the editable date.
    private(set) var originalCompletedAt: Double?
    var editDate: Date = Date()
    private(set) var loaded = false
    private var suppressDraft = false

    init(route: WorkoutRoute) {
        day = route.day
        program = ProgramStore.getStoredProgram()
        origin = route.origin
        existingSessionId = route.existingSessionId
        let side = SidePrograms.of(route.day.id)
        self.side = side
        let blockWeek = route.existingSessionId == nil && side == nil && route.origin == .program ? PlanStore.getActiveWeek() : nil
        week = blockWeek
        let trained = Loading.dayForWeek(route.day, blockWeek)
        thisWeek = trained
        effectiveDay = trained
        phase = route.existingSessionId == nil && side == nil ? PlanStore.getActivePhase() : nil
        goal = side?.goal ?? PlanStore.getTrainingGoal()
        coachDecisions = route.existingSessionId == nil ? PlanStore.getCoachDecisions() : []
        sessionStart = LiftLogEnv.now()

        if existingSessionId == nil {
            conflict = DraftStore.conflicting(dayId: day.id)
            if conflict == nil, let draft = DraftStore.resumable(dayId: day.id) {
                sets = draft.sets.mapValues { $0.map(SetEntry.init) }
                order = draft.order ?? []
                sessionStart = draft.startedAt
                note = draft.note ?? ""
                if let a = draft.added { added = a } else {
                    let dayIds = Set(day.exercises.map(\.id))
                    added = draft.sets.keys.filter { !dayIds.contains($0) }.map { Self.exerciseFromId($0, nil) }
                }
                restoredDraft = DraftStore.hasSets(draft)
            }
        }
        activeId = (thisWeek.exercises.first { workingCount($0.id) < $0.sets } ?? thisWeek.exercises.first)?.id
    }

    var allExercises: [Exercise] { effectiveDay.exercises + added }
    var totalSets: Int { sets.values.reduce(0) { $0 + $1.count } }
    func entries(_ id: String) -> [SetEntry] { sets[id] ?? [] }
    func workingCount(_ id: String) -> Int { entries(id).filter(\.isWorking).count }
    var openChanges: [PlanChange] { planChanges.filter { c in !coachDecisions.contains { $0.key == c.key } } }

    static func exerciseFromId(_ id: String, _ snap: TrainingSnapshot?) -> Exercise {
        let name = ProgramStore.getExerciseLibrary().first { $0.id == id }?.name ?? ProgramStore.getExerciseName(id)
        return Prescribe.slotFor(id, name, PrescribeOptions(snapshot: snap))
    }

    // MARK: Loading

    func load(store: LiftLogStore?) {
        guard !loaded else { return }
        loaded = true
        if let existingSessionId, let store {
            if let s = try? store.session(id: existingSessionId) {
                originalCompletedAt = s.completedAt ?? s.startedAt
                editDate = Fmt.date(originalCompletedAt!)
                note = s.note ?? ""
            }
            let logs = (try? store.sets(forSession: existingSessionId)) ?? []
            var grouped: [String: [SetEntry]] = [:]
            var seen: [String] = []
            for l in logs {
                if grouped[l.exerciseId] == nil { seen.append(l.exerciseId) }
                grouped[l.exerciseId, default: []].append(SetEntry(l))
            }
            sets = grouped
            order = seen
            let dayIds = Set(day.exercises.map(\.id))
            added = seen.filter { !dayIds.contains($0) }.map { Self.exerciseFromId($0, nil) }
            activeId = nil
            // Editing history ignores the live coach; the plan rows aren't shown.
            return
        }
        let snap = (try? store?.loadSnapshot()) ?? Analytics.buildSnapshot([], [])
        snapshot = snap
        recomputePlan()
        saveDraft()
    }

    private func recomputePlan() {
        guard let snap = snapshot else { return }
        if side != nil { recomputeContexts(); return }
        let plan = Coach.computeProgramPlan(program, snap, phase: phase, goal: goal, phaseOf: PlanStore.getPhaseResolver(),
                                            experience: PlanStore.getExperience(), decisions: coachDecisions,
                                            rulesRun: Loading.rulesInForce(program, PlanStore.getActiveWeek()), gear: PlanStore.getGear(),
                                            lifting: PlanStore.getLiftingExperience())
        effectiveDay = Dosage.applyPhaseRanges(Coach.applyPlanToDay(thisWeek, plan), goal, phase)
        planChanges = plan.days[day.id]?.changes ?? []
        recomputeContexts()
    }

    private func recomputeContexts() {
        guard let snap = snapshot else { return }
        let positions = Progress.snapshotPositions(snap)
        let experience = PlanStore.getExperience(side)
        let resolver: PlanMath.PhaseResolver? = side == nil ? PlanStore.getPhaseResolver() : nil
        let present = Set(allExercises.map(\.id))
        let loading = week == nil ? nil : PlanStore.getLoadingContext(snap, program, dayId: day.id)
        let followed = PlanStore.getFollowedPrograms(program)
        var out: [String: ExerciseContext] = [:]
        for ex in allExercises {
            let depth = Recommendations.historyDepthFor(experience)
            // The log as this workout's own program sees it
            let log = SessionHistory.programSnapshot(snap, ex.id, side)
            var loading = loading
            loading?.snapshot = log
            let variation = SessionHistory.expectedVariation(ex, log, followed)
            let weightType = Catalog.getExerciseMeta(ex.id).weightType
            let h = SessionHistory.exerciseHistory(log, ex.id, depth, positions, variation, weightType: weightType,
                                                   skip: loading.map { Loading.otherDose($0, ex.id) })
            let max = PlanStore.getOneRepMax(ex.id)
            let ctx = PrescriptionContext(
                weightType: weightType, phase: phase, goal: goal, experience: experience, unit: Catalog.unitFor(ex.id),
                oneRepMax: max.map { OneRepMaxInput(weight: $0.weight, updatedAt: $0.updatedAt) }, phaseOf: resolver,
                scheme: Dosage.topSetScheme(ex, goal, experience, weightType) ? .topSet : .straight)
            // A published plan's own loading comes first; the coach has everything
            // else, and the lift itself once the plan hands it over.
            let ruled = loading.flatMap { Loading.loadingPlan(ex, $0) }
            if case .plan(let own)? = ruled {
                out[ex.id] = ExerciseContext(plan: own, last: h.shaded ? nil : h.history.first, history: h.history, oneRepMax: max?.weight, variation: variation)
                continue
            }
            let heavy = h.history.map { s in var s = s; s.sets = Loading.heavySets(s.sets); return s }
            var plan = Recommendations.buildSetPlan(heavy, ex, ctx)
            if case .handover(let why)? = ruled {
                plan.goal = (why == .weeks ? "The plan's opening weeks are done, so the coach sets this lift now. "
                    : "You missed reps twice in a row, so the coach sets this lift now. ") + plan.goal
            }
            if h.shaded {
                plan.goal = "First time logging it this way (\(Variations.variationLabel(variation) ?? "variation")) — the load is a light starting point from your usual sets. Pick the weight that fits; next time is built on what you do today. \(plan.goal)"
            } else if h.borrowed {
                plan.goal = "First time logging it this way (\(Variations.variationLabel(variation) ?? "variation")) — the load comes from your other sets, so expect fewer reps. \(plan.goal)"
            }
            // The first time a plan asks for a variation, say what it means
            if h.borrowed || h.history.isEmpty, let howTo = Variations.variationHowTo(ex.variation) { plan.goal = "\(howTo) \(plan.goal)" }
            // The plan's own mid-block change, met for the first time
            if h.borrowed, let later = ex.later, Variations.sameVariation(ex.variation, later.variation) {
                plan.goal = "Your plan changes how you do this one from week \(later.week). \(plan.goal)"
            }
            var regression: ReplacementSuggestion?
            if Recommendations.needsRegression(h.history, ex),
               let best = Substitution.suggestReplacements(ex, effectiveDay, snap, limit: 1, now: sessionStart, goal: goal, regression: true, gear: PlanStore.getGear(side)).first,
               !present.contains(best.exercise.id) {
                regression = best
            }
            // A shaded history is a computed starting point, never the "Last time" line.
            out[ex.id] = ExerciseContext(plan: plan, last: h.shaded ? nil : h.history.first, history: h.history, oneRepMax: max?.weight,
                                         variation: variation, regression: regression)
        }
        contexts = out
    }

    // MARK: Draft

    private func saveDraft() {
        guard !isEditMode, conflict == nil, !suppressDraft else { return }
        DraftStore.save(DraftSession(dayId: day.id, startedAt: sessionStart, savedAt: LiftLogEnv.now(),
                                     sets: sets.mapValues { $0.map(\.draft) }, order: order, day: day, origin: origin,
                                     added: added, note: note.isEmpty ? nil : note))
    }

    func noteChanged() { saveDraft() }

    func discardConflictAndStart() {
        DraftStore.clear()
        conflict = nil
        saveDraft()
    }

    /// Back → "Discard": the draft goes with the screen. Explicit, user-initiated only.
    func discardAndLeave() {
        suppressDraft = true
        DraftStore.clear()
    }

    func discardRestoredDraft() {
        DraftStore.clear()
        sets = [:]; order = []
        sessionStart = LiftLogEnv.now()
        restoredDraft = false
        activeId = day.exercises.first?.id
        saveDraft()
    }

    // MARK: Logging

    func logSet(_ id: String, _ entry: SetEntry) {
        if !order.contains(id) { order.append(id) }
        // Stamp the moment of logging (rest intervals and pacing can only be captured now).
        // A set added while editing a past session has no known time, so it carries none.
        var entry = entry
        let now = LiftLogEnv.now()
        if !isEditMode {
            entry.at = now
            // Under a plan's own loading each set has its own target, recorded with it.
            if entry.isWorking, let plan = contexts[id]?.plan, plan.byRule == true, let target = Loading.targetRange(plan, workingCount(id)) {
                entry.repLow = target.repLow; entry.repHigh = target.repHigh
            }
        }
        sets[id, default: []].append(entry)
        lastSetAt = now
        if !isEditMode && !entry.warmup { restRunId += 1 }
        if entry.isWorking, let plan = contexts[id]?.plan, workingCount(id) >= plan.sets.count { advance(from: id) }
        saveDraft()
    }

    /// Open the next exercise (after this one, wrapping) that still has prescribed sets.
    private func advance(from id: String) {
        let ids = allExercises.map(\.id)
        guard let from = ids.firstIndex(of: id) else { return }
        let rotated = Array(ids[(from + 1)...]) + Array(ids[..<from])
        if let next = rotated.first(where: { nid in
            guard let plan = contexts[nid]?.plan else { return false }
            return workingCount(nid) < plan.sets.count
        }) { activeId = next }
    }

    func editSet(_ id: String, _ index: Int, _ entry: SetEntry) {
        guard var list = sets[id], list.indices.contains(index) else { return }
        // Correcting a set's numbers doesn't change when it was done.
        var entry = entry
        entry.at = list[index].at
        entry.repLow = list[index].repLow; entry.repHigh = list[index].repHigh
        list[index] = entry
        sets[id] = list
        lastSetAt = LiftLogEnv.now()
        saveDraft()
    }

    func deleteSet(_ id: String, _ index: Int) {
        guard var list = sets[id], list.indices.contains(index) else { return }
        list.remove(at: index)
        sets[id] = list
        saveDraft()
    }

    func addExercise(_ ex: Exercise) {
        guard !allExercises.contains(where: { $0.id == ex.id }) else { return }
        added.append(ex)
        activeId = ex.id
        recomputeContexts()
        saveDraft()
    }

    func removeAdded(_ id: String) {
        added.removeAll { $0.id == id }
        sets[id] = nil
        order.removeAll { $0 == id }
        if activeId == id { activeId = nil }
        recomputeContexts()
        saveDraft()
    }

    func decideCoachChange(_ key: String, accepted: Bool) {
        PlanStore.recordCoachDecision(key, accepted: accepted)
        coachDecisions = PlanStore.getCoachDecisions()
        recomputePlan()
    }

    func dismissRest() { restRunId = 0 }

    // MARK: Finish

    /// Writes the workout. Returns false (and sets `saveError`) when the save
    /// failed — the sets and the draft are kept so nothing is lost.
    func finish(store: LiftLogStore?) -> Bool {
        guard !finishing else { return false }
        finishing = true; saveError = nil
        defer { finishing = false }
        guard let store else { saveError = "The local database isn't available"; return false }

        var inputs: [SetInput] = []
        let slots = Dictionary(allExercises.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let ids = order.filter { sets[$0] != nil } + sets.keys.filter { !order.contains($0) }.sorted()
        for id in ids {
            let list = sets[id] ?? []
            let orderIdx = order.firstIndex(of: id)
            let slot = slots[id]
            let slotRange: (Int, Int)? = (slot?.repLow).flatMap { lo in (slot?.repHigh).map { (lo, $0) } }
            let byRule = contexts[id]?.plan.byRule == true
            for (i, s) in list.enumerated() {
                let own: (Int, Int)? = s.repLow.flatMap { lo in s.repHigh.map { (lo, $0) } }
                let range = own ?? (byRule ? nil : slotRange)
                inputs.append(SetInput(exerciseId: id, setNumber: i + 1, weight: s.weight, reps: s.reps, order: orderIdx,
                                       warmup: s.warmup ? true : nil, repLow: range?.0, repHigh: range?.1,
                                       technique: s.technique, grip: s.grip, limb: s.limb, at: s.at))
            }
        }
        do {
            if let existingSessionId {
                var redate: (completedAt: Double, weekNumber: Int)?
                if let original = originalCompletedAt {
                    // Keep the session's clock time; only the calendar day moves.
                    let cal = Calendar.current
                    let orig = Fmt.date(original)
                    let comps = cal.dateComponents([.year, .month, .day], from: editDate)
                    let time = cal.dateComponents([.hour, .minute, .second, .nanosecond], from: orig)
                    var merged = DateComponents()
                    merged.year = comps.year; merged.month = comps.month; merged.day = comps.day
                    merged.hour = time.hour; merged.minute = time.minute; merged.second = time.second; merged.nanosecond = time.nanosecond
                    if let d = cal.date(from: merged) {
                        let ts = (d.timeIntervalSince1970 * 1000).rounded(.down)
                        if ts != original { redate = (ts, ProgramMath.getWeekNumberForDate(ts)) }
                    }
                }
                try store.rewriteSessionSets(sessionId: existingSessionId, sets: inputs, redate: redate, note: .some(note))
            } else {
                let completedAt = max(lastSetAt ?? LiftLogEnv.now(), sessionStart)
                try store.saveWorkout(dayId: day.id, weekNumber: ProgramMath.getWeekNumber(), startedAt: sessionStart,
                                      completedAt: completedAt, sets: inputs, note: note)
                suppressDraft = true
                DraftStore.clear()
            }
            return true
        } catch {
            saveError = "\(error)"
            return false
        }
    }
}
