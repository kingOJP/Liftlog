import Foundation

/// share.ts — a workout day shared as a QR code holding a URL whose fragment
/// carries the workout (`/#share=<base64url-json>`). No server storage, and
/// the payload never reaches the server. It carries the workout's *design* —
/// exercise names, sets, rep ranges — never weights: the recipient's own
/// engine prescribes loads from THEIR history. Both clients read and write
/// the same bytes, so a share made on the web opens on the iPhone and back.
public struct SharedExercise: Codable, Hashable, Sendable {
    public var name: String
    public var sets: Int
    /// Absent when the sharer's slot carries no prescription (encoded as 0).
    public var repLow: Int?
    public var repHigh: Int?
}

public struct SharedWorkout: Codable, Hashable, Sendable {
    public var label: String
    public var muscleGroups: String
    public var exercises: [SharedExercise]
}

public struct ResolvedSharedExercise: Codable, Hashable, Sendable {
    public var exercise: Exercise
    /// true when the name matched an exercise the recipient already has
    public var existing: Bool
}

public enum WorkoutShare {
    /// dayId recorded on sessions logged from a shared workout never added to the program.
    public static let sharedDayId = -1
    static let pendingKey = "liftlog_pending_share"

    // MARK: encode

    /// `JSON.stringify` of a string: only `"`, `\` and control characters are escaped.
    static func jsonString(_ s: String) -> String {
        var out = "\""
        for u in s.unicodeScalars {
            switch u {
            case "\"": out += "\\\""
            case "\\": out += "\\\\"
            case "\u{08}": out += "\\b"
            case "\u{0C}": out += "\\f"
            case "\n": out += "\\n"
            case "\r": out += "\\r"
            case "\t": out += "\\t"
            default:
                if u.value < 0x20 { out += String(format: "\\u%04x", u.value) } else { out.unicodeScalars.append(u) }
            }
        }
        return out + "\""
    }

    static func toBase64Url(_ s: String) -> String {
        var b = Data(s.utf8).base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
        while b.hasSuffix("=") { b.removeLast() }
        return b
    }

    public static func encode(_ day: WorkoutDay) -> String {
        let rows = day.exercises.map { "[\(jsonString($0.name)),\($0.sets),\($0.repLow ?? 0),\($0.repHigh ?? 0)]" }
        return toBase64Url("{\"v\":1,\"l\":\(jsonString(day.label)),\"g\":\(jsonString(day.muscleGroups)),\"x\":[\(rows.joined(separator: ","))]}")
    }

    /// The link a QR code carries. `origin` is the web app's origin — the same
    /// link opens the PWA in a browser and (as a universal link) the app.
    public static func url(_ day: WorkoutDay, origin: String) -> String { "\(origin)/#share=\(encode(day))" }

    // MARK: decode

    private indirect enum Node: Decodable {
        case null, bool(Bool), number(Double), string(String), array([Node]), object([String: Node])
        init(from decoder: Decoder) throws {
            let c = try decoder.singleValueContainer()
            if c.decodeNil() { self = .null }
            else if let b = try? c.decode(Bool.self) { self = .bool(b) }
            else if let n = try? c.decode(Double.self) { self = .number(n) }
            else if let s = try? c.decode(String.self) { self = .string(s) }
            else if let a = try? c.decode([Node].self) { self = .array(a) }
            else { self = .object(try c.decode([String: Node].self)) }
        }
    }

    /// `String.prototype.slice(0, n)`: n UTF-16 units.
    static func sliceUTF16(_ s: String, _ n: Int) -> String {
        let u = Array(s.utf16)
        return u.count <= n ? s : String(decoding: u.prefix(n), as: UTF16.self)
    }

    static func clampInt(_ n: Double, _ lo: Int, _ hi: Int) -> Int {
        let r = JS.round(n)
        return r >= Double(hi) ? hi : r <= Double(lo) ? lo : Int(r)
    }

    static func fromBase64Url(_ s: String) -> Data? {
        guard s.range(of: "^[A-Za-z0-9_-]*=*$", options: .regularExpression) != nil else { return nil }
        var b = s.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while b.hasSuffix("=") { b.removeLast() }
        if b.count % 4 == 1 { return nil }
        b += String(repeating: "=", count: (4 - b.count % 4) % 4)
        return Data(base64Encoded: b)
    }

    /// Nil for anything that is not a well-formed v1 payload. Hostile values
    /// are clamped, never trusted: a QR code is input from a stranger.
    public static func decode(_ encoded: String) -> SharedWorkout? {
        guard let data = fromBase64Url(encoded),
              let root = try? JSONDecoder().decode(Node.self, from: data),
              case .object(let p) = root,
              case .number(let v)? = p["v"], v == 1,
              case .string(let l)? = p["l"], case .string(let g)? = p["g"],
              case .array(let x)? = p["x"], !x.isEmpty, x.count <= 30 else { return nil }
        var exercises: [SharedExercise] = []
        for row in x {
            guard case .array(let r) = row, r.count >= 4,
                  case .string(let rawName) = r[0], case .number(let sets) = r[1],
                  case .number(let lo) = r[2], case .number(let hi) = r[3] else { return nil }
            let name = rawName.trimmingCharacters(in: .whitespacesAndNewlines)
            if name.isEmpty { return nil }
            // 0/0 is the "not prescribed" sentinel; anything else is a real (if hostile) range.
            let prescribed = !(lo == 0 && hi == 0)
            exercises.append(SharedExercise(name: sliceUTF16(name, 80), sets: clampInt(sets, 1, 10),
                                            repLow: prescribed ? clampInt(lo, 1, 100) : nil,
                                            repHigh: prescribed ? clampInt(hi, 1, 100) : nil))
        }
        return SharedWorkout(label: sliceUTF16(l, 60), muscleGroups: sliceUTF16(g, 80), exercises: exercises)
    }

    /// The payload inside a scanned link or opened URL (`…/#share=<payload>`), if it decodes.
    public static func payload(fromURL url: String) -> SharedWorkout? {
        guard let r = url.range(of: "#share=") else { return nil }
        return decode(String(url[r.upperBound...]))
    }

    // MARK: pending share (survives sign-in)

    /// Stash a share that arrived before the user could act on it (not signed in yet).
    public static func stashPending(_ encoded: String, store: KeyValueStore = LiftLogEnv.store) {
        if decode(encoded) != nil { store.setItem(pendingKey, encoded) }
    }

    public static func pending(store: KeyValueStore = LiftLogEnv.store) -> SharedWorkout? {
        guard let raw = store.getItem(pendingKey) else { return nil }
        let shared = decode(raw)
        if shared == nil { store.removeItem(pendingKey) }
        return shared
    }

    public static func clearPending(store: KeyValueStore = LiftLogEnv.store) { store.removeItem(pendingKey) }

    // MARK: import

    /// Resolve shared names against the recipient's library and the catalog, so
    /// a shared "Bench Press" lands on the id their history is logged under.
    /// Pure lookup — previewing a share writes nothing.
    public static func resolve(_ shared: SharedWorkout) -> [ResolvedSharedExercise] {
        shared.exercises.map { se in
            if let match = ProgramStore.findExerciseByName(se.name) {
                return ResolvedSharedExercise(exercise: Exercise(id: match.id, name: match.name, sets: se.sets, repLow: se.repLow, repHigh: se.repHigh), existing: true)
            }
            return ResolvedSharedExercise(exercise: Exercise(id: ProgramStore.generateExerciseId(se.name), name: se.name, sets: se.sets,
                                                             repLow: se.repLow, repHigh: se.repHigh), existing: false)
        }
    }

    /// Materialize a shared workout as a day owned by the recipient: every
    /// exercise joins their library (lifting tombstones; no-op if present).
    public static func accept(_ shared: SharedWorkout, dayId: Int, label: String? = nil) -> WorkoutDay {
        var exercises: [Exercise] = []
        var seen = Set<String>()
        for r in resolve(shared) where !seen.contains(r.exercise.id) {
            seen.insert(r.exercise.id)
            ProgramStore.addToExerciseLibrary(LibraryExercise(id: r.exercise.id, name: r.exercise.name))
            exercises.append(r.exercise)
        }
        return WorkoutDay(id: dayId, label: label ?? shared.label, muscleGroups: shared.muscleGroups, exercises: exercises)
    }
}
