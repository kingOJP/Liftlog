import Foundation

/// Mirrors src/data/gear.ts — what an athlete can be asked to train with: the
/// equipment they said they have, narrowed by the plan they are on. The planner,
/// the replacement picks and the coach's "consider adding…" all stay inside it;
/// the pickers never apply it. Parity: `fitsGear` in the `planTemplates` fixture.
public enum PlanGear: String, Codable, Hashable, Sendable { case bodyweight, dumbbells, kettlebells }

public struct Gear: Codable, Hashable, Sendable {
    /// the athlete's own answer; nil = a full gym
    public var access: EquipmentAccess?
    /// the plan's own limit (PlanTemplate.only)
    public var only: PlanGear?
    public init(access: EquipmentAccess? = nil, only: PlanGear? = nil) { self.access = access; self.only = only }

    private static let machines: Set<Equipment> = [.cableMachine, .machine, .smithMachine]

    private static func missing(_ access: EquipmentAccess) -> (weightTypes: Set<WeightType>, equipment: Set<Equipment>) {
        switch access {
        case .fullGym: return ([], [])
        // Rack + barbell + some plates, but no selectorized machines or cables.
        case .homeRack: return ([], machines)
        case .dumbbellsOnly: return ([.barbell, .ezBar, .machine, .kettlebell], machines.union([.squatRack, .pullUpBar, .dipStation]))
        case .minimal: return ([.barbell, .ezBar, .machine], machines.union([.squatRack]))
        }
    }

    private static func uses(_ plan: PlanGear) -> Set<WeightType> {
        switch plan {
        case .bodyweight: return [.bodyweight, .resistanceBand]
        case .dumbbells: return [.dumbbell, .bodyweight]
        case .kettlebells: return [.kettlebell, .dumbbell, .bodyweight, .resistanceBand]
        }
    }

    /// The rack and the machines around a gym are off a dumbbell or kettlebell plan too.
    private static func kit(_ plan: PlanGear?) -> EquipmentAccess {
        switch plan {
        case .dumbbells: return .dumbbellsOnly
        case .kettlebells: return .minimal
        default: return .fullGym
        }
    }

    /// Can this exercise be done with that gear?
    public func fits(_ weightType: WeightType?, _ equipment: Equipment?) -> Bool {
        for m in [Self.missing(access ?? .fullGym), Self.missing(Self.kit(only))] {
            if let weightType, m.weightTypes.contains(weightType) { return false }
            if let equipment, m.equipment.contains(equipment) { return false }
        }
        // The plan's own limit has to be met, not just not broken: a custom exercise
        // nobody has classified can't be assumed to need nothing.
        guard let only else { return true }
        return weightType.map { Self.uses(only).contains($0) } ?? false
    }

    public func fits(_ p: ExerciseProfile) -> Bool { fits(p.weightType, p.equipment) }
}
