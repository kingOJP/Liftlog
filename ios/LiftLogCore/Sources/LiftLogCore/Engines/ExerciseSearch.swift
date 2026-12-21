import Foundation

/// search.ts — exercise name search shared by every list and picker:
/// case-insensitive, every typed word must appear somewhere in the name, in
/// any order ("row cable" finds "Seated Cable Row").
public enum ExerciseSearch {
    public static func matches(_ name: String, _ query: String) -> Bool {
        let words = query.lowercased().split(whereSeparator: { $0.isWhitespace })
        if words.isEmpty { return true }
        let hay = name.lowercased()
        return words.allSatisfy { hay.contains($0) }
    }

    public static func filter<T>(_ list: [T], _ query: String, name: (T) -> String) -> [T] {
        list.filter { matches(name($0), query) }
    }

    public static func filter(_ list: [LibraryExercise], _ query: String) -> [LibraryExercise] {
        filter(list, query, name: \.name)
    }
}

/// quickWorkout.ts — a one-off session logged without a plan, under a reserved
/// negative dayId so it can never collide with a program day (positive).
public enum QuickWorkout {
    public static let dayId = -2

    public static func isQuickWorkout(_ dayId: Int) -> Bool { dayId == Self.dayId }

    public static func day(_ exercises: [Exercise]) -> WorkoutDay {
        WorkoutDay(id: dayId, label: "Quick Workout", muscleGroups: "One-off session", exercises: exercises)
    }
}
