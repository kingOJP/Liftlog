import Foundation

/// instructions.ts — how to do each exercise: a setup line, three to five cues
/// in coaching order, and the common faults. Compiled, app-owned, never synced
/// (the same footing as difficulty); text only, so it works offline in a gym.
public struct ExerciseInstructions: Codable, Hashable, Sendable {
    /// where you stand / sit / grip before the first rep
    public var setup: String
    /// what to do and feel, in order
    public var cues: [String]
    /// the common ways it goes wrong
    public var faults: [String]?
}

public enum Instructions {
    static let table: [String: ExerciseInstructions] = {
        (try? JSONDecoder().decode([String: ExerciseInstructions].self, from: Data(InstructionsData.json.utf8))) ?? [:]
    }()

    /// Catalog ids with an entry.
    public static var instructedIds: Set<String> { Set(table.keys) }

    /// Instructions for an exercise, resolving timestamped custom copies of a
    /// catalog exercise (back-extensions-1782… → back-extensions). Nil for a
    /// custom exercise with no catalog namesake — the UI says "No instructions
    /// yet" rather than inventing something.
    public static func instructionsFor(_ id: String) -> ExerciseInstructions? {
        if let direct = table[id] { return direct }
        guard let def = Catalog.catalogDefFor(id) else { return nil }
        return table[def.id]
    }
}
