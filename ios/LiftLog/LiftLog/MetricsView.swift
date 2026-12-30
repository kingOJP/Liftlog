import SwiftUI
import Charts
import LiftLogCore

/// The Progress tab (MetricsView.tsx): Coach / Progress / PRs.
struct MetricsView: View {
    @Environment(AppModel.self) private var model
    enum Tab: Hashable { case coach, progress, prs }
    @State private var tab: Tab = .coach
    @State private var metrics: MetricsData?
    @State private var coaching: Coaching?
    @State private var heat: HeatmapData?
    @State private var rangeSummary: RangeSummary?
    @State private var preset: HeatPreset = Heatmap.defaultHeatRange().preset
    @State private var selectedWeek: Int?
    @State private var showAllProgress = false
    @State private var historyFor: (id: String, name: String)?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    if let m = metrics, m.hasData {
                        Pills(options: [(Tab.coach, "Coach"), (.progress, "Progress"), (.prs, "PRs")], selection: $tab)
                        switch tab {
                        case .coach: coachPanel(m)
                        case .progress: progressPanel
                        case .prs: prsPanel
                        }
                    } else if metrics != nil {
                        ContentUnavailableView("No workouts logged yet", systemImage: "chart.bar",
                                               description: Text("Finish a workout and your coaching, muscle volume and trends show up here."))
                            .padding(.top, 60)
                    }
                }
                .padding(16)
            }
            .screenBackground()
            .navigationTitle("Progress")
            .toolbar {
                if tab == .coach, metrics?.hasData == true {
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu {
                            ForEach(Heatmap.heatPresets.filter { $0.id != .custom }, id: \.id) { p in Button(p.menu) { preset = p.id } }
                        } label: { Label(Heatmap.presetCopy(preset).menu, systemImage: "calendar") .font(.footnote) }
                    }
                }
            }
            .task(id: model.dataVersion) { reload() }
            .onChange(of: preset) { _, _ in reloadRange(model.snapshot()) }
            .sheet(isPresented: Binding(get: { historyFor != nil }, set: { if !$0 { historyFor = nil } })) {
                if let h = historyFor { ExerciseHistorySheet(exerciseId: h.id, name: h.name) }
            }
        }
    }

    private func reload() {
        let snap = model.snapshot()
        metrics = Metrics.computeMetrics(snap)
        coaching = Insights.computeCoaching(model.program, snap, phase: PlanStore.getActivePhase(), goal: PlanStore.getTrainingGoal(),
                                            phaseOf: PlanStore.getPhaseResolver(), experience: PlanStore.getExperience(),
                                            decisions: PlanStore.getCoachDecisions(),
                                            rulesRun: Loading.rulesInForce(model.program, PlanStore.getActiveWeek()), gear: PlanStore.getGear(),
                                            side: SidePrograms.running(), lifting: PlanStore.getLiftingExperience())
        reloadRange(snap)
    }

    private func reloadRange(_ snap: TrainingSnapshot) {
        let win = Heatmap.rangeWindow(HeatRange(preset: preset))
        heat = Heatmap.computeMuscleHeat(snap, win.from, win.to)
        rangeSummary = Metrics.computeRangeSummary(snap, win.from, win.to)
    }

    private var band: VolumeTarget { Analytics.volumeTargetFor(PlanStore.getTrainingGoal(), PlanStore.getExperience()) }
    private var unit: String { Units.unitLabelFor() }

    // MARK: Coach

    @ViewBuilder private func coachPanel(_ m: MetricsData) -> some View {
        if let c = coaching {
            if !c.highlights.isEmpty { insightGroup("What's working", icon: "arrow.up.right", tone: Theme.greenBright, c.highlights) }
            if !c.opportunities.isEmpty { insightGroup("Biggest opportunities", icon: "target", tone: Theme.amber, c.opportunities) }
            if !c.plan.changes.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    SectionLabel("Program adjustments", tone: Theme.accentBright)
                    ForEach(c.plan.changes, id: \.key) { ch in
                        Button { historyFor = (ch.exerciseId, ch.exerciseName) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(ch.dayLabel) · \(ch.exerciseName): \(ch.fromSets) → \(ch.toSets) sets").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                                Text(ch.reason).font(.caption).foregroundStyle(Theme.muted)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.plain)
                    }
                    Text("Applied to your next workouts — each is explained again when you open the day.").font(.caption2).foregroundStyle(Theme.faint)
                }
                .card()
            }
            if let heat { heatmapCard(heat) }
        }
        HStack(spacing: 10) {
            statTile(Fmt.volume(Double(m.summary.totalWorkouts)), "Total workouts")
            statTile(Fmt.volume(Units.toDisplay(m.summary.totalVolume)), "Total \(unit) lifted")
        }
        if let r = rangeSummary {
            HStack(spacing: 10) {
                statTile(Fmt.volume(Units.toDisplay(r.volume)), "\(Heatmap.presetCopy(preset).menu) (\(unit))")
                statTile(Fmt.delta(r.deltaPct), Heatmap.presetCopy(preset).vsLabel, tone: r.deltaPct.map { $0 < 0 ? Theme.amber : Theme.greenBright } ?? Theme.muted)
            }
        }
        if !m.unclassifiedExercises.isEmpty {
            Text("\(Fmt.plural(m.unclassifiedExercises.count, "exercise")) missing a primary muscle: \(m.unclassifiedExercises.joined(separator: ", ")). Set it on the web app's exercise screen to include them on the heatmap.")
                .font(.caption).foregroundStyle(Theme.faint).frame(maxWidth: .infinity, alignment: .leading).card(padding: 12)
        }
        weeklyVolumeCard(m)
    }

    private func insightGroup(_ title: String, icon: String, tone: Color, _ items: [Insight]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) { Image(systemName: icon).font(.caption.weight(.bold)); SectionLabel(title, tone: tone) }.foregroundStyle(tone)
            ForEach(Array(items.enumerated()), id: \.offset) { _, ins in
                Button { if let id = ins.exerciseId { historyFor = (id, ins.exerciseName ?? ProgramStore.getExerciseName(id)) } } label: {
                    HStack(alignment: .top, spacing: 10) {
                        Image(systemName: insightIcon(ins.kind)).foregroundStyle(tone).frame(width: 22)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(ins.title).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                            Text(ins.detail).font(.caption).foregroundStyle(Theme.muted)
                        }
                        Spacer()
                        if ins.exerciseId != nil { Image(systemName: "chevron.right").font(.caption).foregroundStyle(Theme.faint) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.plain)
            }
        }
        .card()
    }

    private func insightIcon(_ k: InsightKind) -> String {
        switch k {
        case .pr: return "trophy"; case .trendUp: return "arrow.up.right"; case .volumeUp: return "chart.bar"; case .consistency: return "calendar"
        case .trendDown: return "arrow.down.right"; case .plateau: return "arrow.right"; case .volumeHigh: return "flame"; case .programGap: return "target"
        }
    }

    private func heatmapCard(_ heat: HeatmapData) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack { Image(systemName: "flame").foregroundStyle(Theme.accentBright); Text("Training heatmap").font(.headline).foregroundStyle(Theme.text) }
            Text("Average weekly sets per muscle over \(Heatmap.presetCopy(preset).phrase), against your goal's \(JS.string(band.low))–\(JS.string(band.high)) band.").font(.caption).foregroundStyle(Theme.muted)
            ForEach(MuscleGroup.allCases.filter { heat.byMuscle[$0] != nil }.sorted { (heat.byMuscle[$0]?.weeklyRate ?? 0) > (heat.byMuscle[$1]?.weeklyRate ?? 0) }, id: \.self) { m in
                let rate = heat.byMuscle[m]?.weeklyRate ?? 0
                HStack(spacing: 10) {
                    Text(m.rawValue).font(.caption).foregroundStyle(Theme.text).frame(width: 86, alignment: .leading)
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Theme.input)
                            Capsule().fill(Color(cssHex: Heatmap.heatColor(rate, band)) ?? Theme.accent)
                                .frame(width: g.size.width * min(1, rate / (band.high * 1.25)))
                            // the band
                            Rectangle().fill(Theme.greenBright.opacity(0.35)).frame(width: 1.5).offset(x: g.size.width * (band.low / (band.high * 1.25)))
                            Rectangle().fill(Theme.greenBright.opacity(0.35)).frame(width: 1.5).offset(x: g.size.width * (band.high / (band.high * 1.25)))
                        }
                    }
                    .frame(height: 10)
                    Text(JS.toFixed(rate, 1)).font(.caption).monospacedDigit().foregroundStyle(Theme.muted).frame(width: 34, alignment: .trailing)
                    Text(Heatmap.heatLabel(rate, band)).font(.caption2).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(Theme.faint).frame(width: 64, alignment: .leading)
                }
            }
            if let split = Heatmap.splitInsight(heat, nil) {
                Text("\(Int(split.pct))% of your sets went to the \(Heatmap.bodyHalfLabel[split.half] ?? split.half.rawValue).").font(.caption).foregroundStyle(Theme.muted)
            }
        }
        .card()
    }

    private func statTile(_ value: String, _ label: String, tone: Color = Theme.text) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value).font(.title3.weight(.bold)).monospacedDigit().foregroundStyle(tone)
            Text(label).font(.caption).foregroundStyle(Theme.faint)
        }
        .frame(maxWidth: .infinity, alignment: .leading).card(padding: 12)
    }

    private func weeklyVolumeCard(_ m: MetricsData) -> some View {
        let weeks = m.weeklyVolume.map { (w: $0, v: Units.toDisplay($0.value).rounded()) }
        let currentIdx = weeks.firstIndex { $0.w.isCurrent } ?? max(0, weeks.count - 1)
        let idx = selectedWeek.flatMap { $0 < weeks.count ? $0 : nil } ?? currentIdx
        let week = weeks.indices.contains(idx) ? weeks[idx] : nil
        let before = idx > 0 ? weeks[idx - 1] : nil
        let delta: Int? = (week != nil && !week!.w.isCurrent && (before?.v ?? 0) > 0) ? Int((((week!.v - before!.v) / before!.v) * 100).rounded()) : nil
        return VStack(alignment: .leading, spacing: 10) {
            HStack { Image(systemName: "chart.bar").foregroundStyle(Theme.accentBright); Text("Weekly volume").font(.headline).foregroundStyle(Theme.text) }
            Text("Weight × reps each week, Monday to Sunday. Tap a bar to read it.").font(.caption).foregroundStyle(Theme.muted)
            if let week {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(Fmt.volume(week.v)).font(.title2.weight(.bold)).monospacedDigit().foregroundStyle(Theme.text)
                    Text(unit).font(.caption).foregroundStyle(Theme.faint)
                    Spacer()
                    Text(week.w.isCurrent ? "This week so far" : "Week of \(week.w.label)").font(.caption).foregroundStyle(Theme.muted)
                    if let delta { Text(Fmt.delta(Double(delta))).font(.caption.weight(.semibold)).foregroundStyle(delta < 0 ? Theme.amber : Theme.greenBright) }
                }
            }
            Chart(Array(weeks.enumerated()), id: \.offset) { i, w in
                BarMark(x: .value("Week", w.w.label), y: .value("Volume", w.v))
                    .foregroundStyle(i == idx ? Theme.accentBright : w.w.isCurrent ? Theme.accent : Theme.accent.opacity(0.45))
                    .cornerRadius(4)
            }
            .chartXAxis { AxisMarks { _ in AxisValueLabel().foregroundStyle(Theme.faint).font(.caption2) } }
            .chartYAxis { AxisMarks { _ in AxisGridLine().foregroundStyle(Theme.hairline); AxisValueLabel().foregroundStyle(Theme.faint) } }
            .chartOverlay { proxy in
                GeometryReader { g in
                    Rectangle().fill(.clear).contentShape(Rectangle())
                        .onTapGesture { loc in
                            let x = loc.x - g[proxy.plotFrame!].origin.x
                            if let label: String = proxy.value(atX: x), let i = weeks.firstIndex(where: { $0.w.label == label }) { selectedWeek = i }
                        }
                }
            }
            .frame(height: 150)
        }
        .card()
    }

    // MARK: Progress

    private var progressPanel: some View {
        let programIds = Set((model.program + SidePrograms.running().flatMap(\.days)).flatMap { $0.exercises.map(\.id) })
        let now = LiftLogEnv.now()
        let rank: [ProgressStatus: Int] = [.declining: 0, .stalled: 1, .progressing: 2, .steady: 3]
        let all = (coaching?.progress ?? [])
            .filter { programIds.contains($0.exerciseId) || now - $0.lastTs <= 60 * 86_400_000 }
            .sorted { a, b in
                if rank[a.status]! != rank[b.status]! { return rank[a.status]! < rank[b.status]! }
                if programIds.contains(a.exerciseId) != programIds.contains(b.exerciseId) { return programIds.contains(a.exerciseId) }
                return a.totalSessions > b.totalSessions
            }
        let shown = showAllProgress ? all : Array(all.prefix(8))
        return VStack(alignment: .leading, spacing: 10) {
            SectionLabel("Lift by lift")
            if all.isEmpty { Text("A verdict needs three hard sessions on a lift.").font(.footnote).foregroundStyle(Theme.faint) }
            ForEach(shown, id: \.exerciseId) { p in
                Button { historyFor = (p.exerciseId, p.name) } label: {
                    HStack(spacing: 10) {
                        Circle().fill(statusColor(p.status)).frame(width: 8, height: 8)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.name).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                            Text(p.evidence.first ?? "").font(.caption).foregroundStyle(Theme.muted).lineLimit(2)
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 2) {
                            Text(Progress.statusLabel[p.status] ?? "").font(.caption.weight(.semibold)).foregroundStyle(statusColor(p.status))
                            if let d = p.e1rmChangePct { Text("e1RM \(Fmt.delta(d))").font(.caption2).monospacedDigit().foregroundStyle(Theme.faint) }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.plain)
                .card(padding: 12)
            }
            if all.count > shown.count { Button("Show all \(all.count) lifts") { showAllProgress = true }.font(.footnote).foregroundStyle(Theme.accentBright) }
            if let c = coaching, !c.muscleVolume.isEmpty {
                SectionLabel("This week's sets per muscle").padding(.top, 8)
                ForEach(c.muscleVolume.filter { $0.inProgram || $0.sets > 0 }, id: \.muscle) { mv in
                    HStack {
                        Text(mv.muscle.rawValue).font(.subheadline).foregroundStyle(Theme.text)
                        Spacer()
                        Text(JS.toFixed(mv.sets, 1)).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Theme.text)
                        Text(mv.status == .low ? "low" : mv.status == .high ? "high" : "in band").font(.caption)
                            .foregroundStyle(mv.status == .optimal ? Theme.greenBright : Theme.amber).frame(width: 52, alignment: .trailing)
                    }
                    .padding(.vertical, 6)
                    Divider().overlay(Theme.hairline)
                }
                Text("Band: \(JS.string(band.low))–\(JS.string(band.high)) hard sets a week for your goal and level.").font(.caption2).foregroundStyle(Theme.faint)
            }
        }
    }

    // MARK: PRs

    private var prsPanel: some View {
        let prs = (coaching?.progress ?? []).flatMap { p in p.recentPRs.map { (ts: $0.ts, label: $0.label, name: p.name, id: p.exerciseId) } }
            .sorted { $0.ts > $1.ts }.prefix(20)
        return VStack(alignment: .leading, spacing: 10) {
            SectionLabel("Recent personal records")
            if prs.isEmpty { Text("No PRs in the recent window yet — they show up here the session you set them.").font(.footnote).foregroundStyle(Theme.faint) }
            ForEach(Array(prs.enumerated()), id: \.offset) { _, pr in
                Button { historyFor = (pr.id, pr.name) } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "trophy.fill").foregroundStyle(Theme.amber)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(pr.name).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                            Text(pr.label).font(.caption).foregroundStyle(Theme.muted)
                        }
                        Spacer()
                        Text(Fmt.relativeDay(pr.ts)).font(.caption).foregroundStyle(Theme.faint)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.plain).card(padding: 12)
            }
        }
    }
}

extension Color {
    /// "#7C72E8" / "rgb(...)"-free hex from the heat scale.
    init?(cssHex: String) {
        var s = cssHex.trimmingCharacters(in: .whitespaces)
        guard s.hasPrefix("#") else { return nil }
        s.removeFirst()
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        self.init(hex: v)
    }
}
