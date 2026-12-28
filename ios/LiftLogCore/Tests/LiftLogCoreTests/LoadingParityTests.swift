import XCTest
@testable import LiftLogCore

private struct Visit: Decodable { var dayId: Int, now: Double }

/// `{ plan }` or `{ handover }`, as loading.ts returns it
private struct ResultJSON: Encodable {
    var plan: SetPlan?, handover: LoadingResult.Handover?
    init(_ r: LoadingResult) { switch r { case .plan(let p): plan = p; case .handover(let h): handover = h } }
}

private struct SlotResult: Encodable {
    var id: String, result: ResultJSON?, skipped: [Int?]
}

final class LoadingParityTests: XCTestCase {
    func testLoadingParity() throws {
        try Parity.run("loading", [
            "rules": { _ in Loading.rules },
            "relatedLifts": { _ in Loading.relatedLifts },
            "rowsLabel": { c in
                let rows: [[LoadRow]] = try c.arg(0)
                return rows.map { $0.isEmpty ? nil : Loading.rowsLabel($0) }
            },
            "openingLabel": { c in Loading.openingLabel(try c.arg(0)) },
            "weeksLabel": { c in ProgramMath.weeksLabel(try c.arg(0)) },
            "heavySets": { c in Loading.heavySets(try c.arg(0)) },
            "hasExactTarget": { c in
                let rows: [LoggedSet] = try c.arg(0)
                return Analytics.hasExactTarget(rows.map { SetLog(sessionId: 1, exerciseId: "x", setNumber: 1, weight: $0.weight, reps: $0.reps, repLow: $0.repLow, repHigh: $0.repHigh) })
            },
            "lighterDays": { c in Analytics.lighterDays(try c.arg(0)).sorted() },
            "weekShape": { c in
                let program: [WorkoutDay] = try c.arg(0), week: Int? = try c.arg(1)
                return obj(["days": program.map { Loading.dayForWeek($0, week) }, "sized": program.map { Loading.sizedDayForWeek($0, week) },
                            "inForce": Loading.rulesInForce(program, week)])
            },
            "blockPlans": { c in
                let sessions: [Session] = try c.arg(0), logs: [SetLog] = try c.arg(1), blocks: [TrainingBlock] = try c.arg(2)
                let program: [WorkoutDay] = try c.arg(3), maxes: [OneRepMax] = try c.arg(4), visits: [Visit] = try c.arg(5)
                return visits.map { v -> [SlotResult] in
                    let ctx = LoadingContext(snapshot: Analytics.buildSnapshot(sessions.filter { $0.completedAt! < v.now }, logs), blocks: blocks,
                                             program: program, dayId: v.dayId, now: v.now, maxOf: { id in maxes.first { $0.exerciseId == id } })
                    let day = Loading.dayForWeek(program.first { $0.id == v.dayId }!, Loading.loadingWeek(blocks.last, v.now))
                    return day.exercises.map { ex in
                        SlotResult(id: ex.id, result: Loading.loadingPlan(ex, ctx).map(ResultJSON.init),
                                   skipped: ctx.snapshot.sessions.filter(Loading.otherDose(ctx, ex.id)).map(\.id))
                    }
                }
            },
        ])
    }
}
