import Foundation

/// Mirrors src/data/loading.ts — how a published plan says to load its main
/// lifts (GZCLP's linear jumps, 5/3/1's percentage wave, …). The rules run the
/// opening weeks and hand over to the coach, or keep the block when the weekly
/// wave is the program. No state is stored: each workout replays the block's
/// sessions. The rules themselves come from Generated/LoadingRulesData.swift;
/// edit them in TypeScript only. Parity fixture `loading`.

/// One set. Its load is `pct` of the reference (the day's weight, or the max) plus `add` lbs.
public struct LoadRow: Codable, Hashable, Sendable {
    public var reps: Int
    /// the top of the set's own range ("4–6"); nil = exactly `reps`
    public var cap: Int?
    /// as many good reps as possible, `reps` at least ("5+")
    public var amrap: Bool?
    public var pct: Double?
    public var add: Double?

    public init(reps: Int, cap: Int? = nil, amrap: Bool? = nil, pct: Double? = nil, add: Double? = nil) {
        self.reps = reps; self.cap = cap; self.amrap = amrap; self.pct = pct; self.add = add
    }
}

/// Field by field: see LoadingRule in loading.ts.
public struct LoadingRule: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Hashable, Sendable { case linear, wave, speed }
    public var kind: Kind
    public var rows: [[LoadRow]]
    /// weeks before the coach takes the lift over; nil = the rule keeps the block
    public var weeks: Int?
    public var step: Double?
    public var start: Double?
    public var bar: Double?
    public var raiseAt: Int?
    public var tm: Double?
    public var raiseAfter: [Int]?
    /// [at least this many reps, lbs], best last
    public var topRaise: [[Double]]?
    public var raiseEach: Bool?
    public var missDrop: Double?
    public var group: String?
}

public struct RelatedLift: Codable, Hashable, Sendable {
    public var from: String
    public var ratio: Double
}

public struct LoadingContext {
    public var snapshot: TrainingSnapshot
    /// every started block, oldest first; the last one is running now
    public var blocks: [TrainingBlock]
    /// the live program: the running block's, with any edits
    public var program: [WorkoutDay]
    public var dayId: Int
    public var now: Double
    public var maxOf: (String) -> OneRepMax?

    public init(snapshot: TrainingSnapshot, blocks: [TrainingBlock], program: [WorkoutDay], dayId: Int, now: Double,
                maxOf: @escaping (String) -> OneRepMax?) {
        self.snapshot = snapshot; self.blocks = blocks; self.program = program; self.dayId = dayId; self.now = now; self.maxOf = maxOf
    }
}

public enum LoadingResult: Hashable, Sendable {
    public enum Handover: String, Codable, Hashable, Sendable { case weeks, missed }
    /// the rule has the lift: these are the sets
    case plan(SetPlan)
    /// the coach has it from here, and why
    case handover(Handover)
}

public enum Loading {
    public static let rules: [String: LoadingRule] = {
        try! JSONDecoder().decode([String: LoadingRule].self, from: Data(LoadingRulesData.rulesJSON.utf8))
    }()
    public static let relatedLifts: [String: RelatedLift] = {
        try! JSONDecoder().decode([String: RelatedLift].self, from: Data(LoadingRulesData.relatedJSON.utf8))
    }()

    static let openingWeeks = 4

    // MARK: Reading a slot

    /// The rule running this slot, or nil when the coach or the lifter does.
    public static func ruleFor(_ slot: Exercise) -> LoadingRule? {
        guard let id = slot.loading, slot.progression != .manual, slot.rangeSource != .user else { return nil }
        return rules[id]
    }

    /// The set scheme for a 0-based block week, before any miss changes it.
    static func rowsAt(_ rule: LoadingRule, _ week: Int) -> [LoadRow] {
        rule.kind == .wave ? rule.rows[week % rule.rows.count] : rule.rows[0]
    }

    static func handedOver(_ rule: LoadingRule, _ week: Int) -> Bool { rule.weeks.map { week >= $0 } ?? false }

    /// The day as it is trained in one week of the block (0-based), planned changes
    /// (`later`) included. A nil week shows everything as the block opened.
    public static func dayForWeek(_ day: WorkoutDay, _ week: Int?) -> WorkoutDay {
        guard let week, week >= 0 else { return day }
        var out = day
        out.exercises = day.exercises.filter { ex in
            if let weeks = ex.weeks, !weeks.contains(week + 1) { return false }
            return ruleFor(ex).map { !rowsAt($0, week).isEmpty } ?? true
        }
        for i in out.exercises.indices {
            if let later = out.exercises[i].later, week + 1 >= later.week {
                out.exercises[i].variation = Variations.styleOf(later.variation)
            }
        }
        return out
    }

    /// The same, with each slot's set count as its rule has it, for counting sets and minutes.
    public static func sizedDayForWeek(_ day: WorkoutDay, _ week: Int?) -> WorkoutDay {
        guard let week, week >= 0 else { return day }
        var out = dayForWeek(day, week)
        for i in out.exercises.indices {
            if let rule = ruleFor(out.exercises[i]), !handedOver(rule, week) { out.exercises[i].sets = rowsAt(rule, week).count }
        }
        return out
    }

    /// How long after the handover the coach still leaves set counts alone: its
    /// 28-day volume is mostly the plan's own sets until then.
    static let settlingWeeks = 2

    /// Should the coach leave this program's set counts alone this week?
    public static func rulesInForce(_ program: [WorkoutDay], _ week: Int?) -> Bool {
        guard let week, week >= 0 else { return false }
        return program.contains { $0.exercises.contains { ex in
            guard let rule = ruleFor(ex) else { return false }
            return week < openingWeeks + settlingWeeks || (rule.kind == .wave && rule.weeks == nil)
        } }
    }

    /// "5 · 3 · 1+ · 5 × 10" — a set scheme in one line; long ones are just counted.
    public static func rowsLabel(_ rows: [LoadRow]) -> String {
        var runs: [(text: String, n: Int)] = []
        for r in rows {
            let text = r.cap.map { "\(r.reps)–\($0)" } ?? "\(r.reps)\(r.amrap == true ? "+" : "")"
            if runs.last?.text == text { runs[runs.count - 1].n += 1 } else { runs.append((text, 1)) }
        }
        if runs.count == 1 { return "\(runs[0].n) × \(runs[0].text)" }
        if runs.count > 4 { return "\(rows.count) sets" }
        return runs.map { $0.n > 1 ? "\($0.n) × \($0.text)" : $0.text }.joined(separator: " · ")
    }

    /// The same for sets already prescribed.
    public static func rowsLabel(_ sets: [PrescribedSet]) -> String {
        rowsLabel(sets.map { LoadRow(reps: Int($0.targetReps ?? 0), cap: $0.repCap.map { Int($0) }, amrap: $0.amrap) })
    }

    /// The scheme a slot opens the block with, for showing a plan before it starts.
    public static func openingLabel(_ slot: Exercise) -> String? {
        ruleFor(slot)?.rows.first { !$0.isEmpty }.map { rowsLabel($0) }
    }

    // MARK: Reading the log

    /// The scheduled block's 0-based week, or nil when none is running its weeks.
    public static func loadingWeek(_ block: TrainingBlock?, _ now: Double) -> Int? {
        guard let block, block.openEnded != true else { return nil }
        let week = PlanMath.blockWeekIndex(block, now)
        return week >= 0 && week < block.phases.count ? week : nil
    }

    struct Done { var ts: Double; var week: Int; var dayId: Int; var rows: [SetLog] }

    static func workRows(_ logs: [SetLog], _ exerciseId: String) -> [SetLog] {
        logs.filter { $0.exerciseId == exerciseId && !Variations.isExtension($0.technique) }.jsSorted { Double($0.setNumber - $1.setNumber) }
    }

    /// This lift's sessions inside one block, oldest first.
    static func sessionsIn(_ ctx: LoadingContext, _ index: Int, _ exerciseId: String) -> [Done] {
        let block = ctx.blocks[index]
        let from = PlanMath.blockAnchor(block)
        let to = index + 1 < ctx.blocks.count ? PlanMath.blockAnchor(ctx.blocks[index + 1]) : Double.infinity
        var out: [Done] = []
        for s in ctx.snapshot.sessions {
            let ts = Analytics.sessionTimestamp(s)
            if ts < from || ts >= to { continue }
            let rows = workRows(ctx.snapshot.setsBySession[s.id ?? -1] ?? [], exerciseId)
            if !rows.isEmpty { out.append(Done(ts: ts, week: PlanMath.blockWeekIndex(block, ts), dayId: s.dayId, rows: rows)) }
        }
        return out.jsSorted { $0.ts - $1.ts }
    }

    static func programOf(_ ctx: LoadingContext, _ index: Int) -> [WorkoutDay] {
        index == ctx.blocks.count - 1 ? ctx.program : ctx.blocks[index].program
    }

    /// The rule id a lift carries on one day of a program.
    static func tagOn(_ program: [WorkoutDay], _ dayId: Int, _ exerciseId: String) -> String? {
        guard let slot = program.first(where: { $0.id == dayId })?.exercises.first(where: { $0.id == exerciseId }) else { return nil }
        return ruleFor(slot) != nil ? slot.loading : nil
    }

    /// Sessions the coach must not read when it prescribes this slot: the same
    /// lift trained under a different dose on another day of the running block.
    public static func otherDose(_ ctx: LoadingContext, _ exerciseId: String) -> (Session) -> Bool {
        let days = ctx.program.filter { $0.exercises.contains { $0.id == exerciseId } }
        guard let block = ctx.blocks.last, days.contains(where: { tagOn(ctx.program, $0.id, exerciseId) != nil }) else { return { _ in false } }
        let from = PlanMath.blockAnchor(block)
        let mine = tagOn(ctx.program, ctx.dayId, exerciseId)
        return { s in
            Analytics.sessionTimestamp(s) >= from && days.contains { $0.id == s.dayId } && tagOn(ctx.program, s.dayId, exerciseId) != mine
        }
    }

    /// The weight most of the sets used (a tie goes to the heavier).
    static func commonWeight(_ weights: [Double]) -> Double {
        var counts: [Double: Int] = [:]
        for w in weights { counts[w, default: 0] += 1 }
        return counts.max { $0.value != $1.value ? $0.value < $1.value : $0.key < $1.key }!.key
    }

    /// Fell short of the reps asked for — the targets are on the logs themselves.
    static func missedReps(_ rows: [SetLog]) -> Bool { rows.contains { s in s.repLow.map { s.reps < Double($0) } ?? false } }

    // MARK: The max a wave runs on

    static let evidenceWeeks = 16.0
    static let chainWeeks = 8.0
    static let weekMs = 7 * 86_400_000.0
    static let underloaded = 0.9

    static func bestE1rm(_ ctx: LoadingContext, _ exerciseId: String, _ from: Double, _ to: Double) -> LoggedMax? {
        var best: LoggedMax?
        for session in ctx.snapshot.sessions {
            let ts = Analytics.sessionTimestamp(session)
            if ts < from || ts >= to { continue }
            for s in ctx.snapshot.setsBySession[session.id ?? -1] ?? [] {
                if s.exerciseId != exerciseId || s.weight <= 0 || s.reps <= 0 || s.reps > Recommendations.e1rmValidReps
                    || !Variations.countsForStrength(s.technique) { continue }
                let e = Analytics.epley1RM(s.weight, s.reps)
                if best == nil || e > best!.e1rm { best = LoggedMax(e1rm: e, weight: s.weight, reps: s.reps, ts: ts) }
            }
        }
        return best
    }

    /// What was known about the lift's 1RM before a moment: the entered max, or a better logged set.
    static func maxBefore(_ ctx: LoadingContext, _ exerciseId: String, _ ts: Double) -> Double? {
        let stored = ctx.maxOf(exerciseId).flatMap { $0.updatedAt < ts ? $0 : nil }
        let since = Swift.min(ts, ctx.now) - evidenceWeeks * weekMs
        if let own = Strength.currentMax(stored, bestE1rm(ctx, exerciseId, since, ts)) { return own.value }
        guard let related = relatedLifts[exerciseId] else { return nil }
        return maxBefore(ctx, related.from, ts).map { $0 * related.ratio }
    }

    /// Replay a block's sessions of one lift up to (not including) a week.
    static func waveState(_ ctx: LoadingContext, _ index: Int, _ exerciseId: String, _ group: String,
                          _ week: Int) -> (max: Double?, missedTwice: Bool) {
        let program = programOf(ctx, index)
        let start = PlanMath.blockAnchor(ctx.blocks[index])
        let inBlock = sessionsIn(ctx, index, exerciseId)
        let groupOf = { (tag: String?) -> String? in tag.map { rules[$0]!.group ?? $0 } }

        // The max the block opened on, and the moment it was settled: sessions
        // up to then set it, so they don't also raise it.
        var opening: Double?
        var settled = start - 1
        let stored = ctx.maxOf(exerciseId)
        if let stored, stored.updatedAt >= start {
            opening = stored.weight
            settled = stored.updatedAt
        } else {
            if index > 0, ctx.blocks[index - 1].openEnded != true {
                let previous = ctx.blocks[index - 1]
                let ended = PlanMath.blockAnchor(previous) + Double(previous.phases.count) * weekMs
                let ran = start - ended < chainWeeks * weekMs
                    && previous.program.contains { groupOf(tagOn(previous.program, $0.id, exerciseId)) == group }
                // The same wave again carries its own max on, unless a new one
                // has been entered since that block.
                if ran && !(stored.map { $0.updatedAt >= ended } ?? false) {
                    opening = waveState(ctx, index - 1, exerciseId, group, previous.phases.count).max
                }
            }
            opening = opening ?? maxBefore(ctx, exerciseId, start)
            if opening == nil {
                // Nothing known: the first session's own sets say what the lifter can do
                for s in inBlock {
                    guard let best = bestE1rm(ctx, exerciseId, s.ts, s.ts + 1) else { continue }
                    opening = JS.round(best.e1rm)
                    settled = s.ts
                    break
                }
            }
        }
        guard var max = opening else { return (nil, false) }

        let tags = program.map { tagOn(program, $0.id, exerciseId) }.filter { groupOf($0) == group }
        let drivenByTopSet = tags.contains { rules[$0!]!.topRaise != nil }
        let cycle = tags.first.flatMap { $0 }.map { rules[$0]! }
        var misses = 0, trained = false, clean = true, missedTwice = false
        for w in 0..<Swift.max(0, week) {
            for s in inBlock where s.week == w && s.ts > settled {
                guard let tag = tagOn(program, s.dayId, exerciseId), groupOf(tag) == group else { continue }
                let own = rules[tag]!
                let base = max * (own.tm ?? 1)
                let planned = rowsAt(own, w).map { loadOf($0, base, exerciseId) }.max() ?? 0
                let top = s.rows.dropFirst().reduce(s.rows[0]) { $1.weight > $0.weight ? $1 : $0 }
                trained = true
                if missedReps(s.rows) || top.weight < planned * underloaded {
                    clean = false
                    misses += 1
                    if let drop = own.missDrop { max *= 1 - drop }
                    else if misses == 2 {
                        missedTwice = true
                        if own.weeks == nil { max *= 0.9; misses = 0 }
                    }
                    continue
                }
                misses = 0
                if let raise = own.topRaise { max += raise.reduce(0) { top.reps >= $1[0] ? $1[1] : $0 } }
                else if own.raiseEach == true && !drivenByTopSet { max += own.step ?? 0 }
            }
            if let cycle, cycle.raiseAfter?.contains(w + 1) == true {
                if trained && clean { max += cycle.step ?? 0 }
                trained = false
                clean = true
            }
        }
        return (max, missedTwice)
    }

    // MARK: The day's sets

    static let plateStep = 5.0
    static let emptyBar = 45.0

    static func roundLoad(_ lbs: Double, _ exerciseId: String) -> Double {
        Swift.max(Catalog.getExerciseMeta(exerciseId).weightType == .barbell ? emptyBar : plateStep, JS.round(lbs / plateStep) * plateStep)
    }
    static func loadOf(_ row: LoadRow, _ base: Double, _ exerciseId: String) -> Double {
        roundLoad(base * (row.pct ?? 1) + (row.add ?? 0), exerciseId)
    }

    static func toSets(_ rows: [LoadRow], _ base: Double?, _ exerciseId: String) -> [PrescribedSet] {
        rows.enumerated().map { i, r in
            PrescribedSet(setNumber: i + 1, weight: base.map { loadOf(r, $0, exerciseId) }, targetReps: Double(r.reps),
                          amrap: r.amrap == true ? true : nil, repCap: r.cap.map(Double.init))
        }
    }

    /// The target a set was logged against, as the rep range to record on it.
    /// Nil for a set beyond the plan, which had no target.
    public static func targetRange(_ plan: SetPlan, _ workingIndex: Int) -> (repLow: Int, repHigh: Int)? {
        guard plan.sets.indices.contains(workingIndex), let reps = plan.sets[workingIndex].targetReps else { return nil }
        return (Int(reps), Int(plan.sets[workingIndex].repCap ?? reps))
    }

    /// What to do on the open-ended set, when there is one.
    static func openSetLine(_ rows: [LoadRow]) -> String {
        guard let i = rows.firstIndex(where: { $0.amrap == true }) else { return "" }
        let ask = "as many good reps as you can and stop with one left."
        return rows.count == 1 ? " Do \(ask)" : " On set \(i + 1), do \(ask)"
    }

    /// Today's sets for a slot that runs on a rule. Nil when it doesn't, when no
    /// scheduled block is running, or in a planned easy week, which the coach
    /// eases off for the rules that don't plan their own.
    public static func loadingPlan(_ ex: Exercise, _ ctx: LoadingContext) -> LoadingResult? {
        let index = ctx.blocks.count - 1
        guard let rule = ruleFor(ex), let week = loadingWeek(ctx.blocks.last, ctx.now) else { return nil }
        if handedOver(rule, week) { return .handover(.weeks) }
        if PlanMath.isEasyPhase(ctx.blocks[index].phases[week]) && (rule.kind == .linear || rule.weeks != nil) { return nil }
        let result: LoadingResult?
        switch rule.kind {
        case .linear:
            result = linearPlan(ex, rule, ctx, sessionsIn(ctx, index, ex.id).filter { tagOn(ctx.program, $0.dayId, ex.id) == ex.loading })
        case .speed: result = speedPlan(ex, rule, ctx)
        case .wave: result = wavePlan(ex, rule, ctx, index, week)
        }
        guard case .plan(var plan)? = result else { return result }
        plan.byRule = true
        return .plan(plan)
    }

    static func linearPlan(_ ex: Exercise, _ rule: LoadingRule, _ ctx: LoadingContext, _ done: [Done]) -> LoadingResult {
        enum Last { case none, up, again, short, missed, restaged }
        let step = rule.step ?? 0
        // The opening weight only; from then on the log decides
        let known = done.isEmpty ? maxBefore(ctx, ex.id, .infinity) : nil
        var weight = known.map { Swift.max(roundLoad($0 * rule.start!, ex.id), rule.bar ?? 0) } ?? rule.bar
        var stage = 0, misses = 0, last = Last.none
        for s in done {
            let rows = rule.rows[stage]
            let worked = Array(s.rows.prefix(rows.count))
            weight = commonWeight(worked.map(\.weight))
            if zip(worked, rows).contains(where: { $0.reps < Double($1.reps) }) {
                misses += 1
                if misses == 2 { return .handover(.missed) }
                last = .missed
                if stage + 1 < rule.rows.count { stage += 1; last = .restaged }
                continue
            }
            if worked.count < rows.count { last = .short; continue }
            misses = 0
            if let raiseAt = rule.raiseAt, worked[worked.count - 1].reps < Double(raiseAt) { last = .again; continue }
            weight = weight! + step
            last = .up
        }
        let rows = rule.rows[stage]
        let by = Units.fmtWeight(step)
        let goal = (rule.raiseAt.map { "It goes up \(by) once the last set reaches \($0) reps." }
            ?? "Get every rep and it goes up \(by) next time.") + openSetLine(rows)
        guard let weight else {
            return .plan(SetPlan(rec: nil, sets: toSets(rows, nil, ex.id), goal: "Pick a weight you could do for 3 more reps than the plan asks. \(goal)"))
        }
        let reason: String
        switch last {
        case .none:
            reason = known.map { "The plan starts light on purpose, at about \(JS.string(JS.round(weight / $0 * 100)))% of your best, so there is room to add weight every time." }
                ?? "The plan starts light on purpose, so there is room to add weight every time."
        case .up: reason = "You got every rep last time, so it goes up \(by)."
        case .again: reason = "Same weight until the last set reaches \(rule.raiseAt!) reps."
        case .short: reason = "Last session stopped before the last set, so this one repeats it."
        case .missed: reason = "You missed reps last time, so this repeats the same weight. Miss again and the coach takes over this lift."
        case .restaged:
            reason = "You missed reps last time, so it's the same weight in shorter sets: \(rowsLabel(rows)). Miss again and the coach takes over this lift."
        }
        let rec = WeightRec(weight: weight, targetReps: nil, direction: last == .up ? .up : .hold, kind: last == .up ? .increase : .hold, reason: reason)
        return .plan(SetPlan(rec: rec, sets: toSets(rows, weight, ex.id), goal: goal))
    }

    static func wavePlan(_ ex: Exercise, _ rule: LoadingRule, _ ctx: LoadingContext, _ index: Int, _ week: Int) -> LoadingResult? {
        let state = waveState(ctx, index, ex.id, rule.group ?? ex.loading!, week)
        if state.missedTwice && rule.weeks != nil { return .handover(.missed) }
        let rows = rowsAt(rule, week)
        if rows.isEmpty { return nil }
        let tm = rule.tm ?? 1
        let open = openSetLine(rows)
        guard let max = state.max else {
            return .plan(SetPlan(rec: nil, sets: toSets(rows, nil, ex.id),
                goal: "These sets run on percentages of your one-rep max. Enter it, or work up by feel today and the coach reads it from your sets.\(open)"))
        }
        let base = max * tm
        let planned = toSets(rows, base, ex.id)
        let top = rows.map { $0.pct ?? 1 }.max()!
        let of = tm < 1
            ? "your training max, \(Units.fmtWeight(JS.round(base))). That is \(JS.string(JS.round(tm * 100)))% of your one-rep max, so the plan has room to climb"
            : "your one-rep max, \(Units.fmtWeight(JS.round(base)))"
        let reason = "Week \(week + 1) works up to \(JS.string(JS.round(top * 1000) / 10))% of \(of)."
        let next = rule.topRaise != nil ? "The reps on your heaviest set decide how much next week goes up."
            : rule.raiseEach == true ? "Get every rep and the weights go up next week."
            : rule.raiseAfter != nil ? "Get the reps every week and the training max goes up \(Units.fmtWeight(rule.step ?? 0)) for the next cycle."
            : "Miss the reps and the coming weeks get a little lighter."
        let rec = WeightRec(weight: JS.max(planned.compactMap(\.weight)), targetReps: nil, direction: .hold, kind: .hold, reason: reason)
        return .plan(SetPlan(rec: rec, sets: planned, goal: next + open))
    }

    /// A heavy day's sets sit near this share of the max, when only the max is known.
    static let heavyDayShare = 0.87

    static func speedPlan(_ ex: Exercise, _ rule: LoadingRule, _ ctx: LoadingContext) -> LoadingResult {
        let rows = rule.rows[0]
        let goal = "Move every rep as fast as you can with clean form. If it slows down, the weight is too heavy. It follows your heavy day up."
        // The last session that wasn't itself speed work, in this block or before it
        let tagAt = { (s: Session) -> String? in
            let ts = Analytics.sessionTimestamp(s)
            guard let i = ctx.blocks.lastIndex(where: { PlanMath.blockAnchor($0) <= ts }) else { return nil }
            return tagOn(programOf(ctx, i), s.dayId, ex.id)
        }
        var heavy: Double?, heavyTs = -Double.infinity
        for s in ctx.snapshot.sessions {
            let ts = Analytics.sessionTimestamp(s)
            let worked = workRows(ctx.snapshot.setsBySession[s.id ?? -1] ?? [], ex.id)
            if worked.isEmpty || ts <= heavyTs || tagAt(s) == ex.loading { continue }
            heavy = commonWeight(worked.map(\.weight))
            heavyTs = ts
        }
        let base: Double? = heavy.map { $0 > 0 ? $0 : nil } ?? ctx.maxOf(ex.id).map { $0.weight * heavyDayShare }
        guard let base else {
            return .plan(SetPlan(rec: nil, sets: toSets(rows, nil, ex.id),
                goal: "Pick a light weight, about two thirds of what you use on your heavy day. \(goal)"))
        }
        let planned = toSets(rows, base, ex.id)
        let rec = WeightRec(weight: planned[0].weight!, targetReps: nil, direction: .hold, kind: .hold,
            reason: "Speed work, at about \(JS.string(JS.round(rows[0].pct! * 100)))% of your heavy-day weight. It is meant to feel light.")
        return .plan(SetPlan(rec: rec, sets: planned, goal: goal))
    }

    // MARK: Reading rule sessions from outside

    /// Sets lighter than this share of the session's heaviest are back-off work.
    static let backOffShare = 0.8

    /// What a rule session says about the lift's working weight: the heavy sets.
    /// Sessions logged under an ordinary range pass through untouched.
    public static func heavySets(_ rows: [LoggedSet]) -> [LoggedSet] {
        guard rows.contains(where: { $0.repLow != nil && $0.repLow == $0.repHigh }) else { return rows }
        let top = JS.max(rows.map(\.weight))
        return top <= 0 ? rows : rows.filter { $0.weight >= top * backOffShare }
    }
}
