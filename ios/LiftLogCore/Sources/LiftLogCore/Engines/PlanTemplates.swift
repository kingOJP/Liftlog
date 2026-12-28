import Foundation

/// Mirrors src/data/planTemplates.ts — published training plans as data, plus
/// the matcher that ranks them for an athlete. The plans themselves come from
/// Generated/PlanTemplatesData.swift; edit them in TypeScript only.
/// Parity fixture `planTemplates`.
public struct PlanTemplate: Codable, Hashable, Sendable {
    public var id: String
    public var name: String
    /// the published plan it follows, with its author; nil = designed here
    public var source: String?
    /// the short way to name the source mid-sentence
    public var sourceShort: String?
    public var blurb: String
    /// fit per goal / level (raw values), higher = better; not listed = never matched
    public var goals: [String: Int]
    public var levels: [String: Int]
    public var equipment: [EquipmentAccess]
    /// only matched when the athlete made this muscle a priority
    public var focusMuscle: MuscleGroup?
    public var sessionMinutes: Int
    /// needs barbell lifts from day one: a beginner is only matched when comfortable with them
    public var barbell: Bool?
    /// run at the author's own set counts, untrimmed and with nothing added
    public var asWritten: Bool?
    /// the weights start light by design, so the block needs no introductory week
    public var lightStart: Bool?
    /// a plan that is a fixed cycle: these weeks, whatever block length was picked
    public var phases: [PhaseKind]?
    /// how its weights go up, in place of the planner's own explanation
    public var progression: String?
    /// training days per week → that week's workouts
    public var layouts: [String: [DayTemplate]]
    /// replaces `layouts` for beginners
    public var beginnerLayouts: [String: [DayTemplate]]?
}

public struct TemplateQuery: Codable, Hashable, Sendable {
    public var goal: Goal
    public var daysPerWeek: Int
    public var experience: ExperienceLevel
    public var equipmentAccess: EquipmentAccess?
    public var priorityMuscles: [MuscleGroup]?
    /// a beginner who already knows the barbell lifts
    public var barbell: Bool?

    public init(goal: Goal, daysPerWeek: Int, experience: ExperienceLevel, equipmentAccess: EquipmentAccess? = nil,
                priorityMuscles: [MuscleGroup]? = nil, barbell: Bool? = nil) {
        self.goal = goal; self.daysPerWeek = daysPerWeek; self.experience = experience
        self.equipmentAccess = equipmentAccess; self.priorityMuscles = priorityMuscles; self.barbell = barbell
    }
}

public struct PlanChoice: Codable, Hashable, Sendable {
    /// nil = the coach's own layout
    public var templateId: String?
    /// what to plan with: the athlete's own answer, unless this plan runs on other days
    public var daysPerWeek: Int
    /// why it is offered, and what it asks the athlete to give up
    public var note: String

    enum CodingKeys: String, CodingKey { case templateId, daysPerWeek, note }
    /// An explicit null, as the TypeScript side writes it
    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(templateId, forKey: .templateId)
        try c.encode(daysPerWeek, forKey: .daysPerWeek)
        try c.encode(note, forKey: .note)
    }
}

public enum PlanTemplates {
    /// Order breaks ties, so the more specific plan comes first.
    public static let all: [PlanTemplate] = {
        (try? JSONDecoder().decode([PlanTemplate].self, from: Data(PlanTemplatesData.json.utf8))) ?? []
    }()

    public static func template(_ id: String?) -> PlanTemplate? {
        all.first { $0.id == id }
    }

    /// Beginners train at most this many days, whatever they picked.
    static let beginnerMaxDays = 4
    /// Flagging more muscles than this is asking for balance, not for a specialization.
    static let maxFocusMuscles = 2

    public static func planDays(_ daysPerWeek: Int, _ experience: ExperienceLevel) -> Int {
        min(experience == .beginner ? beginnerMaxDays : 6, max(2, daysPerWeek))
    }

    /// The plan's week for this athlete, or nil when it isn't written for that many days.
    public static func layout(_ t: PlanTemplate, _ daysPerWeek: Int, _ experience: ExperienceLevel) -> [DayTemplate]? {
        let layouts = experience == .beginner ? t.beginnerLayouts ?? t.layouts : t.layouts
        return layouts[String(planDays(daysPerWeek, experience))]
    }

    /// Barbell plans are for beginners who said they know the lifts; anyone else can run them.
    static func knowsTheLifts(_ t: PlanTemplate, _ q: TemplateQuery) -> Bool {
        t.barbell != true || q.experience != .beginner || q.barbell == true
    }

    /// The published plans that suit this athlete, best first. Empty when none
    /// does, and the planner then lays out its own split.
    public static func match(_ q: TemplateQuery) -> [PlanTemplate] {
        let access = q.equipmentAccess ?? .fullGym
        let priorities = q.priorityMuscles ?? []
        let scored: [(t: PlanTemplate, score: Int)] = all.compactMap { t in
            guard let goal = t.goals[q.goal.rawValue], let level = t.levels[q.experience.rawValue],
                  layout(t, q.daysPerWeek, q.experience) != nil, t.equipment.contains(access), knowsTheLifts(t, q) else { return nil }
            if let focus = t.focusMuscle, !(priorities.count <= maxFocusMuscles && priorities.contains(focus)) { return nil }
            return (t, goal + level)
        }
        return scored.jsSorted { Double($1.score - $0.score) }.map(\.t)
    }

    // MARK: The plan and its two alternatives — see planChoices in planTemplates.ts

    /// Goals close enough that a plan written for one still serves the other, nearest first.
    static let nearGoals: [Goal: [Goal]] = [
        .hypertrophy: [.general, .strength], .strength: [.hypertrophy, .general], .general: [.hypertrophy, .strength],
        .athletic: [.strength, .hypertrophy], .fatLoss: [.general, .hypertrophy],
    ]
    static let choiceCount = 3
    static let maxFewerDays = 2, maxMoreDays = 1
    /// A new lifter with more equipment than dumbbells can always see this one too.
    static let dumbbellPlan = "dumbbell-full-body"
    // What each compromise costs in the ranking
    // (a plan built only to move the squat, bench and deadlift is a bigger ask
    // of someone who wants something else than one day less is)
    static let goalCost = 1.0, liftingOnlyCost = 4.0, dumbbellCost = 1.0, bodyweightCost = 2.0, ownLayoutCost = 2.0
    /// a beginner's own layout is machines and dumbbells at their level, so it
    /// beats a plan for another goal or for less equipment
    static let beginnerOwnLayoutCost = 0.5
    static let fewerDayCost = 3.0, moreDayCost = 4.0
    static let movedLayoutCost = 3.0

    static func dayCost(_ diff: Int) -> Double { diff < 0 ? Double(-diff) * fewerDayCost : Double(diff) * moreDayCost }

    /// The recommended plan, then the others that could also work: three, plus the
    /// dumbbell plan for a beginner in a gym when it isn't among them already.
    /// Empty for sport support, which has its own templates.
    public static func choices(_ q: TemplateQuery) -> [PlanChoice] {
        if q.goal == .sportSupport { return [] }
        let days = planDays(q.daysPerWeek, q.experience)
        let access = q.equipmentAccess ?? .fullGym
        let ownCost = q.experience == .beginner ? beginnerOwnLayoutCost : ownLayoutCost
        let priorities = q.priorityMuscles ?? []
        let exact = match(q)
        func daysNote(_ d: Int) -> String { "Trains \(d) days a week instead of \(days)." }

        var ranked: [(choice: PlanChoice, cost: Double)] = exact.enumerated().map { i, t in
            (PlanChoice(templateId: t.id, daysPerWeek: q.daysPerWeek, note: i == 0
                ? "The closest match for your goal, your level, your equipment and \(days) days a week."
                : "Also fits your goal, your level, your equipment and your days."), i == 0 ? -1 : 0)
        }

        for t in all where !exact.contains(where: { $0.id == t.id }) && t.levels[q.experience.rawValue] != nil && knowsTheLifts(t, q) {
            if let focus = t.focusMuscle, !(priorities.count <= maxFocusMuscles && priorities.contains(focus)) { continue }
            // A rack or a gym also has everything a dumbbell or bodyweight plan needs
            let lighterGear = !t.equipment.contains(access)
            if lighterGear && !(access == .fullGym || (access == .homeRack && t.equipment.contains { $0 != .fullGym })) { continue }
            var nearGoal: Goal?
            if t.goals[q.goal.rawValue] == nil {
                guard let g = (nearGoals[q.goal] ?? []).first(where: { t.goals[$0.rawValue] != nil }) else { continue }
                nearGoal = g
            }
            let layouts = q.experience == .beginner ? t.beginnerLayouts ?? t.layouts : t.layouts
            let near = layouts.keys.compactMap(Int.init)
                .filter { $0 - days >= -maxFewerDays && $0 - days <= maxMoreDays && planDays($0, q.experience) == $0 }
                .min { dayCost($0 - days) < dayCost($1 - days) }
            guard let d = near else { continue }
            var notes: [String] = []
            if d != days { notes.append(daysNote(d)) }
            if let nearGoal {
                notes.append("Written for \(PlanMath.goalLabel(nearGoal).lowercased()) rather than \(PlanMath.goalLabel(q.goal).lowercased()).")
            }
            if lighterGear {
                notes.append(t.id == dumbbellPlan ? "Only needs dumbbells, so there is no waiting for a machine." : "Uses less equipment than you have.")
            }
            let gearCost = !lighterGear ? 0 : t.equipment.contains(.dumbbellsOnly) ? dumbbellCost : bodyweightCost
            ranked.append((PlanChoice(templateId: t.id, daysPerWeek: d == days ? q.daysPerWeek : d, note: notes.joined(separator: " ")),
                           dayCost(d - days) + (nearGoal == nil ? 0 : nearGoal == .strength && t.goals.count == 1 ? liftingOnlyCost : goalCost) + gearCost))
        }

        ranked.append((PlanChoice(templateId: nil, daysPerWeek: q.daysPerWeek, note: exact.isEmpty
            ? "No published plan here fits all of your answers, so the coach laid out \(days) days for you."
            : "Laid out by the coach from your answers, not taken from a published plan."), exact.isEmpty ? -1 : ownCost))
        for d in [days - 1, days + 1, days - 2, days + 2] where d >= 2 && planDays(d, q.experience) == d {
            ranked.append((PlanChoice(templateId: nil, daysPerWeek: d, note: "\(daysNote(d)) Laid out by the coach from your answers."),
                           ownLayoutCost + movedLayoutCost + dayCost(d - days)))
        }
        let choices = ranked.jsSorted { $0.cost - $1.cost }.prefix(choiceCount).map(\.choice)
        guard q.experience == .beginner, !choices.contains(where: { $0.templateId == dumbbellPlan }),
              let dumbbells = ranked.first(where: { $0.choice.templateId == dumbbellPlan })?.choice else { return choices }
        return choices + [dumbbells]
    }
}
