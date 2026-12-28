import SwiftUI
import LiftLogCore

/// One exercise in the workout: collapsed to a status line, or open with the
/// coach's number, the logged rows and the input row (ExerciseCard.tsx).
struct ExerciseCardView: View {
    let exercise: Exercise
    let entries: [SetEntry]
    let context: ExerciseContext?
    let expanded: Bool
    let editMode: Bool
    let onToggle: () -> Void
    let onLog: (SetEntry) -> Void
    let onEdit: (Int, SetEntry) -> Void
    let onDelete: (Int) -> Void
    var onRemove: (() -> Void)?
    var onRegress: ((ReplacementSuggestion) -> Void)?
    var onHistory: (() -> Void)?

    enum RowKind: Hashable { case work, warmup, extended(SetTechnique) }

    @State private var weightText = ""
    @State private var repsText = ""
    @State private var rowKind: RowKind = .work
    @State private var sticky = SetVariation()
    @State private var stickyApplied: String?
    /// Today's chosen load: once set 1 is logged at a weight of the lifter's own, later rows follow it.
    @State private var workingWeight: String?
    /// The same choice when the sets have different weights: today's share of the plan.
    @State private var loadScale = 1.0
    @State private var prefilledFor: String?
    @State private var showWhy = false
    @State private var editing: Int?
    @State private var extraSet = false
    @FocusState private var focus: Field?
    enum Field { case weight, reps }

    private var plan: SetPlan? { context?.plan }
    private var rec: WeightRec? { plan?.rec }
    private var unit: MeasureUnit { Catalog.unitFor(exercise.id) }
    private var timed: Bool { unit == .seconds }
    private var countLabel: String { Taxonomy.unitLabel(unit) }
    /// On an assisted machine the number is help, not load: labelled so, and stored negative.
    private var assisted: Bool {
        Catalog.getExerciseMeta(exercise.id).weightType == .assistedMachine || entries.contains { $0.weight < 0 }
            || (plan?.sets.contains { ($0.weight ?? 0) < 0 } ?? false)
    }
    private var weightUnit: String { Units.unitLabelFor() + (assisted ? " help" : "") }
    private func boxText(_ w: Double) -> String { JS.string(Units.toDisplay(abs(w))) }
    private var workingSoFar: Int { entries.filter(\.isWorking).count }
    private var remaining: [PrescribedSet] { plan.map { Array($0.sets.dropFirst(min(workingSoFar, $0.sets.count))) } ?? [] }
    private var activePrescription: PrescribedSet? { rowKind == .work && !extraSet ? remaining.first : nil }
    private var upcoming: [PrescribedSet] { activePrescription != nil ? Array(remaining.dropFirst()) : remaining }
    private var planComplete: Bool { plan != nil && remaining.isEmpty }
    private var done: Bool { plan != nil ? planComplete : !entries.isEmpty }
    private var lastWork: SetEntry? { entries.last { !$0.warmup } }
    /// The variations this exercise offers — grips by implement, a side where one arm or leg can work alone.
    private var options: VariationOptions { Variations.options(for: exercise.id, name: exercise.name, current: sticky) }
    private var targetLabel: String {
        if let plan, plan.byRule == true { return Loading.rowsLabel(plan.sets) }
        return ProgramMath.prescriptionLabel(exercise) + (timed ? "s" : "")
    }
    /// Sets of different weights (a wave, a top set and its back-offs) keep their
    /// spread: a lifter who goes 10% lighter today goes 10% lighter on each.
    private func prescribedText(_ w: Double?) -> String? {
        let uneven = Set(plan?.sets.map(\.weight) ?? []).count > 1
        guard uneven, let w else { return workingWeight ?? w.map(boxText) }
        return boxText(loadScale == 1 ? w : JS.round(w * loadScale / 5) * 5)
    }
    /// Hide the input row when the plan is done until the lifter asks for an extra set.
    private var showInput: Bool { plan == nil || !planComplete || extraSet || rowKind != .work }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            if expanded { body_.padding(.top, 12) }
        }
        .card(highlighted: expanded, padding: 14)
        .opacity(!expanded && done ? 0.85 : 1)
        .onAppear { prefill(force: true) }
        .onChange(of: entries.count) { _, _ in prefill(force: true); extraSet = false; rowKind = .work }
        .onChange(of: planSignature) { _, _ in workingWeight = nil; loadScale = 1; prefill(force: true) }
        .onChange(of: expanded) { _, open in if open { prefill(force: false) } else { focus = nil } }
        .sheet(item: Binding(get: { editing.map { EditTarget(index: $0) } }, set: { editing = $0?.index })) { t in
            EditSetSheet(entry: entries[t.index], timed: timed, label: label(for: t.index), exerciseId: exercise.id, exerciseName: exercise.name, assisted: assisted,
                         onSave: { onEdit(t.index, $0); editing = nil },
                         onDelete: { onDelete(t.index); editing = nil })
            .presentationDetents([.medium])
        }
    }

    private struct EditTarget: Identifiable { let index: Int; var id: Int { index } }

    private var planSignature: String {
        plan?.sets.map { "\($0.weight ?? -1):\($0.targetReps ?? -1)" }.joined(separator: "|") ?? ""
    }

    /// Fill the input row from the next prescribed set (or the chosen working weight).
    private func prefill(force: Bool) {
        let key = "\(workingSoFar)|\(planSignature)|\(workingWeight ?? "")|\(loadScale)"
        if !force && prefilledFor == key { return }
        prefilledFor = key
        if let p = activePrescription {
            // No prescription yet (a first session): follow what the lifter just did.
            let lastWorking = entries.last { $0.isWorking }
            weightText = prescribedText(p.weight) ?? lastWorking.map { boxText($0.weight) } ?? ""
            repsText = p.targetReps.map { JS.string(JS.round($0)) } ?? lastWorking.map { JS.string(JS.round($0.reps)) } ?? ""
        } else {
            weightText = workingWeight ?? (lastWork.map { boxText($0.weight) } ?? "")
            repsText = ""
        }
        let sig = Variations.variationKey(context?.variation)
        if stickyApplied != sig {
            stickyApplied = sig
            if entries.isEmpty { sticky = Variations.styleOf(context?.variation ?? SetVariation()) }
        }
    }

    // MARK: header

    private var header: some View {
        Button(action: onToggle) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                // Titled by what is being done: "Single Arm Close Grip Seated Cable Row".
                // Wraps over as many lines as it needs (never "…"): the variation is
                // the part a truncation would cut, and the part that matters.
                Text(Variations.variationName(exercise.name, sticky)).font(.headline).foregroundStyle(Theme.text)
                    .multilineTextAlignment(.leading).lineLimit(nil)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 8)
                // The numbers stay whole on one line; the name gives way by wrapping.
                if expanded {
                    Text(targetLabel).font(.footnote).foregroundStyle(Theme.muted).fixedSize()
                } else {
                    summary.fixedSize()
                    Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(Theme.faint)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private var summary: some View {
        let working = entries.filter(\.isWorking)
        if done {
            Label(doneLabel(working.isEmpty ? entries : working), systemImage: "checkmark")
                .font(.footnote.weight(.semibold)).foregroundStyle(Theme.greenBright)
        } else if !entries.isEmpty {
            Text("\(workingSoFar) / \(plan?.sets.count ?? exercise.sets)").font(.footnote.weight(.semibold)).monospacedDigit().foregroundStyle(Theme.accentBright)
        } else {
            HStack(spacing: 6) {
                if let rec { Text(recLabel(rec)).font(.footnote.weight(.semibold)).foregroundStyle(recTone(rec)) }
                Text(targetLabel).font(.footnote).foregroundStyle(Theme.muted)
            }
        }
    }

    private func doneLabel(_ sets: [SetEntry]) -> String {
        let n = sets.count
        if timed { return "\(n) hold\(n == 1 ? "" : "s")" }
        var counts: [Double: Int] = [:]
        for s in sets { counts[s.weight, default: 0] += 1 }
        let top = counts.max { a, b in a.value != b.value ? a.value < b.value : a.key < b.key }?.key ?? 0
        // A wave's sets differ by design, so its heaviest says more than its most common
        if plan?.byRule == true, counts.count > 1, let heaviest = counts.keys.max() { return "\(Fmt.plural(n, "set")) · up to \(Units.fmtWeight(heaviest))" }
        return "\(n) set\(n == 1 ? "" : "s")" + (top != 0 ? " · \(Units.fmtWeight(top))" : "")
    }

    private func recLabel(_ r: WeightRec) -> String {
        // Less help is progress: the arrow follows the number, the colour the verdict.
        let flip = r.weight < 0
        let arrow = r.direction == .hold ? "→" : (r.direction == .up) != flip ? "↑" : "↓"
        if let t = r.targetReps { return "\(arrow) \(JS.string(t)) \(timed ? "sec" : "reps")" }
        return "\(arrow) \(Units.fmtWeight(r.weight))"
    }

    private func recTone(_ r: WeightRec) -> Color {
        if r.kind == .reanchor { return Theme.accentBright }
        switch r.direction { case .up: return Theme.greenBright; case .down: return Theme.amber; case .hold: return Theme.muted }
    }

    // MARK: body

    private var body_: some View {
        VStack(alignment: .leading, spacing: 12) {
            coachLine
            if let r = context?.regression, let onRegress {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Three sessions short of the range. **\(r.exercise.name)** trains the same muscle with a way to start lighter — build strength there and come back to this.")
                        .font(.caption).foregroundStyle(Theme.muted)
                    Button("Add \(r.exercise.name) today") { onRegress(r) }.font(.caption.weight(.semibold)).foregroundStyle(Theme.accentBright)
                }
                .padding(10).background(RoundedRectangle(cornerRadius: 10).fill(Theme.input))
            }
            if !entries.isEmpty { loggedRows }
            if showInput { inputRow }
            footerActions
        }
    }

    @ViewBuilder private var coachLine: some View {
        let last = context?.last
        if rec != nil || last != nil || plan != nil {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 10) {
                    if let rec {
                        Button { withAnimation { showWhy.toggle() } } label: {
                            HStack(spacing: 4) {
                                Text(recLabel(rec)).font(.subheadline.weight(.bold))
                                Text("why").font(.caption2).foregroundStyle(Theme.faint)
                            }
                            .padding(.horizontal, 10).padding(.vertical, 6)
                            .background(Capsule().fill(recTone(rec).opacity(0.16)))
                            .foregroundStyle(recTone(rec))
                        }
                        .buttonStyle(.plain)
                    }
                    if let last {
                        Button { onHistory?() } label: {
                            VStack(alignment: .leading, spacing: 1) {
                                Text("Last · \(Fmt.ago(last.completedAt))").font(.caption2).foregroundStyle(Theme.faint)
                                Text(formatLast(last.sets) + (onHistory != nil ? " ›" : "")).font(.caption).foregroundStyle(Theme.muted)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                    Spacer()
                }
                if let rec, showWhy {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(rec.reason).font(.caption).foregroundStyle(Theme.text)
                        if let max = context?.oneRepMax, rec.weight > 0, rec.targetReps == nil {
                            Text("\(Int((rec.weight / max * 100).rounded()))% of 1RM").font(.caption2).foregroundStyle(Theme.faint)
                        }
                        if let plan { Text(plan.goal).font(.caption).foregroundStyle(Theme.muted) }
                    }
                    .padding(10).background(RoundedRectangle(cornerRadius: 10).fill(Theme.input))
                }
                if rec == nil, let plan, !editMode { Text(plan.goal).font(.caption).foregroundStyle(Theme.muted) }
            }
        }
    }

    private func formatLast(_ sets: [LoggedSet]) -> String {
        if timed { return sets.map { "\(JS.string($0.reps))s" }.joined(separator: ", ") }
        let weights = Set(sets.map(\.weight))
        if weights.count == 1, let w = sets.first?.weight { return "\(Units.fmtWeight(w)) × \(sets.map { JS.string($0.reps) }.joined(separator: ", "))" }
        return sets.map { "\(Units.shortWeight($0.weight))×\(JS.string($0.reps))" }.joined(separator: ", ")
    }

    private func label(for index: Int) -> String {
        var n = 0
        for (i, s) in entries.enumerated() {
            if s.isWorking { n += 1 }
            if i == index {
                if s.warmup { return "Warm-up" }
                if let t = s.technique, Variations.isExtension(t) { return "↳ \(Variations.techniqueInfo(t).short.capitalized)" }
                return "Set \(n)"
            }
        }
        return ""
    }

    private func rowTag(_ s: SetEntry) -> String? {
        Variations.variationLabel(SetVariation(technique: s.isExtension ? nil : s.technique, grip: s.grip, limb: s.limb))
    }

    private var loggedRows: some View {
        VStack(spacing: 0) {
            ForEach(Array(entries.enumerated()), id: \.offset) { i, s in
                Button { editing = i } label: {
                    HStack(spacing: 10) {
                        Text(label(for: i)).font(.caption.weight(.semibold)).foregroundStyle(s.isWorking ? Theme.muted : Theme.faint)
                            .frame(width: 72, alignment: .leading)
                        if !timed {
                            Text(Units.fmtWeight(s.weight)).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Theme.text)
                        }
                        Text("\(JS.string(s.reps)) \(countLabel)").font(.subheadline).monospacedDigit().foregroundStyle(Theme.text)
                        if let tag = rowTag(s) { Text(tag).font(.caption2).foregroundStyle(Theme.accentBright) }
                        Spacer()
                        Image(systemName: "pencil").font(.caption2).foregroundStyle(Theme.faint)
                    }
                    .padding(.vertical, 8)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .opacity(s.warmup ? 0.7 : 1)
                if i < entries.count - 1 { Divider().overlay(Theme.hairline) }
            }
        }
    }

    private var nextSetNumber: Int { workingSoFar + 1 }

    private var logTitle: String {
        switch rowKind {
        case .warmup: return "Log warm-up"
        case .extended(let t): return "Log \(Variations.techniqueInfo(t).label.lowercased())"
        case .work: return "Log set \(nextSetNumber)"
        }
    }

    private var canLog: Bool {
        let reps = Double(repsText.trimmingCharacters(in: .whitespaces))
        let whole = reps.map { $0 > 0 && $0 == $0.rounded() } ?? false
        return whole && (timed || Double(weightText.replacingOccurrences(of: ",", with: ".")) != nil)
    }

    private var inputRow: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                if !timed {
                    field(assisted ? "Help" : "Weight", text: $weightText, unit: weightUnit, keyboard: .decimalPad, focus: .weight)
                }
                field(timed ? "Seconds" : "Reps", text: $repsText, unit: timed ? "sec" : "reps", keyboard: .numberPad, focus: .reps)
                Button(action: log) {
                    Text(logTitle).font(.subheadline.weight(.bold)).foregroundStyle(.white)
                        .padding(.horizontal, 14).frame(height: 46)
                        .background(RoundedRectangle(cornerRadius: 12).fill(canLog ? Theme.accent : Theme.input))
                }
                .buttonStyle(.plain)
                .disabled(!canLog)
            }
            HStack(spacing: 8) {
                chip("Warm-up", active: rowKind == .warmup) {
                    rowKind = rowKind == .warmup ? .work : .warmup
                    if rowKind == .warmup { repsText = "" } else { prefill(force: true) }
                }
                variationMenus
                let ext = Variations.extensionOptionsFor(unit: unit)
                if lastWork != nil, !ext.isEmpty {
                    Menu {
                        ForEach(ext, id: \.self) { t in
                            Button(Variations.techniqueInfo(t).label) {
                                rowKind = .extended(t)
                                if t != .drop, let w = lastWork { weightText = boxText(w.weight) } else { weightText = "" }
                                repsText = ""
                            }
                        }
                    } label: { chipLabel("＋ Drop set", active: { if case .extended = rowKind { return true }; return false }()) }
                }
                if plan?.byRule != true, let (lo, hi) = exercise.repLow.flatMap({ lo in exercise.repHigh.map { (lo, $0) } }), rowKind == .work {
                    Spacer()
                    Text("target \(lo)–\(hi)").font(.caption2).foregroundStyle(Theme.faint)
                }
            }
            if let p = activePrescription, let least = p.targetReps {
                if p.amrap == true {
                    Text("As many good reps as you can, at least \(JS.string(least)).").font(.caption).foregroundStyle(Theme.accentBright)
                } else if let cap = p.repCap {
                    Text("Anywhere from \(JS.string(least)) to \(JS.string(cap)) reps.").font(.caption).foregroundStyle(Theme.accentBright)
                }
            }
            if !upcoming.isEmpty, rowKind == .work, let line = formatUpcoming(upcoming) {
                Text("Then: \(line)").font(.caption).foregroundStyle(Theme.faint)
            }
        }
    }

    /// How a set is done, one menu per dimension — Reps, Grip, Side — each
    /// showing its current value. Only the dimensions this exercise offers appear.
    @ViewBuilder private var variationMenus: some View {
        let o = options
        if !o.techniques.isEmpty {
            Menu {
                pickButton("Straight", on: sticky.technique == nil) { sticky.technique = nil }
                ForEach(o.techniques, id: \.self) { t in
                    pickButton(Variations.techniqueInfo(t).label, on: sticky.technique == t) { sticky.technique = t }
                }
            } label: {
                chipLabel(sticky.technique.map { Variations.techniqueInfo($0).label } ?? "Reps", active: sticky.technique != nil)
            }
        }
        if !o.grips.isEmpty {
            Menu {
                pickButton("Standard", on: sticky.grip == nil) { sticky.grip = nil }
                ForEach(o.grips, id: \.self) { g in
                    pickButton(Variations.gripInfo(g).label, on: sticky.grip == g) { sticky.grip = g }
                }
            } label: {
                chipLabel(sticky.grip.map { Variations.gripInfo($0).short.capitalizedFirst } ?? "Grip", active: sticky.grip != nil)
            }
        }
        if !o.limbs.isEmpty {
            Menu {
                pickButton(o.defaultLimb.map { Variations.limbInfo($0).label } ?? "Both", on: sticky.limb == nil) { sticky.limb = nil }
                ForEach(o.limbs, id: \.self) { l in
                    pickButton(Variations.limbInfo(l).label, on: sticky.limb == l) { sticky.limb = l }
                }
            } label: {
                chipLabel(sticky.limb.map { Variations.limbInfo($0).label } ?? "Side", active: sticky.limb != nil)
            }
        }
    }

    private func pickButton(_ title: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            if on { Label(title, systemImage: "checkmark") } else { Text(title) }
        }
    }

    private func chip(_ title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) { chipLabel(title, active: active) }.buttonStyle(.plain)
    }

    private func chipLabel(_ title: String, active: Bool) -> some View {
        Text(title).font(.caption.weight(.semibold))
            .padding(.horizontal, 10).padding(.vertical, 6)
            .background(Capsule().fill(active ? Theme.accent.opacity(0.25) : Theme.input))
            .foregroundStyle(active ? Theme.accentBright : Theme.muted)
    }

    private func field(_ title: String, text: Binding<String>, unit: String, keyboard: UIKeyboardType, focus f: Field) -> some View {
        HStack(spacing: 4) {
            TextField(title, text: text)
                .keyboardType(keyboard)
                .focused($focus, equals: f)
                .font(.title3.weight(.semibold)).monospacedDigit()
                .foregroundStyle(Theme.text)
                .multilineTextAlignment(.center)
                .submitLabel(.done)
            Text(unit).font(.caption2).foregroundStyle(Theme.faint)
        }
        .frame(maxWidth: .infinity).frame(height: 46)
        .padding(.horizontal, 8)
        .background(RoundedRectangle(cornerRadius: 12).fill(Theme.input))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(focus == f ? Theme.accent.opacity(0.6) : Theme.hairline))
    }

    private func formatUpcoming(_ sets: [PrescribedSet]) -> String? {
        func count(_ s: PrescribedSet) -> String {
            guard let n = s.targetReps else { return "—" }
            if timed { return "\(JS.string(n))s" }
            return s.repCap.map { "\(JS.string(n))–\(JS.string($0))" } ?? JS.string(n) + (s.amrap == true ? "+" : "")
        }
        let counts = sets.map(count).joined(separator: ", ")
        let hasTargets = sets.contains { $0.targetReps != nil }
        if timed { return hasTargets ? counts : nil }
        let loads = sets.map { prescribedText($0.weight) }
        if loads.allSatisfy({ $0 == nil }) { return hasTargets ? "\(counts) \(countLabel)" : nil }
        if Set(loads.map { $0 ?? "—" }).count == 1 { return "\(loads[0] ?? "—") \(weightUnit) × \(counts)" }
        return zip(loads, sets).map { "\($0 ?? "—")×\(count($1))" }.joined(separator: ", ")
    }

    @ViewBuilder private var footerActions: some View {
        HStack(spacing: 14) {
            if planComplete && !extraSet && rowKind == .work {
                Button("＋ Extra set") { extraSet = true; prefill(force: true); focus = .reps }
            }
            if let onRemove { Button("Remove", role: .destructive, action: onRemove).foregroundStyle(Theme.red) }
            Spacer()
        }
        .font(.caption.weight(.semibold)).foregroundStyle(Theme.accentBright)
    }

    private func log() {
        guard canLog, let reps = Double(repsText.trimmingCharacters(in: .whitespaces)) else { return }
        let display = Double(weightText.replacingOccurrences(of: ",", with: ".")) ?? 0
        let typed = timed ? 0 : Units.fromDisplay(display)
        let weight = assisted && typed != 0 ? -typed : typed
        var entry: SetEntry
        switch rowKind {
        case .warmup: entry = SetEntry(weight: weight, reps: reps, warmup: true, technique: nil, grip: sticky.grip)
        case .extended(let t): entry = SetEntry(weight: weight, reps: reps, warmup: false, technique: t, grip: sticky.grip, limb: sticky.limb)
        case .work:
            entry = SetEntry(weight: weight, reps: reps, warmup: false, technique: sticky.technique, grip: sticky.grip, limb: sticky.limb)
            // A load of the lifter's own becomes today's working weight for the rows that follow.
            if !timed, let p = activePrescription, p.weight.map(boxText) != weightText {
                workingWeight = weightText
                if let asked = p.weight, asked != 0 { loadScale = weight / asked }
            } else { loadScale = 1 }
        }
        Haptics.tap()
        onLog(entry)
        rowKind = .work
        extraSet = false
        focus = nil
    }
}

/// Edit or delete one logged row.
struct EditSetSheet: View {
    @State var entry: SetEntry
    let timed: Bool
    let label: String
    let exerciseId: String
    let exerciseName: String
    /// The number typed is help from an assisted machine, stored negative.
    let assisted: Bool
    let onSave: (SetEntry) -> Void
    let onDelete: () -> Void
    @State private var weightText = ""
    @State private var repsText = ""

    var body: some View {
        NavigationStack {
            Form {
                Section(label) {
                    if !timed {
                        HStack { Text(assisted ? "Help" : "Weight"); Spacer(); TextField("0", text: $weightText).keyboardType(.decimalPad).multilineTextAlignment(.trailing); Text(Units.unitLabelFor()).foregroundStyle(.secondary) }
                    }
                    HStack { Text(timed ? "Seconds" : "Reps"); Spacer(); TextField("0", text: $repsText).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    Toggle("Warm-up", isOn: $entry.warmup)
                }
                let o = Variations.options(for: exerciseId, name: exerciseName,
                                           current: SetVariation(technique: entry.technique, grip: entry.grip, limb: entry.limb))
                let techniques = o.techniques + o.extensions
                if !techniques.isEmpty {
                    Picker("Technique", selection: $entry.technique) {
                        Text("Standard").tag(SetTechnique?.none)
                        ForEach(techniques, id: \.self) { Text(Variations.techniqueInfo($0).label).tag(SetTechnique?.some($0)) }
                    }
                }
                if !o.grips.isEmpty {
                    Picker("Grip", selection: $entry.grip) {
                        Text("Standard").tag(Grip?.none)
                        ForEach(o.grips, id: \.self) { Text(Variations.gripInfo($0).label).tag(Grip?.some($0)) }
                    }
                }
                if !o.limbs.isEmpty {
                    Picker("Side", selection: $entry.limb) {
                        Text(o.defaultLimb.map { Variations.limbInfo($0).label } ?? "Both").tag(Limb?.none)
                        ForEach(o.limbs, id: \.self) { Text(Variations.limbInfo($0).label).tag(Limb?.some($0)) }
                    }
                }
                Section { Button("Delete this set", role: .destructive, action: onDelete) }
            }
            .scrollContentBackground(.hidden)
            .screenBackground()
            .navigationTitle("Edit set")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var e = entry
                        if !timed {
                            let typed = Units.fromDisplay(Double(weightText.replacingOccurrences(of: ",", with: ".")) ?? 0)
                            e.weight = assisted && typed != 0 ? -typed : typed
                        }
                        e.reps = Double(repsText) ?? e.reps
                        onSave(e)
                    }
                    .disabled(Double(repsText).map { $0 <= 0 || $0 != $0.rounded() } ?? true)
                }
            }
            .onAppear {
                weightText = JS.string(Units.toDisplay(abs(entry.weight)))
                repsText = JS.string(JS.round(entry.reps))
            }
        }
    }
}

private extension String {
    var capitalizedFirst: String { prefix(1).uppercased() + dropFirst() }
}
