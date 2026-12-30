import SwiftUI
import LiftLogCore

/// The training journey (JourneyView.tsx): the active block, what's queued,
/// strength targets, completed blocks with their reviews. Planning a new
/// block goes through the wizard; everything the document holds is
/// readable and the lifecycle actions work here, and "Design a plan" opens
/// the native wizard (PlanSetupView).
struct JourneyView: View {
    @Environment(AppModel.self) private var model
    @State private var state = PlanStore.emptyState()
    @State private var expanded: Set<String> = []
    @State private var justWrapped: BlockRetrospective?
    @State private var confirmWrap = false
    @State private var confirmStartNow = false
    @State private var confirmCancel = false
    @State private var strengthSheet = false
    @State private var planning: PlanningMode?
    @State private var sideSheet: SideProgramRef?

    /// The main program's name is being typed
    @State private var renaming = false
    @State private var newTitle = ""
    /// The second program is put together by hand instead: its sheet opens once the wizard has closed
    @State private var buildOwn = false

    /// Plan ahead (the running block finishes first), replace the running block,
    /// or plan a second program to run beside it.
    private enum PlanningMode: Identifiable { case next, replace, second; var id: Self { self } }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    experienceNudge
                    if let pending = state.pendingActivation { pendingCard(pending) }
                    if let r = justWrapped {
                        VStack(alignment: .leading, spacing: 10) {
                            Eyebrow("Block review")
                            RetroView(retro: r)
                            Button("Plan the next block") { planning = .next }.buttonStyle(PrimaryButtonStyle())
                        }
                        .card(highlighted: true)
                    }
                    if let plan = state.plans.first(where: { $0.status == .active }), let block = plan.blocks.first(where: { $0.status == .active }), justWrapped == nil {
                        activeCard(plan, block)
                    } else if justWrapped == nil {
                        VStack(alignment: .leading, spacing: 8) {
                            Eyebrow("No active block", tone: Theme.muted)
                            Text(state.pendingActivation != nil ? "A block is scheduled above."
                                 : state.plans.isEmpty ? "Tell the coach your goal and it designs a complete training plan around your history."
                                 : "Your last block is wrapped up. Everything it taught the coach feeds the next one.")
                                .font(.footnote).foregroundStyle(Theme.muted)
                            if state.pendingActivation == nil {
                                Button(state.plans.isEmpty ? "Design a training plan" : "Plan the next block") { planning = .next }
                                    .buttonStyle(PrimaryButtonStyle())
                            }
                        }
                        .card()
                    }
                    strengthCard
                    alongsideCard
                    completedCard
                }
                .padding(16)
            }
            .screenBackground()
            .navigationTitle("Journey")
            .task(id: model.dataVersion) { state = PlanStore.getPlanState() }
            .sheet(isPresented: $strengthSheet) { StrengthSheet() }
            .sheet(item: $sideSheet) { SideProgramSheet($0) }
            .fullScreenCover(item: $planning, onDismiss: {
                justWrapped = nil
                if buildOwn { buildOwn = false; sideSheet = SideProgramRef(id: nil) }
            }) { mode in
                PlanSetupView(replaceCurrent: mode == .replace, second: mode == .second) { buildOwn = true; planning = nil }
            }
            .alert("Name your program", isPresented: $renaming) {
                TextField("e.g. Winter strength", text: $newTitle)
                Button("Save") { PlanStore.renameActiveBlock(newTitle); model.localChanged() }
                Button("Cancel", role: .cancel) {}
            } message: { Text("Leave it empty to use the automatic name.") }
            .confirmationDialog("End this block early?", isPresented: $confirmWrap, titleVisibility: .visible) {
                Button("End block and review") { wrapUp() }
            } message: { Text("The coach reviews it and the next block starts from what it learned.") }
            .confirmationDialog("Start the new block today?", isPresented: $confirmStartNow, titleVisibility: .visible) {
                Button("Start it today") {
                    PlanStore.startPendingActivation(force: true, snapshot: { model.snapshot() })
                    model.localChanged()
                }
            } message: { Text("Instead of waiting for its start date. The outgoing block gets its review now.") }
            .confirmationDialog("Cancel the scheduled block?", isPresented: $confirmCancel, titleVisibility: .visible) {
                Button("Cancel the block", role: .destructive) { if PlanStore.cancelPendingActivation() { model.localChanged() } }
            } message: { Text("Nothing has been installed yet — your current training stays as it is.") }
        }
    }

    private func wrapUp() {
        guard let block = PlanStore.getActiveBlockInfo()?.block else { return }
        let retro = Retrospective.computeBlockRetrospective(block, model.snapshot())
        PlanStore.completeActiveBlock(retro)
        justWrapped = retro
        model.localChanged()
    }

    @ViewBuilder private var experienceNudge: some View {
        if let profile = state.profile, let s = Experience.experienceSuggestion(profile, model.snapshot()) {
            VStack(alignment: .leading, spacing: 8) {
                Eyebrow("Level up")
                Text(Experience.experienceSuggestionText(s)).font(.footnote).foregroundStyle(Theme.text)
                Button("Update to \(PlanMath.experienceLabel(s.to))") {
                    var p = profile; p.experience = s.to
                    PlanStore.saveTrainingProfile(p)
                    model.localChanged()
                }
                .buttonStyle(PrimaryButtonStyle())
            }
            .card(highlighted: true)
        }
    }

    private func pendingCard(_ pending: PendingActivation) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Eyebrow("Up next")
            Text(pending.block.title.flatMap { $0.isEmpty ? nil : $0 } ?? "\(PlanMath.goalLabel(pending.goal)) block").font(.headline).foregroundStyle(Theme.text)
            Text("Starts \(Fmt.planDate(pending.block.startDate, year: true)) · \(pending.block.phases.count) weeks").font(.subheadline).foregroundStyle(Theme.muted)
            Text(PlanStore.getActiveBlockInfo() != nil
                 ? "Your current training keeps running until then — the new workouts install on the start date, and the outgoing block gets its review at the same time."
                 : "The workouts install on the start date. Changed your mind? Cancel it and plan again — nothing has been installed yet.")
                .font(.caption).foregroundStyle(Theme.faint)
            HStack {
                Button("Start it today instead") { confirmStartNow = true }.buttonStyle(SecondaryButtonStyle())
                Button("Cancel this block") { confirmCancel = true }.buttonStyle(SecondaryButtonStyle(tone: Theme.muted))
            }
        }
        .card(highlighted: true)
    }

    private func activeCard(_ plan: TrainingPlan, _ block: TrainingBlock) -> some View {
        let ended = PlanMath.blockEnded(block)
        let phase = PlanMath.currentPhase(block)
        let week = max(0, PlanMath.blockWeekIndex(block)) + 1
        return VStack(alignment: .leading, spacing: 10) {
            Eyebrow(PlanStore.planHasChosenGoal(plan) ? "\(PlanMath.goalLabel(plan.goal)) · active block" : "Your training so far", tone: Theme.muted)
            HStack(alignment: .firstTextBaseline) {
                Text(block.shownName).font(.title3.weight(.bold)).foregroundStyle(Theme.text)
                Spacer()
                Button((block.title ?? "").isEmpty ? "Name it" : "Rename") { newTitle = block.title ?? ""; renaming = true }
                    .font(.footnote.weight(.semibold)).foregroundStyle(Theme.accentBright)
            }
            Text(blockDateRange(block)).font(.caption).foregroundStyle(Theme.faint)
            if block.openEnded == true {
                Text("Open-ended training — week \(week). Plan your first structured block to get phased progression, scheduled deloads and end-of-block reviews.")
                    .font(.footnote).foregroundStyle(Theme.muted)
                Button("Design a training plan") { planning = .next }.buttonStyle(PrimaryButtonStyle())
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(Array(block.phases.enumerated()), id: \.offset) { i, p in
                            VStack(spacing: 2) {
                                Text("W\(i + 1)").font(.caption2.weight(.bold))
                                Text(PlanMath.phaseInfo(p).label).font(.caption2)
                            }
                            .padding(.horizontal, 8).padding(.vertical, 6)
                            .background(RoundedRectangle(cornerRadius: 8).fill(phaseColor(p).opacity(i == week - 1 && !ended ? 0.5 : 0.15)))
                            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(i == week - 1 && !ended ? phaseColor(p) : .clear))
                            .foregroundStyle(Theme.text)
                        }
                    }
                }
                if let phase, !ended { Text(PlanMath.phaseInfo(phase).blurb + ".").font(.footnote).foregroundStyle(Theme.muted) }
            }
            VStack(alignment: .leading, spacing: 6) {
                SectionLabel("Coaching intent"); Text(block.intent).font(.footnote).foregroundStyle(Theme.text)
                SectionLabel("Progression"); Text(block.progression).font(.footnote).foregroundStyle(Theme.text)
                if let n = plan.goalNotes, !n.isEmpty { SectionLabel("Your notes"); Text(n).font(.footnote).foregroundStyle(Theme.text) }
            }
            .padding(.top, 4)
            if ended {
                Button("Block complete — review it") { wrapUp() }.buttonStyle(PrimaryButtonStyle())
            } else if block.openEnded != true {
                Button(state.pendingActivation == nil ? "Plan the next block" : "Plan a different next block") { planning = .next }
                    .buttonStyle(PrimaryButtonStyle())
                if state.pendingActivation == nil {
                    Text("Starts \(Fmt.planDate(PlanMath.nextBlockStart(block), year: true)), once this block is done. Your current workouts don't change until then.")
                        .font(.caption).foregroundStyle(Theme.faint)
                }
                HStack {
                    Button("Replace this block") { planning = .replace }.buttonStyle(SecondaryButtonStyle(tone: Theme.muted))
                    Button("End early & review") { confirmWrap = true }.buttonStyle(SecondaryButtonStyle(tone: Theme.muted))
                }
            }
        }
        .card()
    }

    private func blockDateRange(_ block: TrainingBlock) -> String {
        let start = Fmt.planDate(block.startDate, year: true)
        let end: Double? = block.status == .completed ? (block.retrospective?.to ?? block.completedAt) : PlanMath.blockEndTs(block)
        return end.map { "\(start) – \(Fmt.longDate($0))" } ?? "since \(start)"
    }

    private var strengthCard: some View {
        let strength = state.strength ?? Strength.emptyStrengthState()
        let snap = model.snapshot()
        let experience = Experience.effectiveExperience(PlanStore.getProfileOrDefault(), snap)
        let goal = PlanStore.getTrainingGoal()
        return VStack(alignment: .leading, spacing: 10) {
            Eyebrow("Strength targets", tone: Theme.muted)
            if strength.goals.isEmpty {
                Text("Know your maxes? Enter a 1RM and the coach prescribes your working weights as a percentage of it. Set a target and it estimates how long the climb will take.")
                    .font(.footnote).foregroundStyle(Theme.muted)
            }
            ForEach(strength.goals, id: \.exerciseId) { g in
                let stored = strength.maxes.first { $0.exerciseId == g.exerciseId }
                let current = Strength.currentMax(stored, Strength.bestLoggedMax(snap, g.exerciseId))
                let projection = current.map { Strength.projectGoal(ProjectionInput(current: $0.value, target: g.targetWeight, experience: experience, goal: goal, trend: Strength.strengthTrend(snap, g.exerciseId))) }
                let progress = current.map { Strength.goalProgress(stored?.weight ?? $0.value, $0.value, g.targetWeight) } ?? 0
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(ProgramStore.getExerciseName(g.exerciseId)).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                        Spacer()
                        Text("\(current.map { "\(JS.string(Units.toDisplay($0.value))) → " } ?? "")\(Units.fmtWeight(g.targetWeight))").font(.caption).monospacedDigit().foregroundStyle(Theme.muted)
                    }
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Theme.input)
                            Capsule().fill(Theme.accent).frame(width: geo.size.width * min(1, max(0, progress)))
                        }
                    }
                    .frame(height: 6)
                    Text(projection.map { p in p.feasibility == .reached ? "Reached — test it and log the single" : "\(Strength.etaLabel(p)) at \(p.basis == .observed ? "your recent pace" : "a typical pace")" } ?? "Enter a 1RM to get an estimate")
                        .font(.caption2).foregroundStyle(Theme.faint)
                }
                .padding(.vertical, 4)
            }
            Button(strength.goals.isEmpty && strength.maxes.isEmpty ? "Enter a 1RM or set a goal" : "1RMs & goals") { strengthSheet = true }.buttonStyle(SecondaryButtonStyle())
        }
        .card()
    }

    /// The program beside the main one, and the way to add it. One at a time, and only beside a main program.
    @ViewBuilder private var alongsideCard: some View {
        let programs = SidePrograms.all().filter { $0.status != .removed }
        let canAdd = !model.program.isEmpty && !programs.contains { $0.status == .active }
        if canAdd || !programs.isEmpty { VStack(alignment: .leading, spacing: 10) {
            Eyebrow("Running alongside", tone: Theme.muted)
            if programs.isEmpty {
                Text("Run a second program next to this one, on its own days. It does a different job from your main program, and it keeps going when a block ends.")
                    .font(.footnote).foregroundStyle(Theme.muted)
            }
            ForEach(programs, id: \.id) { p in
                Button { sideSheet = SideProgramRef(id: p.id) } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.name).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                            Text(p.status == .active ? "\(Fmt.plural(p.days.count, "day")) a week" : "Stopped").font(.caption).foregroundStyle(Theme.faint)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").font(.caption).foregroundStyle(Theme.faint)
                    }
                }
                .buttonStyle(.plain)
            }
            if canAdd { Button("Add a program") { planning = .second }.buttonStyle(SecondaryButtonStyle()) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card() }
    }

    @ViewBuilder private var completedCard: some View {
        let completed = state.plans.flatMap { p in p.blocks.filter { $0.status == .completed }.map { (p, $0) } }
            .sorted { ($0.1.completedAt ?? 0) > ($1.1.completedAt ?? 0) }
        if !completed.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Eyebrow("Completed blocks", tone: Theme.muted)
                ForEach(completed, id: \.1.id) { plan, block in
                    VStack(alignment: .leading, spacing: 8) {
                        Button { if expanded.contains(block.id) { expanded.remove(block.id) } else { expanded.insert(block.id) } } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(block.shownName).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                                    Text("\(PlanMath.goalLabel(plan.goal)) · \(blockDateRange(block))").font(.caption).foregroundStyle(Theme.faint)
                                }
                                Spacer()
                                Image(systemName: "chevron.down").rotationEffect(.degrees(expanded.contains(block.id) ? 180 : 0)).font(.caption).foregroundStyle(Theme.faint)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        if expanded.contains(block.id) {
                            if let r = block.retrospective { RetroView(retro: r) } else { Text("No review was recorded for this block.").font(.caption).foregroundStyle(Theme.faint) }
                        }
                    }
                    Divider().overlay(Theme.hairline)
                }
            }
            .card()
        }
    }
}

struct RetroView: View {
    let retro: BlockRetrospective
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 16) {
                stat("\(retro.sessionsCompleted)", "workouts")
                if let a = retro.adherencePct { stat("\(Int(a.rounded()))%", "adherence") }
                if let m = retro.avgSessionMinutes { stat("\(Int(m.rounded()))m", "avg session") }
            }
            ForEach(retro.summary, id: \.self) { Text($0).font(.footnote).foregroundStyle(Theme.text) }
            let gains = retro.strength.filter { $0.changePct > 0 }.prefix(3)
            ForEach(Array(gains), id: \.exerciseId) { g in
                HStack { Text(g.name).font(.caption).foregroundStyle(Theme.muted); Spacer(); Text("+\(JS.toFixed(g.changePct, 1))% e1RM").font(.caption.weight(.semibold)).foregroundStyle(Theme.greenBright) }
            }
        }
    }
    private func stat(_ v: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(v).font(.title3.weight(.bold)).monospacedDigit().foregroundStyle(Theme.text)
            Text(l).font(.caption2).foregroundStyle(Theme.faint)
        }
    }
}

/// 1RMs + goals (StrengthView.tsx, the entry part): a tested max per lift, a target per lift.
struct StrengthSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var strength = PlanStore.getStrengthState()
    @State private var picking = false
    @State private var editing: String?

    var body: some View {
        NavigationStack {
            List {
                Section("One-rep maxes") {
                    ForEach(strength.maxes, id: \.exerciseId) { m in
                        Button { editing = m.exerciseId } label: {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(ProgramStore.getExerciseName(m.exerciseId)).foregroundStyle(Theme.text)
                                    Text("\(m.source == .tested ? "Tested" : "Estimated") · \(Fmt.planDate(m.date, year: true))").font(.caption).foregroundStyle(Theme.muted)
                                }
                                Spacer()
                                Text(Units.fmtWeight(m.weight)).monospacedDigit().foregroundStyle(Theme.text)
                                if let g = strength.goals.first(where: { $0.exerciseId == m.exerciseId }) { Text("→ \(Units.fmtWeight(g.targetWeight))").font(.caption).foregroundStyle(Theme.accentBright) }
                            }
                        }
                    }
                    .onDelete { idx in
                        for i in idx { PlanStore.removeOneRepMax(strength.maxes[i].exerciseId); PlanStore.removeStrengthGoal(strength.maxes[i].exerciseId) }
                        strength = PlanStore.getStrengthState(); model.localChanged()
                    }
                    Button { picking = true } label: { Label("Add a lift", systemImage: "plus") }
                }
            }
            .scrollContentBackground(.hidden).screenBackground()
            .navigationTitle("1RMs & goals").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .sheet(isPresented: $picking) {
                AddExerciseSheet(exclude: Set(strength.maxes.map(\.exerciseId)), snapshot: nil, title: "Which lift?") { ex in picking = false; editing = ex.id }
            }
            .sheet(item: Binding(get: { editing.map { Picked(id: $0) } }, set: { editing = $0?.id })) { p in
                MaxEntrySheet(exerciseId: p.id, existing: strength.maxes.first { $0.exerciseId == p.id }, goal: strength.goals.first { $0.exerciseId == p.id }) {
                    strength = PlanStore.getStrengthState(); model.localChanged(); editing = nil
                }
                .presentationDetents([.medium])
            }
        }
    }
    private struct Picked: Identifiable { let id: String }
}

struct MaxEntrySheet: View {
    let exerciseId: String
    let existing: OneRepMax?
    let goal: StrengthGoal?
    let onSaved: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var weight = ""
    @State private var target = ""
    @State private var date = Date()

    var body: some View {
        NavigationStack {
            Form {
                Section("Tested 1RM") {
                    HStack { Text("Weight"); Spacer(); TextField("0", text: $weight).keyboardType(.decimalPad).multilineTextAlignment(.trailing); Text(Units.unitLabelFor()).foregroundStyle(.secondary) }
                    DatePicker("Date", selection: $date, in: ...Date(), displayedComponents: .date)
                }
                Section("Goal (optional)") {
                    HStack { Text("Target"); Spacer(); TextField("—", text: $target).keyboardType(.decimalPad).multilineTextAlignment(.trailing); Text(Units.unitLabelFor()).foregroundStyle(.secondary) }
                }
            }
            .scrollContentBackground(.hidden).screenBackground()
            .navigationTitle(ProgramStore.getExerciseName(exerciseId)).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        if let w = Double(weight.replacingOccurrences(of: ",", with: ".")), w > 0 {
                            PlanStore.saveOneRepMax(exerciseId: exerciseId, weight: Units.fromDisplay(w), source: .tested,
                                                    date: PlanMath.toPlanDate(date.timeIntervalSince1970 * 1000))
                        }
                        if let t = Double(target.replacingOccurrences(of: ",", with: ".")), t > 0 { PlanStore.saveStrengthGoal(exerciseId, targetWeight: Units.fromDisplay(t)) }
                        else if goal != nil && target.trimmingCharacters(in: .whitespaces).isEmpty { PlanStore.removeStrengthGoal(exerciseId) }
                        onSaved()
                    }
                    .disabled(Double(weight.replacingOccurrences(of: ",", with: ".")).map { $0 <= 0 } ?? (existing == nil))
                }
            }
            .onAppear {
                if let e = existing { weight = JS.string(Units.toDisplay(e.weight)); if let ts = PlanMath.parsePlanDate(e.date) { date = Fmt.date(ts) } }
                if let g = goal { target = JS.string(Units.toDisplay(g.targetWeight)) }
            }
        }
    }
}
