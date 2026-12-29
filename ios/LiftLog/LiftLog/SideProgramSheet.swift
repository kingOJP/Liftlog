import SwiftUI
import LiftLogCore

/// Which program the sheet opens; a nil id puts a new one together by hand.
struct SideProgramRef: Identifiable { let id: String? }

extension WorkoutDay: @retroactive Identifiable {}

/// A program that runs beside the main one (SideProgramView.tsx): its name, its
/// days, and stopping it.
struct SideProgramSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var program: SideProgram?
    @State private var name: String
    @State private var light: Bool
    @State private var editing: WorkoutDay?
    @State private var confirmRemove = false

    init(_ ref: SideProgramRef) {
        let stored = SidePrograms.all().first { $0.id == ref.id }
        _program = State(initialValue: stored)
        _name = State(initialValue: stored?.name ?? "")
        _light = State(initialValue: stored?.light ?? false)
    }

    private var typedName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name, e.g. Mobility", text: $name)
                    Toggle("Easy or mobility work", isOn: $light)
                } header: {
                    if program == nil {
                        Text("Runs next to your main program with its own days, for example two mobility days beside a strength block. Starting or finishing a block doesn’t change it.")
                            .textCase(nil)
                    }
                } footer: {
                    Text("Easy work leaves these sets out of your weekly muscle volume, so the coach doesn’t trim lifting to make room for them.")
                }
                if let program {
                    daysSection(program)
                    statusSection(program)
                } else {
                    Section { Button("Create program") { create() }.disabled(typedName.isEmpty) }
                }
            }
            .scrollContentBackground(.hidden).screenBackground()
            .navigationTitle(program?.name ?? "Second program").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button(program == nil ? "Cancel" : "Done") { dismiss() } }
            }
            .onChange(of: name) { _, _ in
                // Stored as it is typed, synced once when the sheet closes
                guard let id = program?.id, !typedName.isEmpty else { return }
                SidePrograms.update(id, name: typedName)
                reload()
            }
            .onChange(of: light) { _, value in
                guard let id = program?.id else { return }
                SidePrograms.update(id, light: value)
                changed()
            }
            .onDisappear { if program != nil { model.localChanged() } }
            .sheet(item: $editing) { day in
                SideDayEditor(program: program, day: day) { saved in
                    editing = nil
                    guard let id = program?.id else { return }
                    SidePrograms.saveDay(id, saved)
                    changed()
                }
            }
            .confirmationDialog("Remove \(program?.name ?? "")?", isPresented: $confirmRemove, titleVisibility: .visible) {
                Button("Remove", role: .destructive) {
                    guard let id = program?.id else { return }
                    SidePrograms.update(id, status: .removed)
                    changed()
                    dismiss()
                }
            } message: { Text("Your logged workouts are kept.") }
        }
    }

    private func daysSection(_ program: SideProgram) -> some View {
        Section("Days") {
            if program.days.isEmpty {
                Text("No days yet. Add one and it shows up next to your main workouts.").font(.footnote).foregroundStyle(Theme.muted)
            }
            ForEach(Array(program.days.enumerated()), id: \.element.id) { index, day in
                HStack {
                    Button { editing = day } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(day.muscleGroups.isEmpty ? day.label : "\(day.label) — \(day.muscleGroups)").foregroundStyle(Theme.text)
                            Text("\(Fmt.plural(day.exercises.count, "exercise")) · ~\(Int(Coach.estimatedMinutesFor(day))) min").font(.caption).foregroundStyle(Theme.muted)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .buttonStyle(.plain)
                    Menu {
                        Button { move(day.id, by: -1) } label: { Label("Move up", systemImage: "arrow.up") }.disabled(index == 0)
                        Button { move(day.id, by: 1) } label: { Label("Move down", systemImage: "arrow.down") }.disabled(index == program.days.count - 1)
                        Button(role: .destructive) { SidePrograms.removeDay(program.id, day.id); changed() } label: { Label("Remove day", systemImage: "trash") }
                    } label: {
                        Image(systemName: "ellipsis.circle").foregroundStyle(Theme.muted)
                    }
                    .accessibilityLabel("Edit \(day.label)")
                }
            }
            Button { editing = SidePrograms.newDay(program) } label: { Label("Add a day", systemImage: "plus") }
        }
    }

    private func statusSection(_ program: SideProgram) -> some View {
        let blocker = program.status == .stopped ? PlanStore.restartBlocker(program) : nil
        return Section {
            if program.status == .active {
                Button("Stop this program") { SidePrograms.update(program.id, status: .stopped); changed() }
            } else {
                Button("Start it again") { SidePrograms.update(program.id, status: .active); changed() }.disabled(blocker != nil)
                Button("Remove", role: .destructive) { confirmRemove = true }
            }
        } footer: {
            Text(program.status == .active ? "It runs until you stop it. You can start it again any time."
                 : "Stopped. Its days are off Today and your logged workouts are kept." + (blocker.map { " \($0)" } ?? ""))
        }
    }

    private func create() {
        // Nil when another device's second program arrived meanwhile: Journey shows it
        guard let started = SidePrograms.start(name: typedName, light: light) else { return dismiss() }
        program = started
        changed()
    }

    private func move(_ dayId: Int, by dir: Int) {
        guard let id = program?.id else { return }
        SidePrograms.moveDay(id, dayId, by: dir)
        changed()
    }

    private func reload() { program = SidePrograms.all().first { $0.id == program?.id } }

    private func changed() {
        reload()
        model.localChanged()
    }
}

/// One day of a side program (DayEditView.tsx): its name and its exercises.
/// Nothing is stored until Save.
struct SideDayEditor: View {
    let program: SideProgram?
    let day: WorkoutDay
    let onSave: (WorkoutDay) -> Void
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var label: String
    @State private var muscleGroups: String
    @State private var exercises: [Exercise]
    @State private var adding = false
    @State private var dosing: Exercise?

    init(program: SideProgram?, day: WorkoutDay, onSave: @escaping (WorkoutDay) -> Void) {
        self.program = program
        self.day = day
        self.onSave = onSave
        _label = State(initialValue: day.label)
        _muscleGroups = State(initialValue: day.muscleGroups)
        _exercises = State(initialValue: day.exercises)
    }

    private var edited: WorkoutDay {
        var d = day
        let typed = label.trimmingCharacters(in: .whitespacesAndNewlines)
        d.label = typed.isEmpty ? day.label : typed
        d.muscleGroups = muscleGroups
        d.exercises = exercises
        return d
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name, e.g. Day 1", text: $label)
                    TextField("What it trains, e.g. Hips and ankles", text: $muscleGroups)
                }
                Section {
                    ForEach(Array(exercises.enumerated()), id: \.element.id) { index, ex in row(ex, index) }
                    Button { adding = true } label: { Label("Add exercise", systemImage: "plus") }
                } header: {
                    Text("Exercises")
                } footer: {
                    if exercises.isEmpty { Text("Add an exercise to save this day.") }
                }
            }
            .scrollContentBackground(.hidden).screenBackground()
            .navigationTitle(program?.name ?? "Day").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { onSave(edited) }.disabled(exercises.isEmpty) }
            }
            .interactiveDismissDisabled(edited != day)
            .sheet(isPresented: $adding) {
                AddExerciseSheet(exclude: Set(exercises.map(\.id)), snapshot: model.snapshot(), goal: .some(program?.goal)) { ex in
                    adding = false
                    if !exercises.contains(where: { $0.id == ex.id }) { exercises.append(ex) }
                }
            }
            .sheet(item: $dosing) { ex in
                DoseSheet(exercise: ex) { changed in
                    dosing = nil
                    if let i = exercises.firstIndex(where: { $0.id == changed.id }) { exercises[i] = changed }
                }
                .presentationDetents([.medium])
            }
        }
    }

    private func row(_ ex: Exercise, _ index: Int) -> some View {
        HStack {
            Button { dosing = ex } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(ProgramMath.slotDisplayName(ex)).foregroundStyle(Theme.text)
                        .lineLimit(nil).fixedSize(horizontal: false, vertical: true)
                    Text(ProgramMath.prescriptionLabel(ex) + (ex.repLow != nil && Catalog.isTimedExercise(ex.id) ? "s" : ""))
                        .font(.caption).monospacedDigit().foregroundStyle(Theme.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Change sets and reps")
            Menu {
                Button { dosing = ex } label: { Label("Sets and reps", systemImage: "number") }
                Button { exercises.swapAt(index, index - 1) } label: { Label("Move up", systemImage: "arrow.up") }.disabled(index == 0)
                Button { exercises.swapAt(index, index + 1) } label: { Label("Move down", systemImage: "arrow.down") }.disabled(index == exercises.count - 1)
                Button(role: .destructive) { exercises.removeAll { $0.id == ex.id } } label: { Label("Remove", systemImage: "trash") }
            } label: {
                Image(systemName: "ellipsis.circle").foregroundStyle(Theme.muted)
            }
            .accessibilityLabel("Edit \(ex.name)")
        }
    }
}

/// Sets and rep range for one slot. Changed numbers are the user's own
/// (`rangeSource: .user`), so the coach progresses inside them.
struct DoseSheet: View {
    let exercise: Exercise
    let onSave: (Exercise) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var sets: Int
    @State private var low: Int
    @State private var high: Int
    /// What the steppers opened on: a slot with no range keeps none unless one is set here.
    private let opened: ClosedRange<Int>

    init(exercise: Exercise, onSave: @escaping (Exercise) -> Void) {
        self.exercise = exercise
        self.onSave = onSave
        let timed = Catalog.isTimedExercise(exercise.id)
        _sets = State(initialValue: exercise.sets)
        let from = exercise.repLow ?? (timed ? 20 : 8)
        let to = Swift.max(from, exercise.repHigh ?? (timed ? 40 : 12))
        opened = from...to
        _low = State(initialValue: from)
        _high = State(initialValue: to)
    }

    var body: some View {
        let timed = Catalog.isTimedExercise(exercise.id)
        let step = timed ? 5 : 1
        NavigationStack {
            Form {
                Stepper(Fmt.plural(sets, "set"), value: $sets, in: 1...Swift.max(Dosage.maxSets, exercise.sets))
                Stepper("From \(low) \(timed ? "seconds" : "reps")", value: $low, in: 1...600, step: step)
                Stepper("To \(high) \(timed ? "seconds" : "reps")", value: $high, in: 1...600, step: step)
            }
            .scrollContentBackground(.hidden).screenBackground()
            .navigationTitle(exercise.name).navigationBarTitleDisplayMode(.inline)
            .onChange(of: low) { _, value in if high < value { high = value } }
            .onChange(of: high) { _, value in if low > value { low = value } }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { onSave(dosed) } }
            }
        }
    }

    private var dosed: Exercise {
        var ex = exercise
        ex.sets = sets
        if low != opened.lowerBound || high != opened.upperBound {
            ex.repLow = low
            ex.repHigh = high
            ex.rangeSource = .user
        }
        if ex != exercise { ex.loading = nil }
        return ex
    }
}
