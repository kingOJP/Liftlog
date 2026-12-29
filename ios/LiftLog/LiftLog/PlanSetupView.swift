import SwiftUI
import LiftLogCore

/// The collaborative plan wizard (PlanSetupView.tsx): one question per screen,
/// then the proposed structure, then the workouts to review (swap / remove /
/// reorder / add) before the block is activated. Serves first-run onboarding
/// and every replan; pre-filled from the saved profile. Also plans a second
/// program to run beside the main one (SidePrograms).
struct PlanSetupView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    /// The athlete asked to replace the running block: start next Monday, not after it ends.
    private let replaceCurrent: Bool

    /// Plan a second program to run beside the main one, instead of a block.
    private let second: Bool
    /// Second program only: skip the questions and put it together by hand.
    private let onBuildOwn: () -> Void

    init(replaceCurrent: Bool = false, second: Bool = false, onBuildOwn: @escaping () -> Void = {}) {
        self.replaceCurrent = replaceCurrent
        self.second = second
        self.onBuildOwn = onBuildOwn
    }

    // ── The question flow ──
    enum Question: Hashable {
        case goal, experience, trainingAge, days, time, equipment, barbell, injuries, priority, schedule, startDate
        case sport, sportEvent, raceProximity, sportLoad, weakLink, niggles, sportWeeks
    }
    private static let baseOrder: [Question] = [.goal, .experience, .trainingAge, .days, .time, .equipment, .barbell, .injuries, .priority, .schedule, .startDate]
    // Supporting another sport asks a different set of questions (see the web
    // wizard): the sport and its hours set the ceiling, the distance sets the
    // rep ranges, race proximity sets how much of the block builds vs holds.
    private static let sportOrder: [Question] = [.goal, .sport, .sportEvent, .raceProximity, .sportLoad, .weakLink,
                                                 .experience, .days, .equipment, .niggles, .injuries, .sportWeeks, .startDate]

    // A second program runs until it is stopped, so nothing asks about its weeks or
    // its start. The barbell question only opens plans that count block weeks.
    private static let blockOnlyQuestions: Set<Question> = [.schedule, .startDate, .sportWeeks, .raceProximity, .barbell]

    // The injuries question is switched off for now, as on the web (ASK_INJURIES in
    // PlanSetupView.tsx). Everything behind it still works; while it is off, answers
    // saved earlier are kept but not used.
    private static let asksInjuries = false

    private static let weekOptions = [4, 5, 6, 8]
    private static let sportWeekOptions = [4, 6, 8, 10, 12]
    private static let dayOptions = [2, 3, 4, 5, 6]
    // Minutes a workout may take. The last one never cuts anything, so it reads as
    // "no limit"; a sport block sets its own short sessions and doesn't ask.
    private static let timeOptions: [(String, Int)] = [("30 min", 30), ("45 min", 45), ("1 hour", 60), ("75 min", 75), ("As long as it takes", 120)]
    private static let trainingAgeOptions: [(String, Double)] = [
        ("Just starting", 0), ("< 6 months", 3), ("6–12 months", 9), ("1–2 years", 18), ("2–5 years", 42), ("5+ years", 72),
    ]
    private static let priorityOptions: [(String, [MuscleGroup])] = [
        ("Chest", [.chest]), ("Back", [.upperBack, .lats]), ("Shoulders", [.delts]), ("Arms", [.biceps, .triceps]),
        ("Quads", [.quads]), ("Hamstrings", [.hamstrings]), ("Glutes", [.glutes]), ("Calves", [.calves]), ("Core", [.abs, .obliques]),
    ]

    enum Stage { case questions, structure, workouts }

    @State private var stage: Stage = .questions
    @State private var qIndex = 0
    @State private var forward = true

    // Context captured once when the wizard opens.
    @State private var saved = PlanStore.getProfileOrDefault()
    @State private var activeGoal = PlanStore.getPlannedGoal()
    @State private var snapshot: TrainingSnapshot?
    /// Two programs side by side are never the same kind: a second one is offered
    /// the goals the main one isn't, and the main one can't move onto the second's.
    @State private var mainKind = PlanStore.mainProgramKind()
    @State private var running = SidePrograms.running().first { SidePrograms.kind($0) != nil }

    // Answers
    @State private var goal: Goal = .hypertrophy
    /// What the program is called; nil until typed. Planning on with the same goal keeps the name.
    @State private var typedTitle: String?
    @State private var experience: ExperienceLevel = .beginner
    @State private var trainingAgeMonths: Double?
    @State private var daysPerWeek = 3
    @State private var sessionMinutes = 60
    @State private var equipment: EquipmentAccess = .fullGym
    /// A beginner who already knows the barbell lifts; nil = not asked yet
    @State private var barbell: Bool?
    @State private var injuries = ""
    @State private var injuryAreas: [InjuryArea] = []
    @State private var priorityMuscles: [MuscleGroup] = []
    @State private var weeks = Planner.defaultBlockWeeks()
    @State private var includeDeload = true
    @State private var deloadTouched = false
    @State private var startDate = Date()
    @State private var sport = PlanMath.defaultSportContext()

    // Proposal + review
    @State private var proposal: PlanProposal?
    /// The recommended plan first, then the others that could also work
    @State private var options: [PlanOption] = []
    @State private var chosen = 0
    @State private var showOthers = false
    @State private var days: [WorkoutDay] = []
    @State private var decisions: [String: ReviewDecision] = [:]
    @State private var planExperience: ExperienceLevel = .beginner
    @State private var swapTarget: SlotRef?
    @State private var addTarget: AddTarget?
    @State private var didLoad = false
    @State private var alreadyRunning = false

    struct PlanOption { var note: String?; var proposal: PlanProposal }
    struct ReviewDecision: Hashable { var badge: String; var tone: Color; var reason: String }
    struct SlotRef: Identifiable, Hashable { let dayId: Int; let exerciseId: String; var id: String { "\(dayId):\(exerciseId)" } }
    struct AddTarget: Identifiable { let dayId: Int; let replacing: String?; var id: String { "\(dayId):\(replacing ?? "+")" } }

    private var order: [Question] {
        allQuestions.filter { ($0 != .injuries || Self.asksInjuries) && !(second && Self.blockOnlyQuestions.contains($0)) }
    }

    private var title: String { typedTitle ?? (!second && goal == activeGoal ? runningBlock?.title ?? "" : "") }

    /// The program running beside this one when it already does what `g` would.
    private func taken(_ g: Goal) -> SideProgram? {
        guard !second, let running, SidePrograms.kind(running) == PlanMath.programKind(g) else { return nil }
        return running
    }

    private var goals: [Goal] {
        PlanMath.goals.compactMap { Goal(rawValue: $0.id) }.filter { !second || PlanMath.programKind($0) != mainKind }
    }

    // Seven days between the two programs, and no plan is shorter than two
    private var dayOptions: [Int] {
        second ? Self.dayOptions.filter { $0 <= max(2, 7 - model.program.count) } : Self.dayOptions
    }

    private var allQuestions: [Question] {
        guard goal == .sportSupport else {
            // Beginners start on machines and dumbbells. One who already knows the
            // barbell lifts has other plans open to them, so they are asked, but
            // only when one of those plans fits the rest of their answers.
            let ask = experience == .beginner && PlanTemplates.barbellPlanFor(goal, equipment, sessionMinutes)
            return ask ? Self.baseOrder : Self.baseOrder.filter { $0 != .barbell }
        }
        // Triathlon is the only multi-sport event, so the only one with a weak link.
        return Self.sportOrder.filter { $0 != .weakLink || sport.sport == .triathlon }
    }
    private var question: Question { order[min(qIndex, order.count - 1)] }

    var body: some View {
        NavigationStack {
            Group {
                switch stage {
                case .questions: questionStage
                case .structure: structureStage
                case .workouts: workoutsStage
                }
            }
            .screenBackground()
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
        }
        .onAppear(perform: load)
        .alert("You already have a second program running", isPresented: $alreadyRunning) {
            Button("OK") { dismiss() }
        } message: { Text("It came from another device. Stop it on Journey to start a different one.") }
    }

    // MARK: Setup

    private func load() {
        guard !didLoad else { return }
        didLoad = true
        let wanted = activeGoal ?? .hypertrophy
        goal = !second && taken(wanted) == nil ? wanted : goals.first { taken($0) == nil } ?? wanted
        experience = saved.experience
        trainingAgeMonths = saved.trainingAgeMonths
        daysPerWeek = second ? 2 : saved.daysPerWeek
        sessionMinutes = saved.sessionMinutes ?? 60
        equipment = saved.equipment
        barbell = saved.barbell
        injuries = saved.injuries
        injuryAreas = saved.injuryAreas ?? []
        priorityMuscles = saved.priorityMuscles
        includeDeload = saved.experience != .beginner
        sport = saved.sport ?? PlanMath.defaultSportContext()
        startDate = Fmt.date(PlanMath.parsePlanDate(replaceCurrent ? PlanMath.nextMonday() : PlanMath.nextBlockStart(runningBlock)) ?? LiftLogEnv.now())
        snapshot = model.snapshot()
    }

    private var runningBlock: TrainingBlock? { PlanStore.getActiveBlockInfo()?.block }
    private var startsLater: Bool { PlanMath.blockAnchor(startDate: startDateValue) > LiftLogEnv.now() }

    private var openWithRecovery: Bool {
        PlanMath.opensWithRecovery(runningBlock, PlanStore.getLatestCompletedBlock(), PlanStore.getLatestRetrospective()?.to, startDateValue)
    }

    private var plannerRetro: BlockRetrospective? {
        if let info = PlanStore.getActiveBlockInfo(), let snapshot, !snapshot.sessions.isEmpty {
            return Retrospective.computeBlockRetrospective(info.block, snapshot)
        }
        return PlanStore.getLatestRetrospective()
    }

    private var startDateValue: String { PlanMath.toPlanDate(startDate.timeIntervalSince1970 * 1000) }

    private func sportContext() -> SportContext {
        var s = sport
        if s.sport != .triathlon { s.weakLink = .even }
        return s
    }

    private func buildProfile() -> TrainingProfile {
        var p = saved
        // The second program's own answers (days, time, equipment, muscles) must not
        // become the main program's. Only what is true of the athlete is kept.
        if second {
            p.experience = experience
            p.trainingAgeMonths = trainingAgeMonths
            if goal == .sportSupport { p.sport = sportContext() }
            return p
        }
        p.injuries = injuries.trimmingCharacters(in: .whitespacesAndNewlines)
        p.injuryAreas = injuryAreas
        p.equipment = equipment
        p.barbell = barbell
        // A sport block never asks, so it keeps whatever was answered before
        if goal != .sportSupport { p.sessionMinutes = sessionMinutes }
        p.daysPerWeek = daysPerWeek
        p.experience = experience
        p.trainingAgeMonths = trainingAgeMonths
        p.priorityMuscles = priorityMuscles
        // Kept once set, even when the next block is a lifting block.
        if goal == .sportSupport { p.sport = sportContext() }
        return p
    }

    // MARK: Navigation

    private func goNext() {
        forward = true
        if qIndex < order.count - 1 {
            withAnimation(.snappy) { qIndex += 1 }
        } else {
            generate()
        }
    }

    private func goBack() {
        forward = false
        if qIndex > 0 { withAnimation(.snappy) { qIndex -= 1 } } else { dismiss() }
    }

    /// Single-select answer: reflect the tap, then slide onward.
    private func pick(_ apply: () -> Void) {
        apply()
        Haptics.tap()
        Task { try? await Task.sleep(for: .milliseconds(220)); goNext() }
    }

    private func generate() {
        let profile = buildProfile()
        let effExp = Experience.effectiveExperience(profile, snapshot)
        let input = PlannerInput(
            goal: goal, daysPerWeek: daysPerWeek, weeks: Double(weeks),
            includeDeload: includeDeload, openWithRecovery: openWithRecovery, startDate: startDateValue,
            experience: effExp, equipmentAccess: equipment, priorityMuscles: priorityMuscles,
            injuries: Self.asksInjuries ? injuries.trimmingCharacters(in: .whitespacesAndNewlines) : nil,
            injuryAreas: Self.asksInjuries ? injuryAreas : nil,
            // A main program built around a sport already counts its hours
            sport: goal == .sportSupport ? sportContext() : second && activeGoal == .sportSupport ? saved.sport : nil,
            previousGoal: second ? nil : activeGoal,
            previousTemplateId: second ? nil : PlanStore.getLatestTemplateId(), barbell: barbell == true ? true : nil,
            sessionMinutes: goal == .sportSupport ? nil : sessionMinutes, besideDays: second ? model.program.count : nil)
        // A second program is planned from nothing: the main one's lifts and last review aren't its own.
        let current = second ? [] : model.program, retro = second ? nil : plannerRetro, phaseOf = PlanStore.getPhaseResolver()
        func build(_ i: PlannerInput) -> PlanProposal {
            Planner.buildPlanProposal(i, current, snapshot, retro, phaseOf: phaseOf)
        }
        // The recommended plan and the two others, built up front so choosing
        // between them is instant. A sport-support block has only the one.
        options = PlanTemplates.choices(TemplateQuery(
            goal: goal, daysPerWeek: daysPerWeek, experience: effExp, equipmentAccess: equipment, priorityMuscles: priorityMuscles, barbell: barbell,
            sessionMinutes: sessionMinutes, beside: second
        )).map { c in
            var i = input
            i.daysPerWeek = c.daysPerWeek
            i.templateId = c.templateId
            return PlanOption(note: c.note, proposal: build(i))
        }
        if options.isEmpty { options = [PlanOption(note: nil, proposal: build(input))] }
        planExperience = effExp
        showOthers = false
        review(0)
        withAnimation(.snappy) { stage = .structure }
    }

    private func review(_ index: Int) {
        chosen = index
        let p = options[index].proposal
        proposal = p
        days = p.days
        decisions = Dictionary(p.decisions.map { d in
            ("\(d.dayId):\(d.exerciseId)", ReviewDecision(
                badge: d.status == .kept ? "Kept" : d.status == .replacement ? "Replaces \(d.replacesName ?? "")" : "New",
                tone: d.status == .kept ? Theme.greenBright : d.status == .replacement ? Theme.amber : Theme.accentBright,
                reason: d.reason))
        }, uniquingKeysWith: { a, _ in a })
    }

    private func activate() {
        guard var p = proposal, !days.isEmpty, days.allSatisfy({ !$0.exercises.isEmpty }) else { return }
        let name = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if second {
            guard SidePrograms.start(name: name.isEmpty ? PlanMath.goalLabel(goal) : name, days: days, goal: goal,
                                     templateId: p.input.templateId, equipment: equipment) != nil else { alreadyRunning = true; return }
        }
        PlanStore.saveTrainingProfile(buildProfile())
        // Catalog picks become first-class library entries so history resolves them.
        ProgramStore.ensureProgramExercisesInLibrary(days)
        if !second {
            var outgoing: BlockRetrospective?
            if let info = PlanStore.getActiveBlockInfo(), let snapshot, !snapshot.sessions.isEmpty {
                outgoing = Retrospective.computeBlockRetrospective(info.block, snapshot)
            }
            p.days = days
            p.title = name
            PlanStore.activateProposal(p, outgoingRetro: outgoing)
        }
        Haptics.success()
        model.localChanged()
        dismiss()
    }

    // MARK: Questions stage

    private var isOptional: Bool { [.trainingAge, .injuries, .priority, .niggles].contains(question) }
    private var needsContinue: Bool { [.injuries, .priority, .schedule, .startDate, .niggles, .sportWeeks].contains(question) }

    private var questionStage: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Button(action: goBack) { Image(systemName: "chevron.left").font(.body.weight(.semibold)) }
                    .accessibilityLabel("Back")
                ProgressView(value: Double(qIndex + 1), total: Double(order.count)).tint(Theme.accent)
            }
            .padding(.horizontal, 16).padding(.vertical, 8)

            ScrollView {
                VStack(alignment: .leading, spacing: 16) { questionContent }
                    .padding(16)
                    .id(question)
                    .transition(.asymmetric(insertion: .move(edge: forward ? .trailing : .leading).combined(with: .opacity),
                                            removal: .move(edge: forward ? .leading : .trailing).combined(with: .opacity)))
            }
            .scrollDismissesKeyboard(.interactively)

            if isOptional || needsContinue {
                VStack(spacing: 10) {
                    if needsContinue {
                        Button(qIndex == order.count - 1 ? "Design my plan" : "Continue", action: goNext)
                            .buttonStyle(PrimaryButtonStyle())
                    }
                    if isOptional {
                        Button("Skip", action: goNext).font(.subheadline).foregroundStyle(Theme.muted)
                    }
                }
                .padding(16)
            }
        }
    }

    @ViewBuilder private var questionContent: some View {
        switch question {
        case .goal:
            header(second ? "What should your second program do?" : "What matters most right now?",
                   !second ? "This sets the whole shape of your training."
                   : mainKind == .building
                       ? "It runs next to your main program, on its own days. Your main program builds muscle or strength, so this one supports it."
                       : "It runs next to your main program, on its own days. Your main program supports your other training, so this one builds muscle or strength.")
            ForEach(goals, id: \.self) { g in
                let blurb = PlanMath.goals.first { $0.id == g.rawValue }?.blurb ?? ""
                let other = taken(g)
                option(PlanMath.goalLabel(g), other.map { "Same kind of program as \($0.name), which is running next to this one. Stop it on Journey to choose this." } ?? blurb,
                       active: goal == g) { pick { goal = g } }
                    .disabled(other != nil).opacity(other == nil ? 1 : 0.5)
            }
            if second {
                Button("Build it myself instead", action: onBuildOwn)
                    .font(.subheadline).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 44)
            }
        case .experience:
            header("How long have you been lifting?", "It changes how hard and how heavy your plan starts.")
            ForEach(PlanMath.experienceLevels, id: \.id) { x in
                option(x.label, x.blurb, active: experience.rawValue == x.id) {
                    pick {
                        guard let v = ExperienceLevel(rawValue: x.id) else { return }
                        if !deloadTouched { includeDeload = v != .beginner }
                        experience = v
                    }
                }
            }
            if let snapshot, !snapshot.sessions.isEmpty {
                let inferred = Experience.inferExperience(snapshot).level
                if rank(inferred) > rank(experience) {
                    note("Heads up — your logged training looks more like \(PlanMath.experienceLabel(inferred)). Pick what feels right; the coach will meet you where your data is either way.")
                }
            }
        case .trainingAge:
            header("Roughly how much of that was consistent?", "A ballpark is fine — it fine-tunes your starting point.", optional: true)
            chipGrid(Self.trainingAgeOptions.map { o in (o.0, trainingAgeMonths == o.1, { pick { trainingAgeMonths = o.1 } }) })
        case .days:
            header(second ? "How many days a week for this program?" : "How many days a week can you train?",
                   second ? "On top of the \(Fmt.plural(model.program.count, "day")) in your main program." : "Be honest — the best plan is the one you'll actually keep.")
            chipGrid(dayOptions.map { n in ("\(n)", daysPerWeek == n, { pick { daysPerWeek = n } }) }, large: true)
        case .time:
            header("How much time do you want to spend in the gym?", "Per workout, warm-up included. Less time means fewer exercises: the big lifts stay and the smaller ones go.")
            chipGrid(Self.timeOptions.map { o in (o.0, sessionMinutes == o.1, { pick { sessionMinutes = o.1 } }) })
        case .equipment:
            header("What can you train with?", "Every exercise picked will fit what you've got.")
            ForEach(PlanMath.equipmentAccess, id: \.id) { e in
                option(e.label, e.blurb, active: equipment.rawValue == e.id) {
                    pick { if let v = EquipmentAccess(rawValue: e.id) { equipment = v } }
                }
            }
        case .barbell:
            header("Are you comfortable with barbell lifts?", "The squat, bench press, overhead press and deadlift.")
            option("Not yet", "Start on machines and dumbbells, which build the same muscle and are easier to learn", active: barbell == false) {
                pick { barbell = false }
            }
            option("Yes, I know the lifts", "Opens up plans built on the barbell from day one", active: barbell == true) {
                pick { barbell = true }
            }
        case .injuries:
            header("Any injuries or movements to avoid?", "Tap what's bothering you — each one routes the plan around it. Add detail below if it helps.", optional: true)
            chipGrid(PlanMath.injuryAreas.compactMap { a in
                guard let area = InjuryArea(rawValue: a.id) else { return nil }
                let active = injuryAreas.contains(area)
                return (a.label, active, { if active { injuryAreas.removeAll { $0 == area } } else { injuryAreas.append(area) } })
            })
            ForEach(PlanMath.injuryAreas.filter { a in injuryAreas.contains { $0.rawValue == a.id } }, id: \.id) { a in
                Text("**\(a.label):** \(a.blurb)").font(.caption).foregroundStyle(Theme.muted)
            }
            TextField("Anything else, in your own words — e.g. “left knee only on deep squats”…", text: $injuries, axis: .vertical)
                .lineLimit(3...6)
                .padding(12)
                .background(RoundedRectangle(cornerRadius: 12).fill(Theme.input))
                .foregroundStyle(Theme.text)
            hint("Leave this empty if nothing's bothering you.")
        case .priority:
            header("Anything you want to bring up?", "Pick weak points or muscles you care about most — they'll get extra volume.", optional: true)
            chipGrid(Self.priorityOptions.map { o in
                let active = o.1.allSatisfy { priorityMuscles.contains($0) }
                return (o.0, active, {
                    if active { priorityMuscles.removeAll { o.1.contains($0) } }
                    else { for m in o.1 where !priorityMuscles.contains(m) { priorityMuscles.append(m) } }
                })
            })
        case .schedule:
            header("How long should this block run?", "A block is one focused training cycle before you reassess.")
            chipGrid(Self.weekOptions.map { n in ("\(n) wk", weeks == n, { weeks = n }) })
            Toggle("End with a deload (recovery) week", isOn: Binding(get: { includeDeload }, set: { deloadTouched = true; includeDeload = $0 }))
                .tint(Theme.accent).foregroundStyle(Theme.text).padding(.top, 4)
            if experience == .beginner {
                hint("As a beginner you can skip planned deloads for a while — steady weekly progress is the whole game early on.")
            }
        case .sport:
            header("Which sport are you supporting?", "Your sport sets the ceiling — the plan is built to fit around it, not compete with it.")
            ForEach(Sports.sports, id: \.id) { sp in
                option(sp.label, sp.blurb, active: sport.sport == sp.id) {
                    pick {
                        if sp.id != sport.sport {
                            sport.event = Sports.defaultEventFor(sp.id)
                            let allowed = Set(Sports.nigglesFor(sp.id).map(\.id))
                            sport.niggles = sport.niggles.filter { allowed.contains($0) }
                        }
                        sport.sport = sp.id
                    }
                }
            }
        case .sportEvent:
            header("Which \(Sports.sportLabel(sport.sport).lowercased()) distance?", "Distance changes the job: short races reward strength and power, long ones reward staying in one piece.")
            ForEach(Sports.eventsFor(sport.sport), id: \.id) { e in
                option(e.label, e.blurb, active: sport.event == e.id) { pick { sport.event = e.id } }
            }
        case .raceProximity:
            header("When's your next race?", "This decides how much of the block builds strength and how much just holds it.")
            ForEach(PlanMath.raceProximity, id: \.id) { r in
                option(r.label, r.blurb, active: sport.proximity.rawValue == r.id) {
                    pick { if let v = RaceProximity(rawValue: r.id) { sport.proximity = v } }
                }
            }
        case .sportLoad:
            header("How many hours a week of \(Sports.sportLabel(sport.sport).lowercased()) right now?", "Be honest — this is what decides how much lifting you can absorb without digging a hole.")
            ForEach(PlanMath.enduranceLoads, id: \.id) { l in
                option(l.label, l.blurb, active: sport.load.rawValue == l.id) {
                    pick { if let v = EnduranceLoad(rawValue: l.id) { sport.load = v } }
                }
            }
        case .weakLink:
            header("Which part needs the most help?", "The plan biases toward it — a little, not a lot.")
            ForEach(PlanMath.disciplines, id: \.id) { d in
                option(d.label, d.blurb, active: sport.weakLink.rawValue == d.id) {
                    pick { if let v = Discipline(rawValue: d.id) { sport.weakLink = v } }
                }
            }
        case .niggles:
            header("Any recurring niggles?", "Pick anything that flares up. Each one reroutes the plan rather than just being noted.", optional: true)
            ForEach(Sports.nigglesFor(sport.sport), id: \.id) { n in
                let active = sport.niggles.contains(n.id)
                option(n.label, n.blurb, active: active) {
                    if active { sport.niggles.removeAll { $0 == n.id } } else { sport.niggles.append(n.id) }
                }
            }
            hint("Leave everything unpicked if nothing's bothering you.")
        case .sportWeeks:
            header("How long should this block run?", "One focused training cycle before you reassess. Your call — the plan shapes itself around the length you pick.")
            chipGrid(Self.sportWeekOptions.map { n in ("\(n) wk", weeks == n, { weeks = n }) })
            hint(sport.proximity == .soon
                 ? "With a race inside 8 weeks, most of whatever length you pick will be spent holding strength rather than building it."
                 : sport.proximity == .none || sport.proximity == .far
                    ? "With no race close, the whole block can build — longer means more strength banked before race season."
                    : "The plan builds through the first part of the block and holds through the rest.")
        case .startDate:
            header("When do you want to start?", "Pick a Monday to line up with weekly tracking.")
            DatePicker("Start date", selection: $startDate, displayedComponents: .date)
                .datePickerStyle(.graphical)
                .tint(Theme.accent)
                .padding(8)
                .background(RoundedRectangle(cornerRadius: 14).fill(Theme.card))
            let cut = PlanMath.weeksCutShort(runningBlock, startDateValue)
            if cut > 0 {
                hint("⚠ This ends your current block \(cut) week\(cut == 1 ? "" : "s") early.")
                Button("Start after it ends instead") {
                    if let ts = PlanMath.parsePlanDate(PlanMath.nextBlockStart(runningBlock)) { startDate = Fmt.date(ts) }
                }
                .buttonStyle(SecondaryButtonStyle())
            } else if startsLater, runningBlock != nil {
                hint("Your current training keeps running until then — the new workouts install on the start date.")
            }
            if let pending = PlanStore.getPlanState().pendingActivation {
                hint("This replaces the block you already have scheduled for \(Fmt.planDate(pending.block.startDate)).")
            }
        }
    }

    // MARK: Structure stage

    @ViewBuilder private var structureStage: some View {
        if let p = proposal {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 4) {
                        Eyebrow(p.confidence.level == .high ? "Personalized to your training"
                                : p.confidence.level == .medium ? "Partly personalized" : "Evidence-based starting point")
                        Text(p.confidence.detail).font(.caption).foregroundStyle(Theme.muted)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .card(highlighted: true)

                    section(p.input.templateId != nil ? "Your training plan" : "Training split") {
                        Text(p.splitName).font(.headline).foregroundStyle(Theme.text)
                        Text(scheduleLine(p)).font(.caption.weight(.semibold)).foregroundStyle(Theme.accentBright)
                        hint(p.splitReason)
                        if let note = options[chosen].note {
                            hint("\(chosen == 0 ? "Why this one:" : "How it compares:") \(note)")
                        }
                        if options.count > 1 {
                            Button(showOthers ? "Hide the other plans" : "See \(options.count - 1) other plans that could work") {
                                withAnimation(.snappy) { showOthers.toggle() }
                            }
                            .buttonStyle(SecondaryButtonStyle(tone: Theme.accentBright))
                        }
                        if showOthers {
                            ForEach(options.indices.filter { $0 != chosen }, id: \.self) { planOptionCard($0) }
                        }
                    }
                    if !second { section("The \(p.phases.count) weeks") {
                        ForEach(Array(p.phases.enumerated()), id: \.offset) { i, phase in
                            let info = PlanMath.phaseInfo(phase)
                            HStack(alignment: .top, spacing: 10) {
                                Text("W\(i + 1)").font(.caption.weight(.bold)).monospacedDigit().foregroundStyle(Theme.accentBright).frame(width: 30, alignment: .leading)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(info.label).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                                    Text(info.blurb).font(.caption).foregroundStyle(Theme.muted)
                                }
                            }
                        }
                        ForEach(p.phaseNotes, id: \.self) { hint($0) }
                    } }
                    section(second ? "How it runs" : "Coaching intent") {
                        Text(p.intent).font(.footnote).foregroundStyle(Theme.text)
                        hint(p.progression)
                    }
                    if !p.guidanceNotes.isEmpty {
                        section("What the coach took from your answers") {
                            ForEach(p.guidanceNotes, id: \.self) { n in
                                Label(n, systemImage: "checkmark").font(.caption).foregroundStyle(Theme.greenBright)
                            }
                        }
                    }
                    if !p.warnings.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(p.warnings, id: \.self) { w in
                                Label(w, systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(Theme.amber)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .card()
                    }
                }
                .padding(16)
            }
            .safeAreaInset(edge: .bottom) {
                Button("Show me the workouts") { withAnimation(.snappy) { stage = .workouts } }
                    .buttonStyle(PrimaryButtonStyle()).padding(16).background(Theme.bg.opacity(0.92))
            }
            .navigationTitle("Your plan")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { withAnimation(.snappy) { stage = .questions } } label: { Image(systemName: "chevron.left") }
                        .accessibilityLabel("Back to questions")
                }
            }
        }
    }

    private func planOptionCard(_ index: Int) -> some View {
        let option = options[index]
        return Button {
            Haptics.tap()
            withAnimation(.snappy) { review(index); showOthers = false }
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text(option.proposal.splitName).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    if index == 0 { Text("Recommended").font(.caption2.weight(.bold)).foregroundStyle(Theme.accentBright) }
                }
                Text(scheduleLine(option.proposal)).font(.caption.weight(.semibold)).foregroundStyle(Theme.accentBright)
                hint(option.proposal.splitReason)
                if let note = option.note { Text(note).font(.caption).foregroundStyle(Theme.text) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .multilineTextAlignment(.leading)
            .padding(12)
            .background(RoundedRectangle(cornerRadius: 14).stroke(Theme.hairline))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    // MARK: Workouts stage

    private var canActivate: Bool { !days.isEmpty && days.allSatisfy { !$0.exercises.isEmpty } }

    private var workoutsStage: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                hint("Every pick is explained — swap, remove, reorder or add exercises before the plan goes live. The best plan is the one you'll actually run.")
                section("Name (optional)") {
                    TextField(second ? PlanMath.goalLabel(goal) : "e.g. Winter strength", text: Binding(get: { title }, set: { typedTitle = $0 }))
                        .padding(12)
                        .background(RoundedRectangle(cornerRadius: 12).fill(Theme.input))
                        .foregroundStyle(Theme.text)
                }
                ForEach(days, id: \.id) { day in
                    section("\(day.label) · \(day.muscleGroups)") {
                        ForEach(Array(day.exercises.enumerated()), id: \.element.id) { idx, ex in
                            reviewRow(day: day, ex: ex, index: idx)
                            if idx < day.exercises.count - 1 { Divider().overlay(Theme.hairline) }
                        }
                        if day.exercises.isEmpty {
                            Text("This day is empty — add an exercise, or the plan can't activate.").font(.caption).foregroundStyle(Theme.red)
                        }
                        Button { addTarget = AddTarget(dayId: day.id, replacing: nil) } label: {
                            Label("Add exercise", systemImage: "plus")
                        }
                        .buttonStyle(SecondaryButtonStyle(tone: Theme.accentBright))
                        .padding(.top, 4)
                    }
                }
            }
            .padding(16)
        }
        .safeAreaInset(edge: .bottom) {
            Button(second ? "Start this program" : startsLater ? "Schedule plan — starts \(Fmt.planDate(startDateValue))" : "Activate plan — starts now", action: activate)
                .buttonStyle(PrimaryButtonStyle()).disabled(!canActivate)
                .padding(16).background(Theme.bg.opacity(0.92))
        }
        .navigationTitle("Your workouts")
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { withAnimation(.snappy) { stage = .structure } } label: { Image(systemName: "chevron.left") }
                    .accessibilityLabel("Back to structure")
            }
        }
        .sheet(item: $swapTarget) { ref in swapSheet(ref) }
        .sheet(item: $addTarget) { target in
            let day = days.first { $0.id == target.dayId }
            AddExerciseSheet(exclude: Set(day?.exercises.map(\.id) ?? []), snapshot: snapshot,
                             title: target.replacing.map { id in "Replace \(day?.exercises.first { $0.id == id }?.name ?? "")" } ?? "Add to \(day?.label ?? "day")",
                             goal: .some(goal), experience: planExperience) { slot in
                addTarget = nil
                if let old = target.replacing {
                    swap(dayId: target.dayId, oldId: old, with: slot, reason: "Your pick — dosed for this plan’s goal.")
                } else {
                    add(dayId: target.dayId, slot)
                }
            }
        }
    }

    private func reviewRow(day: WorkoutDay, ex: Exercise, index: Int) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(ProgramMath.slotDisplayName(ex)).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                        .lineLimit(nil).fixedSize(horizontal: false, vertical: true)
                    Text((Loading.openingLabel(ex) ?? ProgramMath.prescriptionLabel(ex)) + (ex.weeks.map { " · \(ProgramMath.weeksLabel($0))" } ?? "") + (ex.repLow != nil && Catalog.isTimedExercise(ex.id) ? "s" : ""))
                        .font(.caption).monospacedDigit().foregroundStyle(Theme.muted)
                    if let later = ProgramMath.laterLabel(ex) {
                        Text(later).font(.caption).foregroundStyle(Theme.accentBright)
                    }
                }
                Spacer()
                Menu {
                    Button { move(dayId: day.id, exerciseId: ex.id, by: -1) } label: { Label("Move up", systemImage: "arrow.up") }
                        .disabled(index == 0)
                    Button { move(dayId: day.id, exerciseId: ex.id, by: 1) } label: { Label("Move down", systemImage: "arrow.down") }
                        .disabled(index == day.exercises.count - 1)
                    Button { swapTarget = SlotRef(dayId: day.id, exerciseId: ex.id) } label: { Label("Replace…", systemImage: "arrow.left.arrow.right") }
                    Button(role: .destructive) { remove(dayId: day.id, exerciseId: ex.id) } label: { Label("Remove", systemImage: "trash") }
                } label: {
                    Image(systemName: "ellipsis.circle").font(.title3).foregroundStyle(Theme.muted)
                }
                .accessibilityLabel("Edit \(ex.name)")
            }
            if let d = decisions["\(day.id):\(ex.id)"] {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(d.badge).font(.caption2.weight(.bold)).foregroundStyle(d.tone)
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Capsule().fill(d.tone.opacity(0.14)))
                    Text(d.reason).font(.caption).foregroundStyle(Theme.muted)
                }
            }
        }
        .padding(.vertical, 4)
    }

    /// "4 days a week, up to about 55 minutes"
    private func scheduleLine(_ p: PlanProposal) -> String {
        "\(p.days.count) days a week, up to about \(Int((Double(p.longestWorkout) / 5).rounded()) * 5) minutes"
    }

    private func swapSheet(_ ref: SlotRef) -> some View {
        let day = days.first { $0.id == ref.dayId }
        let ex = day?.exercises.first { $0.id == ref.exerciseId }
        let allIds = Set(days.flatMap { $0.exercises.map(\.id) })
        let gear = Gear(access: equipment, only: PlanTemplates.template(proposal?.input.templateId)?.only)
        let suggestions: [ReplacementSuggestion] = (day != nil && ex != nil)
            ? Array(Substitution.suggestReplacements(ex!, day!, snapshot, limit: 5, goal: goal, experience: experience, gear: gear).filter { !allIds.contains($0.exercise.id) }.prefix(3))
            : []
        return NavigationStack {
            List {
                Section(suggestions.isEmpty ? "No close match for this slot" : "Coach's picks") {
                    ForEach(suggestions, id: \.exercise.id) { s in
                        Button {
                            guard let ex else { return }
                            // A ranked suggestion trains the same muscle in the same role, so it keeps the slot's programming.
                            let next = Exercise(id: s.exercise.id, name: s.exercise.name, sets: ex.sets, repLow: ex.repLow, repHigh: ex.repHigh)
                            swapTarget = nil
                            swap(dayId: ref.dayId, oldId: ex.id, with: next, reason: s.reasons.first ?? "Your pick during review.")
                        } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.exercise.name).foregroundStyle(Theme.text)
                                if let r = s.reasons.first { Text(r).font(.caption).foregroundStyle(Theme.muted) }
                            }
                        }
                    }
                }
                Section {
                    Button("Search all exercises…") {
                        swapTarget = nil
                        Task { try? await Task.sleep(for: .milliseconds(350)); addTarget = AddTarget(dayId: ref.dayId, replacing: ref.exerciseId) }
                    }
                }
            }
            .scrollContentBackground(.hidden).screenBackground()
            .navigationTitle("Replace \(ex?.name ?? "")").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { swapTarget = nil } } }
        }
        .presentationDetents([.medium, .large])
    }

    // MARK: Review edits

    private func swap(dayId: Int, oldId: String, with next: Exercise, reason: String) {
        guard let di = days.firstIndex(where: { $0.id == dayId }),
              let ei = days[di].exercises.firstIndex(where: { $0.id == oldId }) else { return }
        let oldName = days[di].exercises[ei].name
        days[di].exercises[ei] = next
        decisions["\(dayId):\(oldId)"] = nil
        decisions["\(dayId):\(next.id)"] = ReviewDecision(badge: "Replaces \(oldName)", tone: Theme.amber, reason: reason)
    }

    private func add(dayId: Int, _ slot: Exercise) {
        guard let di = days.firstIndex(where: { $0.id == dayId }), !days[di].exercises.contains(where: { $0.id == slot.id }) else { return }
        days[di].exercises.append(slot)
        decisions["\(dayId):\(slot.id)"] = ReviewDecision(badge: "New", tone: Theme.accentBright, reason: "Added by you — dosed for this plan’s goal.")
    }

    private func remove(dayId: Int, exerciseId: String) {
        guard let di = days.firstIndex(where: { $0.id == dayId }) else { return }
        days[di].exercises.removeAll { $0.id == exerciseId }
    }

    private func move(dayId: Int, exerciseId: String, by delta: Int) {
        guard let di = days.firstIndex(where: { $0.id == dayId }),
              let i = days[di].exercises.firstIndex(where: { $0.id == exerciseId }) else { return }
        let j = i + delta
        guard j >= 0, j < days[di].exercises.count else { return }
        withAnimation(.snappy) { days[di].exercises.swapAt(i, j) }
    }

    // MARK: Building blocks

    private func rank(_ x: ExperienceLevel) -> Int { x == .beginner ? 0 : x == .intermediate ? 1 : 2 }

    @ViewBuilder private func header(_ title: String, _ subtitle: String, optional: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if optional { Eyebrow("Optional", tone: Theme.faint) }
            Text(title).font(.title2.weight(.bold)).foregroundStyle(Theme.text)
            Text(subtitle).font(.subheadline).foregroundStyle(Theme.muted)
        }
        .padding(.bottom, 4)
    }

    private func option(_ label: String, _ blurb: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(label).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                    Text(blurb).font(.caption).foregroundStyle(Theme.muted).multilineTextAlignment(.leading)
                }
                Spacer()
                if active { Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.accentBright) }
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 14).fill(active ? Theme.accent.opacity(0.16) : Theme.card))
            .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(active ? Theme.accent.opacity(0.6) : Theme.hairline))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(active ? .isSelected : [])
    }

    private func chipGrid(_ items: [(String, Bool, () -> Void)], large: Bool = false) -> some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: large ? 56 : 100), spacing: 8)], spacing: 8) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, item in
                Button(action: item.2) {
                    Text(item.0)
                        .font(large ? .title3.weight(.bold) : .subheadline.weight(.semibold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, large ? 16 : 11)
                        .background(RoundedRectangle(cornerRadius: 12).fill(item.1 ? Theme.accent.opacity(0.9) : Theme.input))
                        .foregroundStyle(item.1 ? .white : Theme.text)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(item.1 ? .isSelected : [])
            }
        }
    }

    private func section<Content: View>(_ title: String, @ViewBuilder _ content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionLabel(title)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
    }

    private func hint(_ text: String) -> some View {
        Text(text).font(.caption).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
    }

    private func note(_ text: String) -> some View {
        Text(text).font(.caption).foregroundStyle(Theme.accentBright)
            .padding(10).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 10).fill(Theme.accent.opacity(0.12)))
    }
}
