import Foundation

// Port of the pure helpers in src/data/plan.ts — label tables, block calendar
// math, phase resolution and phase validation.

public struct LabeledOption: Codable, Hashable, Sendable {
    public let id: String
    public let label: String
    public let blurb: String
    public let hours: Double?
}
public struct LevelOption: Codable, Hashable, Sendable { public let id: String; public let label: String }
/// The wizard's one experience question, asked about the goal being planned.
public struct ExperienceQuestion: Codable, Hashable, Sendable {
    public let title: String
    public let subtitle: String
    /// keyed by ExperienceLevel.rawValue
    public let blurbs: [String: String]
}
public struct PhaseInfo: Codable, Hashable, Sendable { public let label: String; public let blurb: String }

public enum ProgramKind: String, Codable, Hashable, Sendable { case building, supporting }

public enum PlanMath {
    struct Tables: Decodable {
        let EXPERIENCE_LEVELS: [LevelOption]
        let EXPERIENCE_QUESTIONS: [String: ExperienceQuestion]
        let GOALS, EQUIPMENT_ACCESS, RACE_PROXIMITY, ENDURANCE_LOADS, DISCIPLINES, INJURY_AREAS: [LabeledOption]
        let PHASE_INFO: [String: PhaseInfo]
    }
    static let tables: Tables = try! JSONDecoder().decode(Tables.self, from: Data(CatalogData.planTablesJSON.utf8))

    public static var goals: [LabeledOption] { tables.GOALS }
    public static var experienceLevels: [LevelOption] { tables.EXPERIENCE_LEVELS }
    public static func experienceQuestion(_ g: Goal) -> ExperienceQuestion { tables.EXPERIENCE_QUESTIONS[g.rawValue]! }
    public static var equipmentAccess: [LabeledOption] { tables.EQUIPMENT_ACCESS }
    public static var raceProximity: [LabeledOption] { tables.RACE_PROXIMITY }
    public static var enduranceLoads: [LabeledOption] { tables.ENDURANCE_LOADS }
    public static var disciplines: [LabeledOption] { tables.DISCIPLINES }
    public static var injuryAreas: [LabeledOption] { tables.INJURY_AREAS }
    public static func phaseInfo(_ p: PhaseKind) -> PhaseInfo { tables.PHASE_INFO[p.rawValue]! }

    public static func goalLabel(_ g: Goal) -> String { goals.first { $0.id == g.rawValue }?.label ?? g.rawValue }
    /// Building muscle and strength, or supporting something else. Two programs
    /// side by side can't both be the same kind (programKind in plan.ts).
    public static func programKind(_ g: Goal) -> ProgramKind { g == .athletic || g == .sportSupport ? .supporting : .building }
    public static func experienceLabel(_ x: ExperienceLevel) -> String { experienceLevels.first { $0.id == x.rawValue }?.label ?? x.rawValue }
    public static func proximityLabel(_ p: RaceProximity) -> String { raceProximity.first { $0.id == p.rawValue }?.label ?? p.rawValue }
    public static func enduranceHours(_ l: EnduranceLoad) -> Double { enduranceLoads.first { $0.id == l.rawValue }?.hours ?? 5.5 }

    public static func isEasyPhase(_ p: PhaseKind?) -> Bool { p == .deload || p == .recovery || p == .raceWeek || p == .intro }
    public static func isOpenerPhase(_ p: PhaseKind) -> Bool { p == .intro || p == .recovery }

    static let dayMs = 86_400_000.0

    public static func parsePlanDate(_ v: String) -> Double? { SettingsStore.parseLocalDate(v) }
    public static func toPlanDate(_ ts: Double) -> String { ProgramMath.toLocalDateValue(ts) }
    public static func mondayOf(_ ts: Double) -> Double { ProgramMath.startOfWeek(ts) }
    public static func blockAnchor(startDate: String) -> Double { mondayOf(parsePlanDate(startDate) ?? LiftLogEnv.now()) }
    public static func blockAnchor(_ b: TrainingBlock) -> Double { blockAnchor(startDate: b.startDate) }
    public static func nextMonday(_ now: Double = LiftLogEnv.now()) -> String { toPlanDate(JSDate.addDays(mondayOf(now), 7)) }

    /// Default start for a newly planned block: the Monday after the running
    /// block's last week, or next Monday when nothing has to finish first.
    public static func nextBlockStart(_ running: TrainingBlock?, _ now: Double = LiftLogEnv.now()) -> String {
        let soonest = nextMonday(now)
        guard let end = running.flatMap({ blockEndTs($0) }), end > parsePlanDate(soonest)! else { return soonest }
        return toPlanDate(end)
    }

    /// Weeks of the running block a new one starting on `startDate` would cut off.
    public static func weeksCutShort(_ running: TrainingBlock?, _ startDate: String, _ now: Double = LiftLogEnv.now()) -> Int {
        guard let running, running.openEnded != true, !blockEnded(running, now) else { return 0 }
        return max(0, running.phases.count - max(0, blockWeekIndex(running, blockAnchor(startDate: startDate))))
    }

    /// Should a block starting on `startDate` open with a recovery week? Only
    /// after a block that will have ended by then, and never after a closing deload.
    public static func opensWithRecovery(_ running: TrainingBlock?, _ lastCompleted: TrainingBlock?, _ lastReviewedTo: Double?,
                                         _ startDate: String, _ now: Double = LiftLogEnv.now()) -> Bool {
        let window = 21 * dayMs
        if let running, running.openEnded != true, let end = blockEndTs(running) {
            let gap = blockAnchor(startDate: startDate) - end
            return gap >= 0 && gap < window && running.phases.last != .deload
        }
        guard let lastReviewedTo else { return false }
        return now - lastReviewedTo < window && (running ?? lastCompleted)?.phases.last != .deload
    }

    public static func blockWeekIndex(_ b: TrainingBlock, _ now: Double = LiftLogEnv.now()) -> Int {
        let days = JS.round((JSDate.startOfDay(now) - blockAnchor(b)) / dayMs)
        return Int((days / 7).rounded(.down))
    }
    public static func blockLengthWeeks(_ b: TrainingBlock) -> Int? { b.openEnded == true ? nil : b.phases.count }
    public static func blockEnded(_ b: TrainingBlock, _ now: Double = LiftLogEnv.now()) -> Bool {
        b.openEnded == true ? false : blockWeekIndex(b, now) >= b.phases.count
    }
    public static func blockEndTs(_ b: TrainingBlock) -> Double? {
        b.openEnded == true ? nil : ProgramMath.addWeeks(blockAnchor(b), b.phases.count)
    }

    public typealias PhaseResolver = (Double) -> PhaseKind?

    public static func blockPhaseAt(_ b: TrainingBlock, _ ts: Double) -> PhaseKind? {
        if b.status == .pending { return nil }
        if ts < blockAnchor(b) { return nil }
        if b.openEnded == true { return b.completedAt != nil && ts > b.completedAt! ? nil : .accumulation }
        let w = blockWeekIndex(b, ts)
        return w >= 0 && w < b.phases.count ? b.phases[w] : nil
    }

    /// Which block a moment falls in, over a whole journey; the newest one containing it wins.
    public static func blockResolverFor(_ plans: [TrainingPlan]) -> (Double) -> TrainingBlock? {
        let blocks = plans.flatMap(\.blocks).filter { $0.status != .pending }
            .jsSorted { blockAnchor($1) - blockAnchor($0) }
        return { ts in blocks.first { blockPhaseAt($0, ts) != nil } }
    }

    public static func phaseResolverFor(_ plans: [TrainingPlan]) -> PhaseResolver {
        let blockOf = blockResolverFor(plans)
        return { ts in blockOf(ts).flatMap { blockPhaseAt($0, ts) } }
    }
    public static func blockPhaseResolver(_ b: TrainingBlock) -> PhaseResolver { { blockPhaseAt(b, $0) } }

    public static func currentPhase(_ b: TrainingBlock, _ now: Double = LiftLogEnv.now()) -> PhaseKind? {
        let w = blockWeekIndex(b, now)
        if w < 0 { return nil }
        if b.openEnded == true { return .accumulation }
        return w < b.phases.count ? b.phases[w] : nil
    }

    public static let minProductiveWeeksBeforeDeload = 3
    public static let maxBlockWeeks = 12
    public static let maxOpenerWeeks = 2
    public static let maxTaperWeeks = 2

    public static func productiveWeeks(_ phases: [PhaseKind]) -> Int { phases.filter { !isEasyPhase($0) }.count }

    public static func validatePhases(_ phases: [PhaseKind]) -> String? {
        if phases.isEmpty { return "A block needs at least one week." }
        if phases.count > maxBlockWeeks {
            return "Blocks longer than \(maxBlockWeeks) weeks outrun any plan — split this into two blocks."
        }
        guard let firstHard = phases.firstIndex(where: { !isOpenerPhase($0) }) else {
            return "A block needs at least one week of real training."
        }
        if phases[firstHard...].contains(where: isOpenerPhase) {
            return "Intro and recovery weeks only make sense at the start of a block, before the training proper."
        }
        if firstHard > maxOpenerWeeks {
            return "More than \(maxOpenerWeeks) easy opening weeks stops being an introduction and starts being the block."
        }
        let raceWeeks = phases.filter { $0 == .raceWeek }.count
        if raceWeeks > 1 { return "One race week per block — a second race needs its own block." }
        if raceWeeks == 1 && phases.last != .raceWeek {
            return "Race week is the last week of the block — nothing gets programmed past the start line."
        }
        let deloads = phases.filter { $0 == .deload }.count
        if deloads > maxTaperWeeks {
            return "More than \(maxTaperWeeks) easy weeks in a row stops being a taper and starts being detraining."
        }
        if deloads > 0, let at = phases.firstIndex(of: .deload) {
            let tail = Array(phases[at...])
            let raceTail = raceWeeks == 1 && tail.last == .raceWeek
            let shouldBeDeload = raceTail ? Array(tail.dropLast()) : tail
            if !shouldBeDeload.allSatisfy({ $0 == .deload }) {
                return "Deload weeks close the block — training on tired legs after an easy week wastes both."
            }
            if productiveWeeks(Array(phases[..<at])) < minProductiveWeeksBeforeDeload {
                return "A deload needs at least \(minProductiveWeeksBeforeDeload) productive weeks before it — there's no fatigue to shed yet."
            }
        }
        return nil
    }

    public static func generatePlanId() -> String { UUID().uuidString.lowercased() }

    public static func defaultSportContext() -> SportContext {
        SportContext(sport: .triathlon, event: .triOlympic, proximity: .none, load: .moderate, weakLink: .even, niggles: [])
    }

    /// The level to train someone at for a goal; the latest answer when that goal was never asked about.
    public static func experienceFor(_ profile: TrainingProfile, _ goal: Goal?) -> ExperienceLevel {
        goal.flatMap { profile.experienceByGoal?[$0.rawValue] } ?? profile.experience
    }

    /// Every goal's answer. A profile saved before the question was asked per goal
    /// holds one answer. It belongs to the goals being trained for (`goals`: the main
    /// program's and that of one beside it), and to General Fitness, whose question
    /// is still worded the way that one was.
    public static func experienceAnswers(_ profile: TrainingProfile?, _ goals: [Goal]) -> [String: ExperienceLevel] {
        guard let profile else { return [:] }
        return profile.experienceByGoal
            ?? Dictionary(([.general] + goals).map { ($0.rawValue, profile.experience) }, uniquingKeysWith: { a, _ in a })
    }

    /// Their best answer among the goals that are about lifting itself; nil when none was asked.
    public static func liftingExperience(_ answers: [String: ExperienceLevel]) -> ExperienceLevel? {
        answers.filter { $0.key != Goal.sportSupport.rawValue && $0.key != Goal.athletic.rawValue }.values.max { Experience.rank[$0]! < Experience.rank[$1]! }
    }

    public static func defaultTrainingProfile() -> TrainingProfile {
        let json = #"{"injuries":"","equipment":"full-gym","daysPerWeek":3,"experience":"beginner","priorityMuscles":[],"updatedAt":0}"#
        return try! JSONDecoder().decode(TrainingProfile.self, from: Data(json.utf8))
    }
}
