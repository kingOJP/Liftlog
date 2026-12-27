import SwiftUI
import LiftLogCore

/// THE exercise picker (AddExercisePanel.tsx): searches the user's library plus
/// the whole catalog, narrowable by primary muscle; a typed name that matches
/// nothing creates a new exercise, dosed by the coach for the active plan.
struct AddExerciseSheet: View {
    let exclude: Set<String>
    let snapshot: TrainingSnapshot?
    var title = "Add exercise"
    /// Dose for this goal/level instead of the active plan's — the plan wizard
    /// passes the goal being planned, which isn't stored until activation.
    var goal: Goal?? = .none
    var experience: ExperienceLevel? = nil
    let onAdd: (Exercise) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var muscle: MuscleGroup?
    @State private var pool: [(ex: LibraryExercise, primary: MuscleGroup?)] = []

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        chip("All", active: muscle == nil) { muscle = nil }
                        ForEach(muscles, id: \.self) { m in chip(m.rawValue, active: muscle == m) { muscle = muscle == m ? nil : m } }
                    }
                    .padding(.horizontal, 16).padding(.vertical, 10)
                }
                List {
                    if !query.trimmingCharacters(in: .whitespaces).isEmpty, !exactMatch {
                        Button { create() } label: {
                            Label("Create “\(query.trimmingCharacters(in: .whitespaces))”", systemImage: "plus.circle.fill").foregroundStyle(Theme.accentBright)
                        }
                    }
                    ForEach(results.prefix(40), id: \.ex.id) { r in
                        Button { pick(r.ex) } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(r.ex.name).foregroundStyle(Theme.text)
                                    let detail = [r.primary?.rawValue, Catalog.levelLabel(r.ex.id)].compactMap { $0 }.joined(separator: " · ")
                                    if !detail.isEmpty { Text(detail).font(.caption).foregroundStyle(Theme.muted) }
                                }
                                Spacer()
                                Image(systemName: "plus").foregroundStyle(Theme.faint)
                            }
                        }
                    }
                    if results.count > 40 { Text("Keep typing to narrow \(results.count) matches").font(.caption).foregroundStyle(Theme.faint) }
                }
                .listStyle(.plain)
                .scrollContentBackground(.hidden)
            }
            .screenBackground()
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search or type a new exercise")
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .onAppear { reload() }
        }
    }

    private func reload() {
        pool = ProgramStore.pickableExercises().map { ($0, Catalog.getExerciseMeta($0.id).primaryMuscle) }
    }

    private var muscles: [MuscleGroup] {
        let present = Set(pool.compactMap(\.primary))
        return MuscleGroup.allCases.filter { present.contains($0) }
    }

    private var results: [(ex: LibraryExercise, primary: MuscleGroup?)] {
        pool.filter { !exclude.contains($0.ex.id) && Search.matches($0.ex.name, query) && (muscle == nil || $0.primary == muscle) }
    }

    private var exactMatch: Bool {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return pool.contains { $0.ex.name.trimmingCharacters(in: .whitespaces).lowercased() == q }
    }

    private func pick(_ ex: LibraryExercise) {
        ProgramStore.addToExerciseLibrary(LibraryExercise(id: ex.id, name: ex.name))
        onAdd(Prescribe.slotFor(ex.id, ex.name, PrescribeOptions(snapshot: snapshot, goal: goal, experience: experience)))
    }

    private func create() {
        let name = query.trimmingCharacters(in: .whitespaces)
        guard !name.isEmpty else { return }
        if let existing = ProgramStore.findExerciseByName(name) { pick(existing); return }
        let id = ProgramStore.generateExerciseId(name)
        ProgramStore.addToExerciseLibrary(LibraryExercise(id: id, name: name))
        onAdd(Prescribe.slotFor(id, name, PrescribeOptions(snapshot: snapshot, goal: goal, experience: experience)))
    }

    private func chip(_ title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(.caption.weight(.semibold))
                .padding(.horizontal, 12).padding(.vertical, 7)
                .background(Capsule().fill(active ? Theme.accent.opacity(0.9) : Theme.input))
                .foregroundStyle(active ? .white : Theme.muted)
        }
        .buttonStyle(.plain)
    }
}

/// Assemble a one-off workout (QuickWorkoutView.tsx), then start it.
struct QuickWorkoutBuilder: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let onStart: (WorkoutDay) -> Void
    @State private var picked: [Exercise] = []
    @State private var adding = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                if picked.isEmpty {
                    ContentUnavailableView("No exercises yet", systemImage: "dumbbell", description: Text("Add a few exercises and start logging. Quick workouts count toward your history and coaching like any other session."))
                } else {
                    List {
                        ForEach(picked) { ex in
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(ProgramMath.slotDisplayName(ex)).foregroundStyle(Theme.text)
                                        .lineLimit(nil).fixedSize(horizontal: false, vertical: true)
                                    Text(ProgramMath.prescriptionLabel(ex)).font(.caption).foregroundStyle(Theme.muted)
                                }
                                Spacer()
                            }
                        }
                        .onDelete { picked.remove(atOffsets: $0) }
                        .onMove { picked.move(fromOffsets: $0, toOffset: $1) }
                    }
                    .listStyle(.plain).scrollContentBackground(.hidden)
                }
                VStack(spacing: 10) {
                    Button { adding = true } label: { Label("Add exercise", systemImage: "plus") }.buttonStyle(SecondaryButtonStyle())
                    Button("Start workout") { onStart(QuickWorkout.day(picked)) }.buttonStyle(PrimaryButtonStyle()).disabled(picked.isEmpty)
                }
                .padding(16)
            }
            .screenBackground()
            .navigationTitle("Quick workout")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .sheet(isPresented: $adding) {
                AddExerciseSheet(exclude: Set(picked.map(\.id)), snapshot: model.snapshot()) { ex in
                    adding = false
                    if !picked.contains(where: { $0.id == ex.id }) { picked.append(ex) }
                }
            }
        }
    }
}
