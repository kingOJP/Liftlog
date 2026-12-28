import Foundation

// Port of src/data/variationOptions.ts: which set variations an exercise
// offers, read from its resolved identity. Every screen asks here — the
// workout card, the set editor — so the options can never disagree.

public struct VariationOptions: Sendable {
    public var techniques: [SetTechnique]
    public var extensions: [SetTechnique]
    public var grips: [Grip]
    public var limbs: [Limb]
    /// the side an unmarked set is (one arm for a bent-over dumbbell row), else nil
    public var defaultLimb: Limb?
}

extension Variations {
    /// A value already chosen stays listed even where it is no longer offered, so it can be cleared.
    public static func options(for id: String, name: String, current: SetVariation? = nil) -> VariationOptions {
        let identity = Analytics.resolveExerciseIdentity(id, name)
        let pattern = identity.workoutType
        let unit = Catalog.unitFor(id)
        func keep<T: Equatable>(_ list: [T], _ value: T?) -> [T] {
            guard let value, !list.contains(value) else { return list }
            return list + [value]
        }
        let style = current?.technique.flatMap { isRepStyle($0) ? $0 : nil }
        return VariationOptions(
            techniques: keep(techniqueOptionsFor(pattern, unit: unit), style),
            extensions: extensionOptionsFor(unit: unit),
            grips: keep(gripOptionsFor(pattern, identity.weightType, identity.equipment, id: id), current?.grip),
            limbs: keep(limbOptionsFor(pattern, identity.weightType, name: name, id: id), current?.limb),
            defaultLimb: defaultLimbFor(id))
    }
}
