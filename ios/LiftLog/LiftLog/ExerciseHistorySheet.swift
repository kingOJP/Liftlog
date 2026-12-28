import SwiftUI
import Charts
import LiftLogCore

/// Everything about one lift (ExerciseHistorySheet.tsx): verdict with
/// evidence, bests, the e1RM trend, every session.
struct ExerciseHistorySheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let exerciseId: String
    let name: String
    @State private var rows: [(ts: Double, sets: [SetLog], note: String?)] = []
    @State private var e1rm: [E1rmPoint] = []
    @State private var progress: ExerciseProgress?
    @State private var bests: (heaviest: Double, e1rm: Double, reps: Double) = (0, 0, 0)
    @State private var showAll = false

    private var timed: Bool { Catalog.unitFor(exerciseId) == .seconds }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let p = progress {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(Progress.statusLabel[p.status] ?? "").font(.headline).foregroundStyle(statusColor(p.status))
                                Spacer()
                                Text("\(p.sessions) of \(p.totalSessions) sessions").font(.caption).foregroundStyle(Theme.faint)
                            }
                            ForEach(p.evidence, id: \.self) { Text("• \($0)").font(.footnote).foregroundStyle(Theme.muted) }
                        }
                        .card()
                    }
                    if !timed {
                        HStack(spacing: 10) {
                            stat(Units.fmtWeight(bests.heaviest), bests.heaviest < 0 ? "Least help" : "Heaviest")
                            stat(bests.e1rm > 0 ? Units.fmtWeight(bests.e1rm.rounded()) : "—", "Best e1RM")
                            stat(JS.string(bests.reps), "Most reps")
                        }
                    }
                    if e1rm.count >= 2 && !timed {
                        VStack(alignment: .leading, spacing: 8) {
                            SectionLabel("Estimated 1RM")
                            Chart(e1rm, id: \.ts) { p in
                                LineMark(x: .value("Date", Fmt.date(p.ts)), y: .value("e1RM", Units.toDisplay(p.value)))
                                    .foregroundStyle(Theme.accentBright).interpolationMethod(.monotone)
                                PointMark(x: .value("Date", Fmt.date(p.ts)), y: .value("e1RM", Units.toDisplay(p.value))).foregroundStyle(Theme.accentBright)
                            }
                            .chartYScale(domain: .automatic(includesZero: false))
                            .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in AxisValueLabel(format: .dateTime.month(.abbreviated).day()).foregroundStyle(Theme.faint) } }
                            .chartYAxis { AxisMarks { _ in AxisGridLine().foregroundStyle(Theme.hairline); AxisValueLabel().foregroundStyle(Theme.faint) } }
                            .frame(height: 160)
                        }
                        .card()
                    }
                    VStack(alignment: .leading, spacing: 10) {
                        SectionLabel("Sessions")
                        ForEach(Array((showAll ? rows : Array(rows.prefix(20))).enumerated()), id: \.offset) { _, r in
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text(Fmt.relativeDay(r.ts)).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.text)
                                    Spacer()
                                    Text(summary(r.sets)).font(.footnote).monospacedDigit().foregroundStyle(Theme.muted)
                                }
                                if let tag = extras(r.sets) { Text(tag).font(.caption2).foregroundStyle(Theme.faint) }
                                if let n = r.note, !n.isEmpty { Text(n).font(.caption).italic().foregroundStyle(Theme.faint) }
                            }
                            Divider().overlay(Theme.hairline)
                        }
                        if rows.count > 20 && !showAll { Button("Show all \(rows.count)") { showAll = true }.font(.footnote).foregroundStyle(Theme.accentBright) }
                        if rows.isEmpty { Text("No sessions yet.").font(.footnote).foregroundStyle(Theme.faint) }
                    }
                    .card()
                }
                .padding(16)
            }
            .screenBackground()
            .navigationTitle(name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .onAppear(perform: load)
        }
    }

    private func load() {
        let snap = model.snapshot()
        var out: [(Double, [SetLog], String?)] = []
        for s in snap.sessions {
            let sets = (snap.allSetsBySession[s.id ?? -1] ?? []).filter { $0.exerciseId == exerciseId }.sorted { $0.setNumber < $1.setNumber }
            if sets.isEmpty { continue }
            out.append((Analytics.sessionTimestamp(s), sets, s.note))
        }
        rows = out.sorted { $0.0 > $1.0 }
        e1rm = Analytics.e1rmSeries(snap)[exerciseId] ?? []
        var heaviest = -Double.infinity, best = 0.0, most = 0.0
        for r in rows { for s in r.sets where s.warmup != true && !Variations.isExtension(s.technique) {
            heaviest = max(heaviest, s.weight); most = max(most, s.reps)
            if s.weight > 0, s.reps <= 12, Variations.countsForStrength(s.technique) { best = max(best, Analytics.epley1RM(s.weight, s.reps)) }
        } }
        bests = (heaviest.isFinite ? heaviest : 0, best, most)
        progress = Progress.assessSnapshot(snap, PlanStore.getTrainingGoal(), include: { _ in true }, phaseOf: PlanStore.getPhaseResolver())[exerciseId]
    }

    private func summary(_ sets: [SetLog]) -> String {
        let work = sets.filter { $0.warmup != true && !Variations.isExtension($0.technique) }
        if timed { return work.map { "\(JS.string($0.reps))s" }.joined(separator: ", ") }
        if Set(work.map(\.weight)).count == 1, let w = work.first?.weight { return "\(Units.fmtWeight(w)) × \(work.map { JS.string($0.reps) }.joined(separator: ", "))" }
        return work.map { "\(Units.shortWeight($0.weight))×\(JS.string($0.reps))" }.joined(separator: ", ")
    }

    private func extras(_ sets: [SetLog]) -> String? {
        var parts: [String] = []
        let work = sets.filter { $0.warmup != true && !Variations.isExtension($0.technique) }
        if let first = work.first, let tag = Variations.variationLabel(Variations.styleOf(first)),
           work.allSatisfy({ Variations.variationLabel(Variations.styleOf($0)) == tag }) { parts.append(tag) }
        if sets.contains(where: { $0.warmup == true }) { parts.append("+ warm-up") }
        for t in Set(sets.compactMap(\.technique).filter(Variations.isExtension)) { parts.append("+ \(Variations.techniqueInfo(t).short)") }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.subheadline.weight(.bold)).monospacedDigit().foregroundStyle(Theme.text)
            Text(label).font(.caption2).foregroundStyle(Theme.faint)
        }
        .frame(maxWidth: .infinity).card(padding: 10)
    }
}

func statusColor(_ s: ProgressStatus) -> Color {
    switch s { case .progressing: return Theme.greenBright; case .steady: return Theme.muted; case .stalled: return Theme.amber; case .declining: return Theme.red }
}
