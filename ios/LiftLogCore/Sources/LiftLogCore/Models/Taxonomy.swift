// Mirrors src/data/taxonomy.ts. Raw values are the exact strings stored in
// localStorage / D1 and sent over the sync wire; case order matches the TS
// `*_LIST` constants (several engines iterate them in that order).

public enum MuscleGroup: String, Codable, CaseIterable, Hashable, Sendable {
    case abductors = "Abductors", abs = "Abs", adductors = "Adductors", biceps = "Biceps", calves = "Calves"
    case chest = "Chest", delts = "Delts", forearms = "Forearms", glutes = "Glutes", hamstrings = "Hamstrings"
    case lats = "Lats", lowerBack = "Lower Back", obliques = "Obliques", quads = "Quads", traps = "Traps"
    case triceps = "Triceps", upperBack = "Upper Back"
}

public enum MuscleRegion: String, Codable, CaseIterable, Hashable, Sendable {
    case arms = "Arms", back = "Back", chest = "Chest", core = "Core", legs = "Legs", shoulders = "Shoulders"
}

public enum MovementPattern: String, Codable, CaseIterable, Hashable, Sendable {
    case abduction = "Abduction", adduction = "Adduction", antiRotation = "Anti-Rotation", calfRaise = "Calf Raise", carry = "Carry"
    case crunch = "Crunch", curl = "Curl", dip = "Dip", facePull = "Face Pull", fly = "Fly", hipHinge = "Hip Hinge"
    case hipThrust = "Hip Thrust", horizontalPress = "Horizontal Press", jump = "Jump", lateralRaise = "Lateral Raise"
    case legCurl = "Leg Curl", legExtension = "Leg Extension", legPress = "Leg Press", lunge = "Lunge", olympicLift = "Olympic Lift", plank = "Plank"
    case pullDown = "Pull Down", pullOver = "Pull Over", pullUp = "Pull Up", reverseFly = "Reverse Fly"
    case rotation = "Rotation", row = "Row", shrug = "Shrug", squat = "Squat", tricepExtension = "Tricep Extension"
    case verticalPress = "Vertical Press"
}

public enum MovementCategory: String, Codable, CaseIterable, Hashable, Sendable {
    case carry = "Carry", core = "Core", hinge = "Hinge", isolation = "Isolation", power = "Power"
    case pull = "Pull", push = "Push", squat = "Squat"
}

public enum MeasureUnit: String, Codable, CaseIterable, Hashable, Sendable {
    case reps, seconds
}

public enum Equipment: String, Codable, CaseIterable, Hashable, Sendable {
    case bench = "Bench", cableMachine = "Cable Machine", dipStation = "Dip Station", machine = "Machine"
    case none = "None", pullUpBar = "Pull Up Bar", smithMachine = "Smith Machine", squatRack = "Squat Rack"
}

public enum WeightType: String, Codable, CaseIterable, Hashable, Sendable {
    /// The one type where the stack HELPS: stored as a negative load (60 lbs of
    /// help = −60, unassisted = 0), so more is always stronger.
    case assistedMachine = "Assisted Machine"
    case barbell = "Barbell", bodyweight = "Bodyweight", dumbbell = "Dumbbell", ezBar = "EZ Bar"
    case kettlebell = "Kettlebell", machine = "Machine", resistanceBand = "Resistance Band"
}

// src/data/variations.ts vocabulary.
public enum SetTechnique: String, Codable, CaseIterable, Hashable, Sendable {
    case paused, tempo, deficit, drop
    case restPause = "rest-pause"
    case partials
}

public enum Grip: String, Codable, CaseIterable, Hashable, Sendable {
    case close, wide, neutral, underhand, overhand, mixed
}

/// One side at a time (src/data/variations.ts `Limb`). Absent = both sides together.
public enum Limb: String, Codable, CaseIterable, Hashable, Sendable {
    case singleArm = "single-arm"
    case singleLeg = "single-leg"
    /// Both arms, on a lift that is one arm by default (Variations.defaultLimb).
    case twoArm = "two-arm"
}

public struct SetVariation: Codable, Hashable, Sendable {
    public var technique: SetTechnique?
    public var grip: Grip?
    public var limb: Limb?
    public init(technique: SetTechnique? = nil, grip: Grip? = nil, limb: Limb? = nil) {
        self.technique = technique; self.grip = grip; self.limb = limb
    }
}

/// A change a plan makes partway through a block: the block week (1-based) it starts, and the new way.
public struct LaterVariation: Codable, Hashable, Sendable {
    public var week: Int
    public var technique: SetTechnique?
    public var grip: Grip?
    public var limb: Limb?
    public init(week: Int, _ v: SetVariation) {
        self.week = week; technique = v.technique; grip = v.grip; limb = v.limb
    }
    enum CodingKeys: String, CodingKey { case week, technique, grip, limb }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        week = try c.decodeWhole(forKey: .week)
        technique = c.decodeLenient(SetTechnique.self, forKey: .technique)
        grip = c.decodeLenient(Grip.self, forKey: .grip)
        limb = c.decodeLenient(Limb.self, forKey: .limb)
    }
    public var variation: SetVariation { SetVariation(technique: technique, grip: grip, limb: limb) }
}

extension KeyedDecodingContainer {
    /// Unknown enum strings decode as absent — the TS client drops technique/grip
    /// values it doesn't recognize instead of rejecting the whole document.
    func decodeLenient<T: RawRepresentable & Decodable>(_ type: T.Type, forKey key: Key) -> T? where T.RawValue == String {
        guard let raw = try? decodeIfPresent(String.self, forKey: key) else { return nil }
        return T(rawValue: raw)
    }

    /// A count the PWA may have stored fractional (legacy rep ranges came
    /// from a median): rounded to a whole number rather than failing the
    /// whole document — a program or session must never be dropped over it.
    func decodeWholeIfPresent(forKey key: Key) throws -> Int? {
        if let i = try? decodeIfPresent(Int.self, forKey: key) { return i }
        return try decodeIfPresent(Double.self, forKey: key).map { Int(JS.round($0)) }
    }

    func decodeWhole(forKey key: Key) throws -> Int {
        guard let v = try decodeWholeIfPresent(forKey: key) else {
            throw DecodingError.keyNotFound(key, .init(codingPath: codingPath, debugDescription: "missing \(key.stringValue)"))
        }
        return v
    }
}
