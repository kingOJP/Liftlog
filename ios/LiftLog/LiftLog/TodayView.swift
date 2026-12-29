import SwiftUI
import LiftLogCore

/// The dashboard (Dashboard.tsx): this week at a glance, the coach's next
/// workout, an unfinished draft to resume, and the week's scheduled days.
struct TodayView: View {
    @Environment(AppModel.self) private var model
    let switchTab: (AppTab) -> Void

    @State private var path: [WorkoutRoute] = []
    @State private var coaching: Coaching?
    @State private var completedDayIds: Set<Int> = []
    /// Programs running beside the main one: same week, their own days.
    @State private var side: [SideProgram] = []
    @State private var retrying = false
    @State private var quickSheet = false
    @State private var planning = false
    @State private var sideSheet: SideProgramRef?
    @State private var confirmDiscard: DraftSession?

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(spacing: 14) {
                    syncBanner
                    weekAndNextUp
                    if let draft = DraftStore.unfinished() { resumeCard(draft) }
                    if model.program.isEmpty && model.syncStatus.accountNotLoaded {
                        notLoadedCard
                    } else if model.program.isEmpty {
                        getStartedCard
                    } else {
                        daysSection
                    }
                    ForEach(side, id: \.id) { sideSection($0) }
                    if side.isEmpty && !model.program.isEmpty {
                        Button("Run a second program alongside this one") { sideSheet = SideProgramRef(id: nil) }
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.accentBright)
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    journeyStrip
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 32)
            }
            .screenBackground()
            .navigationTitle("Today")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { quickSheet = true } label: { Image(systemName: "plus.circle") }
                        .accessibilityLabel("Quick workout")
                }
            }
            .navigationDestination(for: WorkoutRoute.self) { route in
                WorkoutView(route: route) { path.removeAll() }
            }
            .sheet(isPresented: $quickSheet) {
                QuickWorkoutBuilder { day in
                    quickSheet = false
                    path.append(WorkoutRoute(day: day, origin: .quick))
                }
            }
            .fullScreenCover(isPresented: $planning) { PlanSetupView() }
            .sheet(item: $sideSheet) { SideProgramSheet($0) }
            .task(id: model.dataVersion) { reload() }
            .onChange(of: path) { _, p in model.workoutOpen = !p.isEmpty }
            .confirmationDialog("Discard the unfinished workout?", isPresented: Binding(get: { confirmDiscard != nil }, set: { if !$0 { confirmDiscard = nil } }),
                                titleVisibility: .visible) {
                Button("Discard \(Fmt.plural(confirmDiscard?.setCount ?? 0, "logged set"))", role: .destructive) {
                    DraftStore.clear(); confirmDiscard = nil; model.refreshFromStore()
                }
                Button("Keep it", role: .cancel) { confirmDiscard = nil }
            }
        }
    }

    private func reload() {
        let snap = model.snapshot()
        let weekStart = PlanMath.mondayOf(LiftLogEnv.now())
        completedDayIds = Set(snap.sessions.filter { Analytics.sessionTimestamp($0) >= weekStart }.map(\.dayId))
        side = SidePrograms.running()
        coaching = Insights.computeCoaching(model.program, snap, phase: PlanStore.getActivePhase(), goal: PlanStore.getTrainingGoal(),
                                            phaseOf: PlanStore.getPhaseResolver(), experience: PlanStore.getProfileOrDefault().experience,
                                            decisions: PlanStore.getCoachDecisions(),
                                            rulesRun: Loading.rulesInForce(model.program, PlanStore.getActiveWeek()), gear: PlanStore.getGear(),
                                            side: side)
    }

    // MARK: pieces

    private var scheduled: [WorkoutDay] {
        let phase = PlanStore.getActivePhase()
        return model.program.filter { ProgramMath.dayInPhase($0, phase) }
    }

    /// Every day that can be opened from here, by its own id.
    private func findDay(_ id: Int) -> WorkoutDay? {
        model.program.first { $0.id == id } ?? SidePrograms.namedDays().first { $0.id == id && !$0.exercises.isEmpty }
    }

    @ViewBuilder private var syncBanner: some View {
        let s = model.syncStatus
        if model.user == nil {
            EmptyView()
        } else if s.authExpired {
            banner("Signed out — sign in again to keep syncing", tone: Theme.amber) { switchTab(.settings) }
        } else if s.syncTrouble {
            banner(s.describe(), tone: Theme.amber) { Task { await model.syncNow() } }
        } else if s.hasUnpushed && !model.isSyncing {
            banner("Changes waiting to upload — tap to retry", tone: Theme.muted) { Task { await model.pushNowIfPossible() } }
        }
    }

    private func banner(_ text: String, tone: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(systemName: "arrow.triangle.2.circlepath").foregroundStyle(tone)
                Text(text).font(.footnote).foregroundStyle(Theme.text).multilineTextAlignment(.leading)
                Spacer()
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Theme.faint)
            }
            .padding(12)
            .background(RoundedRectangle(cornerRadius: 12).fill(tone.opacity(0.12)))
        }
        .buttonStyle(.plain)
    }

    private var weekSummary: some View {
        HStack(spacing: 12) {
            Image(systemName: "calendar").font(.title3).foregroundStyle(Theme.accentBright)
                .frame(width: 40, height: 40).background(RoundedRectangle(cornerRadius: 12).fill(Theme.accent.opacity(0.14)))
            VStack(alignment: .leading, spacing: 2) {
                Text(ProgramMath.getWeekDateRange()).font(.headline).foregroundStyle(Theme.text)
                Text("This week").font(.caption).foregroundStyle(Theme.muted)
            }
            Spacer()
            let sideDayIds = Set(side.flatMap(\.days).map(\.id))
            let planned = scheduled.count + sideDayIds.count
            if planned > 0 {
                // A stopped program's workout this week isn't one of this week's
                let doneCount = completedDayIds.filter { !SidePrograms.isSideDay($0) || sideDayIds.contains($0) }.count
                let done = doneCount >= planned
                Text("\(doneCount) of \(planned) done")
                    .font(.footnote.weight(.semibold)).monospacedDigit()
                    .foregroundStyle(done ? Theme.greenBright : Theme.muted)
            }
        }
    }

    @ViewBuilder private var weekAndNextUp: some View {
        if let next = coaching?.nextDay, let day = findDay(next.dayId) {
            let adjustments = coaching?.plan.days[next.dayId]?.changes.count ?? 0
            let insight = coaching?.opportunities.first ?? coaching?.highlights.first
            VStack(alignment: .leading, spacing: 14) {
                weekSummary
                Button { path.append(WorkoutRoute(day: day, origin: .program)) } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) {
                            Image(systemName: "bolt.fill").font(.caption)
                            Text("Next up · \(Fmt.lastTrained(next.lastTrained))")
                        }
                        .font(.caption.weight(.semibold)).foregroundStyle(Theme.accentBright)
                        HStack {
                            Text([next.label, next.muscleGroups].filter { !$0.isEmpty }.joined(separator: " — ")).font(.title3.weight(.bold)).foregroundStyle(Theme.text)
                            Spacer()
                            Image(systemName: "chevron.right").foregroundStyle(Theme.accentBright)
                        }
                        if adjustments > 0 {
                            Text("✦ Coach adjusted this workout — open it to see what changed and why")
                                .font(.footnote).foregroundStyle(Theme.accentBright)
                        }
                        if let insight {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(insight.title).font(.footnote.weight(.semibold)).foregroundStyle(Theme.text)
                                Text(insight.detail).font(.footnote).foregroundStyle(Theme.muted)
                            }
                            .padding(.top, 4)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.plain)
            }
            .card(highlighted: true)
        } else {
            weekSummary.card()
        }
    }

    private func resumeCard(_ draft: DraftSession) -> some View {
        Button {
            let day = draft.day ?? findDay(draft.dayId)
            guard let day else { DraftStore.clear(); model.refreshFromStore(); return }
            let origin = draft.origin ?? (draft.dayId == QuickWorkout.dayId ? .quick : .program)
            path.append(WorkoutRoute(day: origin == .program ? findDay(day.id) ?? day : day, origin: origin))
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Eyebrow("Unfinished workout", tone: Theme.amber)
                    Text("Resume \(draft.day?.label ?? (draft.dayId < 0 ? "quick workout" : "Day \(draft.dayId)"))")
                        .font(.headline).foregroundStyle(Theme.text)
                    Text("\(Fmt.plural(draft.setCount, "set")) logged · started \(Fmt.lastTrained(draft.startedAt).replacingOccurrences(of: "trained ", with: ""))")
                        .font(.footnote).foregroundStyle(Theme.muted)
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Theme.amber)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(.plain)
        .card()
        .contextMenu { Button("Discard draft", role: .destructive) { confirmDiscard = draft } }
    }

    private var notLoadedCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Eyebrow("Couldn't load your account", tone: Theme.red)
            Text("Your training isn't on this phone yet").font(.headline).foregroundStyle(Theme.text)
            Text("You're signed in, but LiftLog couldn't download your plan and workouts, so this screen looks empty. Nothing has been deleted. Please don't start a new plan here — try again in a moment.")
                .font(.footnote).foregroundStyle(Theme.muted)
            Button(retrying ? "Loading…" : "Try again") {
                Task { retrying = true; await model.syncNow(); retrying = false }
            }
            .buttonStyle(PrimaryButtonStyle()).disabled(retrying)
        }
        .card()
    }

    private var getStartedCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow("Get started")
            Text("How do you want to train?").font(.title3.weight(.bold)).foregroundStyle(Theme.text)
            startOption(icon: "bolt.fill", title: "Log a quick workout", detail: "Pick exercises and go — no plan needed. The coach learns from every set.") { quickSheet = true }
            startOption(icon: "target", title: "Design a training plan", detail: "Answer a few questions and the coach designs a complete block around your goal, schedule and equipment.") { planning = true }
        }
        .card()
    }

    private func startOption(icon: String, title: String, detail: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: icon).foregroundStyle(Theme.accentBright).frame(width: 36, height: 36)
                    .background(RoundedRectangle(cornerRadius: 10).fill(Theme.accent.opacity(0.14)))
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    Text(detail).font(.caption).foregroundStyle(Theme.muted).multilineTextAlignment(.leading)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.caption).foregroundStyle(Theme.faint)
            }
            .padding(12)
            .background(RoundedRectangle(cornerRadius: 12).fill(Theme.input))
        }
        .buttonStyle(.plain)
    }

    private var daysSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                SectionLabel("Workouts")
                Spacer()
                let gated = model.program.count - scheduled.count
                if gated > 0 { Text("\(gated) not scheduled this phase").font(.caption).foregroundStyle(Theme.faint) }
            }
            // A slot can sit out a week too (a plan that alternates lifts)
            let week = PlanStore.getActiveWeek()
            ForEach(scheduled, id: \.id) { day in
                DayCardView(day: Loading.sizedDayForWeek(day, week), done: completedDayIds.contains(day.id)) {
                    path.append(WorkoutRoute(day: day, origin: .program))
                }
            }
        }
    }

    private func sideSection(_ program: SideProgram) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                SectionLabel(program.name)
                Spacer()
                Button("Edit") { sideSheet = SideProgramRef(id: program.id) }
                    .font(.footnote.weight(.semibold)).foregroundStyle(Theme.accentBright)
                    .accessibilityLabel("Edit \(program.name)")
            }
            if program.days.isEmpty { Text("No days yet. Tap Edit to add one.").font(.footnote).foregroundStyle(Theme.faint) }
            ForEach(program.days, id: \.id) { day in
                DayCardView(day: day, done: completedDayIds.contains(day.id)) {
                    path.append(WorkoutRoute(day: findDay(day.id) ?? day))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder private var journeyStrip: some View {
        let state = PlanStore.getPlanState()
        if let info = PlanStore.getActiveBlockInfo() {
            let block = info.block
            let rawWeek = PlanMath.blockWeekIndex(block)
            let week = max(0, rawWeek) + 1
            let phase = PlanStore.getActivePhase()
            let eyebrow = !PlanStore.planHasChosenGoal(info.plan) ? "Your training so far"
                : block.name.contains(PlanMath.goalLabel(info.plan.goal)) ? block.name : "\(PlanMath.goalLabel(info.plan.goal)) · \(block.name)"
            Button { switchTab(.journey) } label: {
                VStack(alignment: .leading, spacing: 8) {
                    Eyebrow(eyebrow, tone: Theme.muted)
                    if PlanMath.blockEnded(block) {
                        Text("Block complete — review your results ›").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.greenBright)
                    } else if block.openEnded == true {
                        Text("Week \(week) · open-ended training ›").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    } else if rawWeek < 0 {
                        Text("Starts \(Fmt.planDate(block.startDate)) · \(block.phases.count) weeks planned").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    } else {
                        Text("Week \(week) of \(block.phases.count)\(phase.map { " · \(PlanMath.phaseInfo($0).label)" } ?? "")\(PlanMath.isEasyPhase(phase) ? " — planned easy week" : "")")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                        PhaseTrack(phases: block.phases, currentIndex: week - 1)
                    }
                    if let pending = state.pendingActivation {
                        Text("Next: \(PlanMath.goalLabel(pending.goal)) block starts \(Fmt.planDate(pending.block.startDate))")
                            .font(.caption).foregroundStyle(Theme.accentBright)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)
            .card()
        } else if let pending = state.pendingActivation {
            Button { switchTab(.journey) } label: {
                VStack(alignment: .leading, spacing: 6) {
                    Eyebrow("Training journey", tone: Theme.muted)
                    Text("\(PlanMath.goalLabel(pending.goal)) block starts \(Fmt.planDate(pending.block.startDate)) ›")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain).card()
        }
    }
}

/// The block's weeks as a segmented track, coloured by phase.
struct PhaseTrack: View {
    let phases: [PhaseKind]
    let currentIndex: Int
    var body: some View {
        HStack(spacing: 3) {
            ForEach(Array(phases.enumerated()), id: \.offset) { i, p in
                RoundedRectangle(cornerRadius: 2)
                    .fill(phaseColor(p).opacity(i < currentIndex ? 0.45 : i == currentIndex ? 1 : 0.22))
                    .frame(height: i == currentIndex ? 8 : 6)
            }
        }
    }
}

func phaseColor(_ p: PhaseKind) -> Color {
    switch p {
    case .intro, .recovery: return Theme.muted
    case .accumulation: return Theme.accent
    case .intensification: return Theme.accentBright
    case .peak: return Theme.amber
    case .deload, .maintenance, .raceWeek: return Theme.green
    }
}

struct DayCardView: View {
    let day: WorkoutDay
    let done: Bool
    let start: () -> Void

    var body: some View {
        Button(action: start) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(day.label).font(.headline).foregroundStyle(Theme.text)
                    Text(day.muscleGroups).font(.subheadline).foregroundStyle(Theme.muted)
                    HStack(spacing: 12) {
                        Label(Fmt.plural(day.exercises.count, "exercise"), systemImage: "dumbbell")
                        let minutes = Int(Coach.estimatedMinutesFor(day))
                        if minutes > 0 { Label("~\(minutes) min", systemImage: "clock") }
                    }
                    .font(.caption).foregroundStyle(Theme.faint)
                }
                Spacer()
                if done {
                    Label("Done", systemImage: "checkmark").font(.caption.weight(.bold)).foregroundStyle(Theme.greenBright)
                        .padding(.horizontal, 10).padding(.vertical, 6).background(Capsule().fill(Theme.green.opacity(0.18)))
                } else {
                    Image(systemName: "chevron.right").foregroundStyle(Theme.faint)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(.plain)
        .card()
        .opacity(done ? 0.8 : 1)
    }
}

/// Where a workout screen came from — pushed onto Today's stack.
struct WorkoutRoute: Hashable {
    var day: WorkoutDay
    var origin: DraftOrigin = .program
    var existingSessionId: Int? = nil
}
