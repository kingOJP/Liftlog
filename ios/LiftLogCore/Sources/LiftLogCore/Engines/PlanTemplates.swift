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

    public init(goal: Goal, daysPerWeek: Int, experience: ExperienceLevel, equipmentAccess: EquipmentAccess? = nil,
                priorityMuscles: [MuscleGroup]? = nil) {
        self.goal = goal; self.daysPerWeek = daysPerWeek; self.experience = experience
        self.equipmentAccess = equipmentAccess; self.priorityMuscles = priorityMuscles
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

    /// The published plans that suit this athlete, best first. Empty when none
    /// does, and the planner then lays out its own split.
    public static func match(_ q: TemplateQuery) -> [PlanTemplate] {
        let access = q.equipmentAccess ?? .fullGym
        let priorities = q.priorityMuscles ?? []
        let scored: [(t: PlanTemplate, score: Int)] = all.compactMap { t in
            guard let goal = t.goals[q.goal.rawValue], let level = t.levels[q.experience.rawValue],
                  layout(t, q.daysPerWeek, q.experience) != nil, t.equipment.contains(access) else { return nil }
            if let focus = t.focusMuscle, !(priorities.count <= maxFocusMuscles && priorities.contains(focus)) { return nil }
            return (t, goal + level)
        }
        return scored.jsSorted { Double($1.score - $0.score) }.map(\.t)
    }
}
