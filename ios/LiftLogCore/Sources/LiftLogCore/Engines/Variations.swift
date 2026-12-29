// Port of src/data/variations.ts — set-variation vocabulary, options and the
// muscle-emphasis shift table.

public struct Involvement: Codable, Hashable, Sendable {
    public var muscle: MuscleGroup
    public var weight: Double
    public init(muscle: MuscleGroup, weight: Double) { self.muscle = muscle; self.weight = weight }
}

public struct TechniqueInfo: Codable, Hashable, Sendable { public let label: String; public let short: String; public let blurb: String }
public struct GripInfo: Codable, Hashable, Sendable { public let label: String; public let short: String }
public typealias LimbInfo = GripInfo

public enum Variations {
    public static let repStyles: [SetTechnique] = [.paused, .tempo, .deficit]
    public static let setExtensions: [SetTechnique] = [.drop, .restPause, .partials]
    public static let setTechniques: [SetTechnique] = repStyles + setExtensions
    public static let grips: [Grip] = [.close, .wide, .neutral, .underhand, .overhand, .mixed]
    public static let limbs: [Limb] = [.singleArm, .singleLeg, .twoArm]
    public static let extensionSetCredit = 0.5

    public static func techniqueInfo(_ t: SetTechnique) -> TechniqueInfo {
        switch t {
        case .paused: TechniqueInfo(label: "Paused", short: "paused", blurb: "A dead stop at the bottom — no stretch reflex, so the same load buys fewer reps.")
        case .tempo: TechniqueInfo(label: "Tempo", short: "tempo", blurb: "A slow, controlled lowering (3–4 s down) — more time under tension per rep.")
        case .deficit: TechniqueInfo(label: "Deficit", short: "deficit", blurb: "From a plate or block — a longer range of motion and a harder start.")
        case .drop: TechniqueInfo(label: "Drop set", short: "drop", blurb: "Straight into a lighter weight with no rest — a continuation of the set before it.")
        case .restPause: TechniqueInfo(label: "Rest-pause", short: "rest-pause", blurb: "A short breath (10–20 s) and more reps at the same weight.")
        case .partials: TechniqueInfo(label: "Partials", short: "partials", blurb: "Reps through part of the range, usually once full reps run out.")
        }
    }

    /// What to actually do, for the first time a plan asks for this; nil when the name says it all.
    public static func variationHowTo(_ v: SetVariation?) -> String? {
        var parts: [String] = []
        if let t = v?.technique {
            let info = techniqueInfo(t)
            parts.append("\(info.label): \(info.blurb.prefix(1).lowercased())\(info.blurb.dropFirst())")
        }
        if let l = v?.limb, l != .twoArm { parts.append("Do one side, then the other: the weight and reps are for each side.") }
        return parts.isEmpty ? nil : parts.joined(separator: " ")
    }

    public static func gripInfo(_ g: Grip) -> GripInfo {
        switch g {
        case .close: GripInfo(label: "Close", short: "close grip")
        case .wide: GripInfo(label: "Wide", short: "wide grip")
        case .neutral: GripInfo(label: "Neutral", short: "neutral grip")
        case .underhand: GripInfo(label: "Underhand", short: "underhand")
        case .overhand: GripInfo(label: "Overhand", short: "overhand")
        case .mixed: GripInfo(label: "Mixed", short: "mixed grip")
        }
    }

    public static func limbInfo(_ l: Limb) -> LimbInfo {
        switch l {
        case .singleArm: LimbInfo(label: "Single arm", short: "single arm")
        case .singleLeg: LimbInfo(label: "Single leg", short: "single leg")
        case .twoArm: LimbInfo(label: "Two arm", short: "two arm")
        }
    }

    public static func isExtension(_ t: SetTechnique?) -> Bool { t.map(setExtensions.contains) ?? false }
    public static func isRepStyle(_ t: SetTechnique?) -> Bool { t.map(repStyles.contains) ?? false }

    /// The like-for-like comparison key of a set: rep style + grip + limb (extensions are not a style).
    public static func styleOf(technique: String?, grip: String?, limb: String? = nil) -> SetVariation {
        let t = technique.flatMap(SetTechnique.init(rawValue:))
        return SetVariation(technique: isRepStyle(t) ? t : nil, grip: grip.flatMap(Grip.init(rawValue:)),
                            limb: limb.flatMap(Limb.init(rawValue:)))
    }
    public static func styleOf(_ v: SetVariation) -> SetVariation {
        styleOf(technique: v.technique?.rawValue, grip: v.grip?.rawValue, limb: v.limb?.rawValue)
    }
    public static func styleOf(_ s: SetLog) -> SetVariation {
        styleOf(technique: s.technique?.rawValue, grip: s.grip?.rawValue, limb: s.limb?.rawValue)
    }

    /// "paused|close"; a one-sided set appends its limb ("||single-arm") so every older key is unchanged.
    public static func variationKey(_ v: SetVariation?) -> String {
        guard let v else { return "" }
        let k = "\(v.technique?.rawValue ?? "")|\(v.grip?.rawValue ?? "")"
        if let l = v.limb { return "\(k)|\(l.rawValue)" }
        return k == "|" ? "" : k
    }

    public static func sameVariation(_ a: SetVariation?, _ b: SetVariation?) -> Bool {
        variationKey(styleOf(a ?? SetVariation())) == variationKey(styleOf(b ?? SetVariation()))
    }

    public static func hasVariation(_ v: SetVariation?) -> Bool { v.map { $0.technique != nil || $0.grip != nil || $0.limb != nil } ?? false }

    public static func variationLabel(_ v: SetVariation?) -> String? {
        guard let v else { return nil }
        var parts: [String] = []
        if let t = v.technique { parts.append(techniqueInfo(t).short) }
        if let g = v.grip { parts.append(gripInfo(g).short) }
        if let l = v.limb { parts.append(limbInfo(l).short) }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    /// "Single Arm Close Grip Lat Pull Down - Paused" — variations.ts `variationName`.
    public static func variationName(_ name: String, _ v: SetVariation?) -> String {
        guard let v else { return name }
        var prefix: [String] = []
        if let l = v.limb {
            switch l {
            case .singleArm: prefix.append("Single Arm")
            case .singleLeg: prefix.append("Single Leg")
            case .twoArm: prefix.append("Two Arm")
            }
        }
        if let g = v.grip {
            switch g {
            case .close: prefix.append("Close Grip")
            case .wide: prefix.append("Wide Grip")
            case .neutral: prefix.append("Neutral Grip")
            case .underhand: prefix.append("Underhand Grip")
            case .overhand: prefix.append("Overhand Grip")
            case .mixed: prefix.append("Mixed Grip")
            }
        }
        let base = prefix.isEmpty ? name : "\(prefix.joined(separator: " ")) \(name)"
        if let t = v.technique, isRepStyle(t) { return "\(base) - \(techniqueInfo(t).label)" }
        return base
    }

    public static func setCredit(_ technique: String?) -> Double {
        isExtension(technique.flatMap(SetTechnique.init(rawValue:))) ? extensionSetCredit : 1
    }
    public static func setCredit(_ technique: SetTechnique?) -> Double { setCredit(technique?.rawValue) }

    public static func countsForStrength(_ technique: String?) -> Bool {
        !isExtension(technique.flatMap(SetTechnique.init(rawValue:)))
    }
    public static func countsForStrength(_ technique: SetTechnique?) -> Bool { countsForStrength(technique?.rawValue) }

    // Mirrors gripOptionsFor in variations.ts: grip is a variable only where the
    // implement lets the hands move (a bar's width, a machine's handles, a
    // pull-up bar), and each list holds departures from the lift's normal grip.
    enum GripImplement { case bar, handles, bodyweight }

    static func gripImplementFor(_ weightType: WeightType?, _ equipment: Equipment?) -> GripImplement? {
        if weightType == .barbell || weightType == .ezBar || equipment == .smithMachine { return .bar }
        if weightType == .machine { return .handles }
        if weightType == .bodyweight { return .bodyweight }
        return nil
    }

    static let gripOverrides: [String: [Grip]] = [
        "t-bar-row": [.close, .wide, .neutral],
        "landmine-press": [],
        "single-arm-landmine-row": [],
        "landmine-single-leg-rdl": [],
        "split-stance-cable-row": [],
        "trap-bar-deadlift": [],
        "good-mornings": [],
        "tricep-cable-pushdown": [.underhand],
        "cable-pushdown": [.underhand],
    ]

    public static func gripOptionsFor(_ pattern: MovementPattern?, _ weightType: WeightType?, _ equipment: Equipment?, id: String? = nil) -> [Grip] {
        if let id, let o = gripOverrides[id] { return o }
        guard let pattern, let implement = gripImplementFor(weightType, equipment) else { return [] }
        switch (pattern, implement) {
        case (.horizontalPress, .bar): return [.close, .wide]
        case (.verticalPress, .bar): return [.close, .wide]
        case (.verticalPress, .handles): return [.neutral, .overhand]
        case (.row, .bar), (.row, .bodyweight): return [.close, .wide, .underhand]
        case (.row, .handles), (.pullDown, .handles): return [.close, .wide, .neutral, .underhand]
        case (.pullUp, _): return [.close, .wide, .neutral]
        case (.curl, .bar): return [.close, .wide]
        case (.hipHinge, .bar): return [.mixed]
        default: return []
        }
    }

    static let deficitPatterns: [MovementPattern] = [.hipHinge, .lunge, .horizontalPress]

    public static func techniqueOptionsFor(_ pattern: MovementPattern?, unit: MeasureUnit = .reps) -> [SetTechnique] {
        if unit == .seconds { return [] }
        var out: [SetTechnique] = [.paused, .tempo]
        if let p = pattern, deficitPatterns.contains(p) { out.append(.deficit) }
        return out
    }

    public static func extensionOptionsFor(unit: MeasureUnit = .reps) -> [SetTechnique] {
        unit == .seconds ? [] : setExtensions
    }

    // MARK: One side at a time

    static let armPatterns: [MovementPattern] = [.curl, .fly, .horizontalPress, .lateralRaise, .pullDown, .reverseFly, .row, .tricepExtension, .verticalPress]
    static let legPatterns: [MovementPattern] = [.legCurl, .legExtension, .legPress]
    static let limbImplements: [WeightType] = [.dumbbell, .kettlebell, .machine, .resistanceBand]
    static let oneSidedNames = ["single arm", "single-arm", "one arm", "one-arm", "single leg", "single-leg", "one leg", "one-leg", "unilateral"]

    /// The one-sided option worth offering for a movement — empty when there is none.
    /// Lifts normally done one arm at a time: an unmarked set IS one arm.
    public static let defaultLimb: [String: Limb] = [
        "bent-over-db-row": .singleArm, "kettlebell-single-arm-press": .singleArm, "kettlebell-single-arm-row": .singleArm,
    ]
    /// One-sided by construction — there is no other way to do them.
    static let onlyOneSided: Set<String> = ["concentration-curl", "renegade-row", "kettlebell-bottoms-up-press"]
    /// Lifts with a well-known one-sided version that the pattern rule misses.
    static let alsoOneSided: [String: Limb] = [
        "kettlebell-swing": .singleArm, "glute-bridge": .singleLeg, "dumbbell-hip-thrust": .singleLeg,
    ]

    public static func defaultLimbFor(_ id: String?) -> Limb? { id.flatMap { defaultLimb[$0] } }

    /// The side a set actually had, reading an unmarked set through the exercise default.
    public static func effectiveLimb(_ id: String?, _ limb: String?) -> Limb? {
        if limb == Limb.twoArm.rawValue { return nil }
        if let l = limb.flatMap(Limb.init(rawValue:)) { return l }
        return defaultLimbFor(id)
    }

    public static func limbOptionsFor(_ pattern: MovementPattern?, _ weightType: WeightType?, name: String? = nil, id: String? = nil) -> [Limb] {
        if let id, defaultLimb[id] != nil { return [.twoArm] }
        if let id, onlyOneSided.contains(id) { return [] }
        if let id, let limb = alsoOneSided[id] { return [limb] }
        guard let pattern, let weightType, limbImplements.contains(weightType) else { return [] }
        if let name {
            let lower = name.lowercased()
            if oneSidedNames.contains(where: { lower.contains($0) }) { return [] }
        }
        if armPatterns.contains(pattern) { return [.singleArm] }
        if legPatterns.contains(pattern) { return [.singleLeg] }
        return []
    }

    static let perHandImplements: [WeightType] = [.dumbbell, .kettlebell]
    public static let perHandBorrow = 0.9
    public static let sharedLoadBorrow = 0.5

    /// A two-sided load cut to a safe one-sided starting point (variations.ts `oneSidedLoad`).
    public static func oneSidedLoad(_ weight: Double, _ weightType: WeightType?) -> Double {
        if weight <= 0 { return weight }
        let perHand = weightType.map(perHandImplements.contains) ?? false
        let step = perHand ? 5.0 : 2.5
        let raw = weight * (perHand ? perHandBorrow : sharedLoadBorrow)
        return Swift.max(step, (raw / step + 1e-9).rounded(.down) * step)
    }

    static let shiftCap = 0.75
    typealias Shift = (muscle: MuscleGroup, delta: Double)

    static func gripShifts(_ p: MovementPattern, _ g: Grip) -> [Shift] {
        switch (p, g) {
        case (.horizontalPress, .close), (.horizontalPress, .neutral), (.verticalPress, .close), (.verticalPress, .neutral):
            [(.triceps, 0.25)]
        case (.horizontalPress, .wide), (.verticalPress, .wide): [(.triceps, -0.25)]
        case (.row, .underhand): [(.lats, 0.25), (.biceps, 0.25)]
        case (.row, .close), (.row, .neutral): [(.lats, 0.25)]
        case (.row, .wide): [(.lats, -0.25), (.delts, 0.25)]
        case (.pullDown, .wide), (.pullUp, .wide): [(.biceps, -0.25)]
        case (.pullDown, .close), (.pullDown, .neutral), (.pullDown, .underhand),
             (.pullUp, .close), (.pullUp, .neutral), (.pullUp, .underhand): [(.biceps, 0.25)]
        case (.curl, .neutral), (.curl, .overhand), (.hipHinge, .overhand): [(.forearms, 0.5)]
        case (.shrug, .wide): [(.upperBack, 0.25)]
        default: []
        }
    }

    static func techniqueShifts(_ p: MovementPattern, _ t: SetTechnique) -> [Shift] {
        switch (p, t) {
        case (.hipHinge, .deficit): [(.quads, 0.5), (.lowerBack, 0.25)]
        case (.lunge, .deficit): [(.glutes, 0.25)]
        default: []
        }
    }

    static func limbShifts(_ p: MovementPattern, _ l: Limb) -> [Shift] {
        switch (p, l) {
        case (.horizontalPress, .singleArm), (.verticalPress, .singleArm), (.row, .singleArm), (.hipHinge, .singleArm): [(.obliques, 0.25)]
        default: []
        }
    }

    public static func adjustInvolvement(_ base: [Involvement], _ pattern: MovementPattern?, _ variation: SetVariation?) -> [Involvement] {
        guard let pattern, let variation else { return base }
        let shifts = (variation.grip.map { gripShifts(pattern, $0) } ?? [])
            + (variation.technique.map { techniqueShifts(pattern, $0) } ?? [])
            + (variation.limb.map { limbShifts(pattern, $0) } ?? [])
        if shifts.isEmpty { return base }
        let primary = base.first(where: { $0.weight == 1 })?.muscle
        var out = base
        for (muscle, delta) in shifts {
            if muscle == primary { continue }
            if let i = out.firstIndex(where: { $0.muscle == muscle }) {
                out[i].weight = Swift.min(shiftCap, Swift.max(0, out[i].weight + delta))
            } else if delta > 0 {
                out.append(Involvement(muscle: muscle, weight: Swift.min(shiftCap, delta)))
            }
        }
        return out.filter { $0.weight > 0 }
    }
}
