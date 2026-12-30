import SwiftUI
import LiftLogCore

/// Every past session (HistoryView.tsx), newest first, with its sets; edit
/// opens the workout screen in edit mode, delete records a synced tombstone.
struct HistoryView: View {
    @Environment(AppModel.self) private var model
    @State private var path: [WorkoutRoute] = []
    @State private var entries: [(session: Session, sets: [SetLog])] = []
    @State private var expanded: Set<Int> = []
    @State private var toDelete: Session?
    @State private var unit = Units.getWeightUnit()
    /// Every day a past workout can belong to: the program's, and those of programs beside it.
    @State private var days: [WorkoutDay] = []

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if entries.isEmpty {
                    ContentUnavailableView("No workouts logged yet", systemImage: "clock.arrow.circlepath",
                                           description: Text("Finish a workout and it shows up here."))
                } else {
                    ScrollView {
                        LazyVStack(spacing: 10) {
                            ForEach(entries, id: \.session.id) { e in card(e.session, e.sets) }
                        }
                        .padding(16)
                    }
                }
            }
            .screenBackground()
            .navigationTitle("History")
            .navigationDestination(for: WorkoutRoute.self) { route in WorkoutView(route: route) { path.removeAll() } }
            .task(id: model.dataVersion) { reload() }
            .onChange(of: path) { _, p in model.workoutOpen = !p.isEmpty }
            .confirmationDialog("Delete this workout?", isPresented: Binding(get: { toDelete != nil }, set: { if !$0 { toDelete = nil } }), titleVisibility: .visible) {
                Button("Delete workout", role: .destructive) {
                    if let s = toDelete, let sync = model.sync { try? sync.deleteSession(s); model.localChanged() }
                    toDelete = nil
                }
                Button("Keep it", role: .cancel) { toDelete = nil }
            } message: { Text("It is removed from every device on the next sync. This can't be undone.") }
        }
    }

    private func reload() {
        let snap = model.snapshot()
        entries = snap.sessions.map { ($0, snap.allSetsBySession[$0.id ?? -1] ?? []) }
        unit = Units.getWeightUnit()
        days = model.program + SidePrograms.namedDays()
    }

    private func card(_ session: Session, _ sets: [SetLog]) -> some View {
        let id = session.id ?? -1
        let isOpen = expanded.contains(id)
        let day = days.first { $0.id == session.dayId }
        var grouped: [String: [SetLog]] = [:]
        var seen: [String] = []
        for s in sets { if grouped[s.exerciseId] == nil { seen.append(s.exerciseId) }; grouped[s.exerciseId, default: []].append(s) }
        let dayOrder = day?.exercises.map(\.id) ?? []
        let ordered = dayOrder.filter { grouped[$0] != nil } + seen.filter { !dayOrder.contains($0) }
        return VStack(alignment: .leading, spacing: 0) {
            Button { withAnimation(.snappy(duration: 0.2)) { if isOpen { expanded.remove(id) } else { expanded.insert(id) } } } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(Fmt.relativeDay(Analytics.sessionTimestamp(session))).font(.headline).foregroundStyle(Theme.text)
                        Text(Fmt.dayTitle(session, program: days)).font(.subheadline).foregroundStyle(Theme.muted)
                        HStack(spacing: 4) {
                            Text("\(Fmt.plural(ordered.count, "exercise")) · \(Fmt.plural(sets.filter { $0.warmup != true }.count, "set"))")
                            if session.note?.isEmpty == false { Image(systemName: "note.text") }
                            if let d = Analytics.sessionDurationMs(session) { Text("· \(Int(d / 60_000)) min") }
                        }
                        .font(.caption).foregroundStyle(Theme.faint)
                    }
                    Spacer()
                    Image(systemName: "chevron.down").rotationEffect(.degrees(isOpen ? 180 : 0)).font(.caption.weight(.semibold)).foregroundStyle(Theme.faint)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if isOpen {
                VStack(alignment: .leading, spacing: 10) {
                    if let note = session.note, !note.isEmpty { Text(note).font(.footnote).italic().foregroundStyle(Theme.muted) }
                    ForEach(ordered, id: \.self) { exId in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(ProgramStore.getExerciseName(exId)).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                            ForEach(grouped[exId] ?? [], id: \.id) { s in SetRow(set: s, exerciseId: exId, unit: unit) }
                        }
                    }
                    HStack {
                        Button("Edit session") {
                            let d = day ?? WorkoutDay(id: session.dayId, label: Fmt.dayTitle(session, program: []), muscleGroups: "", exercises: [])
                            path.append(WorkoutRoute(day: d, origin: .program, existingSessionId: id))
                        }
                        .buttonStyle(SecondaryButtonStyle())
                        Button("Delete", role: .destructive) { toDelete = session }.buttonStyle(SecondaryButtonStyle(tone: Theme.red)).frame(width: 100)
                    }
                    .padding(.top, 4)
                }
                .padding(.top, 12)
            }
        }
        .card()
    }
}

struct SetRow: View {
    let set: SetLog
    let exerciseId: String
    var unit: WeightUnit = Units.getWeightUnit()
    var body: some View {
        let timed = Catalog.unitFor(exerciseId) == .seconds
        let ext = Variations.isExtension(set.technique)
        HStack(spacing: 10) {
            Text(ext ? "↳ \(Variations.techniqueInfo(set.technique!).short)" : "Set \(set.setNumber)")
                .font(.caption).foregroundStyle(Theme.faint).frame(width: 64, alignment: .leading)
            if timed { Text("\(JS.string(set.reps)) sec").monospacedDigit() }
            else {
                Text(Units.fmtWeight(set.weight, unit)).monospacedDigit()
                Text("\(JS.string(set.reps)) reps").monospacedDigit()
            }
            if set.warmup == true { Text("warm-up").font(.caption2).foregroundStyle(Theme.faint) }
            if let tag = Variations.variationLabel(SetVariation(technique: ext ? nil : set.technique, grip: set.grip, limb: set.limb)) {
                Text(tag).font(.caption2).foregroundStyle(Theme.accentBright)
            }
            Spacer()
        }
        .font(.footnote).foregroundStyle(Theme.text)
        .opacity(set.warmup == true ? 0.65 : 1)
    }
}
