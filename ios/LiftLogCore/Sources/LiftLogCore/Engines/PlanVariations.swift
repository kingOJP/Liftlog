import Foundation

// Port of src/data/planVariations.ts — where a training block changes HOW an
// exercise is done instead of which one: another grip on a lift's second day of
// the week, and from halfway a new way of doing one or two smaller exercises.
// The reasoning and the research behind the amounts are in the TypeScript file.

public enum PlanVariations {
    /// Another grip for the second day of the week a lift is trained.
    static let secondDay: [MovementPattern: SetVariation] = [
        .pullDown: SetVariation(grip: .close), .pullUp: SetVariation(grip: .neutral),
        .row: SetVariation(grip: .wide), .curl: SetVariation(grip: .close),
    ]

    /// One side at a time, best first. Only where both sides share the load.
    static let oneSidePatterns: [MovementPattern] = [
        .legExtension, .legCurl, .tricepExtension, .lateralRaise, .curl, .reverseFly, .fly, .legPress,
    ]

    /// Another grip or rep style, best first.
    static let anotherWayTable: [(MovementPattern, SetVariation)] = [
        (.pullDown, SetVariation(grip: .close)),
        (.row, SetVariation(grip: .wide)),
        (.pullUp, SetVariation(grip: .neutral)),
        (.calfRaise, SetVariation(technique: .paused)),
        (.curl, SetVariation(grip: .close)),
        (.curl, SetVariation(technique: .tempo)),
        (.tricepExtension, SetVariation(technique: .tempo)),
        (.crunch, SetVariation(technique: .tempo)),
        (.hipThrust, SetVariation(technique: .paused)),
        (.hipHinge, SetVariation(technique: .tempo)),
        (.row, SetVariation(technique: .paused)),
        (.lunge, SetVariation(technique: .paused)),
        (.squat, SetVariation(technique: .paused)),
        (.horizontalPress, SetVariation(technique: .paused)),
        (.verticalPress, SetVariation(technique: .paused)),
        (.fly, SetVariation(technique: .paused)),
        (.lateralRaise, SetVariation(technique: .tempo)),
    ]

    static let minHardWeeks = 4

    /// The part of a variation this exercise can actually be done with.
    public static func offered(_ id: String, _ name: String, _ v: SetVariation) -> SetVariation {
        let o = Variations.options(for: id, name: name)
        return SetVariation(technique: v.technique.flatMap { Variations.isRepStyle($0) && o.techniques.contains($0) ? $0 : nil },
                            grip: v.grip.flatMap { o.grips.contains($0) ? $0 : nil },
                            limb: v.limb.flatMap { o.limbs.contains($0) ? $0 : nil })
    }

    /// The block week (1-based) the planned changes start: the second half of the hard
    /// weeks. Nil when the block is too short, or when that would be the peak week.
    public static func changeWeek(_ phases: [PhaseKind]) -> Int? {
        let hard = phases.indices.filter { !PlanMath.isEasyPhase(phases[$0]) }
        if hard.count < minHardWeeks { return nil }
        let w = hard[(hard.count + 1) / 2]
        return phases[w] == .peak ? nil : w + 1
    }

    static func patternOf(_ ex: Exercise) -> MovementPattern? { Analytics.resolveExerciseIdentity(ex.id, ex.name).workoutType }

    /// A smaller exercise the coach progresses, trained every week and not already done some particular way.
    static func open(_ ex: Exercise) -> Bool {
        ex.main != true && ex.loading == nil && ex.weeks == nil && ex.later == nil && !Variations.hasVariation(ex.variation)
    }

    static func oneSide(_ ex: Exercise) -> SetVariation? {
        guard let pattern = patternOf(ex), oneSidePatterns.contains(pattern),
              Analytics.resolveExerciseIdentity(ex.id, ex.name).weightType == .machine,
              let limb = Variations.options(for: ex.id, name: ex.name).limbs.first(where: { $0 != .twoArm }) else { return nil }
        return SetVariation(limb: limb)
    }

    static func anotherWay(_ ex: Exercise) -> SetVariation? {
        guard let pattern = patternOf(ex) else { return nil }
        return anotherWayTable.first { $0.0 == pattern && Variations.hasVariation(offered(ex.id, ex.name, $0.1)) }?.1
    }

    /// A lift given another grip on its second day, and the day it first comes up on.
    public struct SecondDay: Codable, Hashable, Sendable {
        public var dayId: Int
        public var exerciseId: String
        public var firstDayId: Int
    }

    /// Write the block's variations onto its days (`planVariations` in TypeScript).
    /// Returns the second-day grips so the planner can explain them.
    public static func write(_ days: inout [WorkoutDay], _ phases: [PhaseKind], _ experience: ExperienceLevel) -> [SecondDay] {
        let beginner = experience == .beginner
        var second: [SecondDay] = []
        if !beginner {
            var seen: [String: (dayId: Int, times: Int)] = [:]
            for d in days.indices {
                for e in days[d].exercises.indices {
                    let ex = days[d].exercises[e], before = seen[ex.id]
                    if let before, before.times % 2 == 1, let grip = patternOf(ex).flatMap({ secondDay[$0] }), open(ex) {
                        let v = offered(ex.id, ex.name, grip)
                        if Variations.hasVariation(v) {
                            days[d].exercises[e].variation = v
                            second.append(SecondDay(dayId: days[d].id, exerciseId: ex.id, firstDayId: before.dayId))
                        }
                    }
                    seen[ex.id] = (before?.dayId ?? days[d].id, (before?.times ?? 0) + 1)
                }
            }
        }

        guard let week = changeWeek(phases) else { return second }

        // One decision per exercise, so the same lift on two days changes on both
        var settled = Set(second.map(\.exerciseId))
        var chosen: [String: SetVariation] = [:]
        for day in days {
            let able = day.exercises.filter { open($0) && !settled.contains($0.id) }
            let authored = day.exercises.contains { $0.later != nil }
            let already = able.compactMap { chosen[$0.id] }
            func best(_ rank: (Exercise) -> Int, _ way: (Exercise) -> SetVariation?) -> (String, SetVariation)? {
                var top: (id: String, v: SetVariation, rank: Int)?
                for ex in able where chosen[ex.id] == nil {
                    guard let v = way(ex) else { continue }
                    let r = rank(ex)
                    if top == nil || r < top!.rank { top = (ex.id, v, r) }
                }
                return top.map { ($0.id, $0.v) }
            }
            func pickSide() -> (String, SetVariation)? {
                best({ ex in oneSidePatterns.firstIndex { $0 == patternOf(ex) } ?? -1 }, oneSide)
            }
            func pickWay() -> (String, SetVariation)? {
                best({ ex in anotherWayTable.firstIndex { $0.0 == patternOf(ex) } ?? -1 }, anotherWay)
            }
            if beginner {
                if already.isEmpty && !authored, let p = pickSide() ?? pickWay() { chosen[p.0] = p.1 }
            } else {
                // At most one of them one side at a time, which takes about twice as long
                if !already.contains(where: { $0.limb != nil }), let p = pickSide() { chosen[p.0] = p.1 }
                if !authored && !already.contains(where: { $0.limb == nil }), let p = pickWay() { chosen[p.0] = p.1 }
            }
            for ex in able where chosen[ex.id] == nil { settled.insert(ex.id) }
        }
        for d in days.indices {
            for e in days[d].exercises.indices {
                if let v = chosen[days[d].exercises[e].id], open(days[d].exercises[e]) {
                    days[d].exercises[e].later = LaterVariation(week: week, v)
                }
            }
        }
        return second
    }

    /// What the plan's timeline says about the changes; nil when there are none.
    public static func changeNote(_ days: [WorkoutDay]) -> String? {
        let changing = days.flatMap(\.exercises).filter { $0.later != nil }
        guard let week = changing.first?.later?.week else { return nil }
        let changes = changing.compactMap(\.later)
        let kinds = [
            changes.contains { $0.limb != nil } ? "one side at a time" : "",
            changes.contains { $0.grip != nil } ? "another grip" : "",
            changes.contains { $0.technique != nil } ? "slow or paused reps" : "",
        ].filter { !$0.isEmpty }
        let list = kinds.count < 3 ? kinds.joined(separator: ", or ") : "\(kinds[0]), \(kinds[1]), or \(kinds[2])"
        // A plan's author can change a main lift too (Nippard's two-grip pulldown)
        let smaller = !changing.contains { $0.main == true }
        return "From week \(week), some \(smaller ? "of the smaller " : "")exercises change how you do them: \(list). "
            + "\(smaller ? "The main lifts stay" : "Everything else stays") the same, so you can keep adding weight."
    }
}
