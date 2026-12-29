import SwiftUI
import LiftLogCore

/// The logging screen. One exercise card is open at a time; Finish sits at
/// the end of the list; the rest timer hugs the bottom edge.
struct WorkoutView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let route: WorkoutRoute
    let onComplete: () -> Void

    @State private var session: WorkoutSession
    @State private var showAdd = false
    @State private var noteOpen = false
    @State private var confirmLeave = false
    @State private var historyFor: Exercise?

    init(route: WorkoutRoute, onComplete: @escaping () -> Void) {
        self.route = route
        self.onComplete = onComplete
        _session = State(initialValue: WorkoutSession(route: route))
    }

    var body: some View {
        Group {
            if let conflict = session.conflict {
                conflictView(conflict)
            } else {
                content
            }
        }
        .screenBackground()
        .navigationTitle(session.day.label)
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(true)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { back() } label: { Label("Back", systemImage: "chevron.left") }
            }
            ToolbarItem(placement: .principal) {
                VStack(spacing: 0) {
                    Text(session.isEditMode ? "Edit session" : session.day.label).font(.headline).foregroundStyle(Theme.text)
                    Text(session.day.muscleGroups).font(.caption).foregroundStyle(Theme.muted)
                }
            }
        }
        .toolbarBackground(Theme.bg.opacity(0.9), for: .navigationBar)
        .onAppear {
            model.workoutOpen = true
            session.load(store: model.store)
            noteOpen = !session.note.isEmpty
        }
        .onDisappear { model.workoutOpen = false }
        // An alert, not a confirmation dialog: anchored to the toolbar button the
        // dialog becomes a popover that drops its cancel action.
        .alert("Leave this workout?", isPresented: $confirmLeave) {
            Button("Leave — my sets are saved") { dismiss() }
            Button("Discard this workout", role: .destructive) { session.discardAndLeave(); dismiss() }
            Button("Keep logging", role: .cancel) {}
        } message: {
            Text("Your \(Fmt.plural(session.totalSets, "logged set")) \(session.totalSets == 1 ? "stays" : "stay") in the draft — resume from Today any time.")
        }
        .sheet(isPresented: $showAdd) {
            AddExerciseSheet(exclude: Set(session.allExercises.map(\.id)), snapshot: session.snapshot, goal: sideGoal) { ex in
                showAdd = false
                session.addExercise(ex)
            }
        }
        .sheet(item: $historyFor) { ex in ExerciseHistorySheet(exerciseId: ex.id, name: ex.name) }
    }

    /// A side program's own goal, or unset for the active plan's.
    private var sideGoal: Goal?? { session.side.map { Optional($0.goal) } }

    private func back() {
        if !session.isEditMode && session.totalSets > 0 { confirmLeave = true } else { dismiss() }
    }

    private var content: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 12) {
                    if session.isEditMode, session.originalCompletedAt != nil {
                        DatePicker("Workout date", selection: Bindable(session).editDate, in: ...Date(), displayedComponents: .date)
                            .foregroundStyle(Theme.text).card(padding: 12)
                    }
                    if session.restoredDraft {
                        HStack {
                            Text("Restored your in-progress workout — keep logging or discard it").font(.footnote).foregroundStyle(Theme.text)
                            Spacer()
                            Button("Discard") { session.discardRestoredDraft() }.font(.footnote.weight(.semibold)).foregroundStyle(Theme.red)
                        }
                        .padding(12).background(RoundedRectangle(cornerRadius: 12).fill(Theme.amber.opacity(0.12)))
                    }
                    if !session.isEditMode, let phase = session.phase, PlanMath.isEasyPhase(phase) {
                        let info = PlanMath.phaseInfo(phase)
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(info.label) week").font(.footnote.weight(.semibold)).foregroundStyle(Theme.greenBright)
                            Text(info.blurb + (phase == .intro
                                ? " — easy loads on purpose. A first-time lift keeps the weight you pick; a known one sits well under your working weight."
                                : " — the lighter targets are the plan working, not you slacking."))
                                .font(.caption).foregroundStyle(Theme.muted)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12).background(RoundedRectangle(cornerRadius: 12).fill(Theme.green.opacity(0.12)))
                    }
                    if !session.isEditMode, !session.openChanges.isEmpty, !session.planDismissed { coachBanner }

                    ForEach(session.allExercises, id: \.id) { ex in
                        let isAdded = session.added.contains { $0.id == ex.id }
                        ExerciseCardView(
                            exercise: ex, entries: session.entries(ex.id), context: session.contexts[ex.id],
                            expanded: session.activeId == ex.id, editMode: session.isEditMode,
                            onToggle: { withAnimation(.snappy(duration: 0.25)) { session.activeId = session.activeId == ex.id ? nil : ex.id } },
                            onLog: { session.logSet(ex.id, $0) },
                            onEdit: { session.editSet(ex.id, $0, $1) },
                            onDelete: { session.deleteSet(ex.id, $0) },
                            onRemove: isAdded ? { session.removeAdded(ex.id) } : nil,
                            onRegress: { s in session.addExercise(Prescribe.slotFor(s.exercise.id, s.exercise.name, PrescribeOptions(snapshot: session.snapshot, goal: sideGoal))) },
                            onHistory: { historyFor = ex })
                        .id(ex.id)
                    }

                    Button { showAdd = true } label: { Label("Add exercise", systemImage: "plus") }
                        .buttonStyle(SecondaryButtonStyle())

                    if noteOpen {
                        VStack(alignment: .leading, spacing: 6) {
                            SectionLabel("Session notes")
                            TextField("How did it go? Sleep, soreness, a cue that clicked…", text: Bindable(session).note, axis: .vertical)
                                .lineLimit(2...6).foregroundStyle(Theme.text)
                                .onChange(of: session.note) { _, _ in session.noteChanged() }
                        }
                        .card(padding: 12)
                    } else {
                        Button("＋ Add a note") { noteOpen = true }.font(.footnote).foregroundStyle(Theme.muted)
                    }

                    VStack(spacing: 8) {
                        if let err = session.saveError {
                            Text("Couldn't save: \(err). Your sets are still here — try again.").font(.footnote).foregroundStyle(Theme.red)
                        }
                        Button(session.finishing ? "Saving…" : session.isEditMode ? "Save changes" : "Finish workout") {
                            if session.finish(store: model.store) {
                                Haptics.success()
                                model.localChanged()
                                onComplete()
                            } else { Haptics.warning() }
                        }
                        .buttonStyle(PrimaryButtonStyle(tone: Theme.green))
                        .disabled(session.totalSets == 0 || session.finishing)
                    }
                    .padding(.top, 8)
                }
                .padding(16)
                .padding(.bottom, session.restRunId > 0 ? 110 : 24)
            }
            .onChange(of: session.activeId) { _, id in
                if let id { withAnimation { proxy.scrollTo(id, anchor: .top) } }
            }
            .safeAreaInset(edge: .bottom) {
                if !session.isEditMode, session.restRunId > 0 {
                    RestTimerView(runId: session.restRunId) { session.dismissRest() }
                        .padding(.horizontal, 12).padding(.bottom, 6)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(.snappy, value: session.restRunId > 0)
            .scrollDismissesKeyboard(.interactively)
        }
    }

    private var coachBanner: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Coach adjusted today's workout").font(.footnote.weight(.semibold)).foregroundStyle(Theme.accentBright)
                Spacer()
                Button { session.planDismissed = true } label: { Image(systemName: "xmark").font(.caption) }.foregroundStyle(Theme.muted)
            }
            ForEach(session.openChanges, id: \.key) { c in
                VStack(alignment: .leading, spacing: 6) {
                    Text("\(c.exerciseName): \(c.fromSets) → \(c.toSets) sets").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    Text(c.reason).font(.caption).foregroundStyle(Theme.muted)
                    HStack {
                        Button("Keep it for this block") { session.decideCoachChange(c.key, accepted: true) }
                            .font(.caption.weight(.semibold)).foregroundStyle(.white)
                            .padding(.horizontal, 10).padding(.vertical, 6).background(Capsule().fill(Theme.accent))
                        Button("Not this block") { session.decideCoachChange(c.key, accepted: false) }
                            .font(.caption.weight(.semibold)).foregroundStyle(Theme.text)
                            .padding(.horizontal, 10).padding(.vertical, 6).background(Capsule().fill(Theme.input))
                    }
                }
            }
        }
        .card(highlighted: true, padding: 12)
    }

    private func conflictView(_ conflict: DraftSession) -> some View {
        let count = conflict.setCount
        let label = conflict.day?.label ?? (conflict.dayId < 0 ? "Quick workout" : "Day \(conflict.dayId)")
        return VStack(alignment: .leading, spacing: 14) {
            Eyebrow("Unfinished workout", tone: Theme.amber)
            Text("You have an unfinished \(label) workout").font(.title3.weight(.bold)).foregroundStyle(Theme.text)
            Text("\(count == 1 ? "1 logged set from earlier is" : "\(count) logged sets from earlier are") waiting. Starting \(session.day.label) now would replace \(count == 1 ? "it" : "them").")
                .font(.subheadline).foregroundStyle(Theme.muted)
            Button("Resume \(label)") {
                // Pop back; Today's resume card opens the right day with the draft intact.
                dismiss()
            }
            .buttonStyle(PrimaryButtonStyle())
            Button("Discard it and start \(session.day.label)", role: .destructive) { session.discardConflictAndStart() }
                .buttonStyle(SecondaryButtonStyle(tone: Theme.red))
            Spacer()
        }
        .padding(20)
    }
}

extension Exercise: @retroactive Identifiable {}
