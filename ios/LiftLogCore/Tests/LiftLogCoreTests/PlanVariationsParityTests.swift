import XCTest
@testable import LiftLogCore

final class PlanVariationsParityTests: XCTestCase {
    func testPlanVariationsParity() throws {
        try Parity.run("planVariations", [
            "changeWeek": { c in PlanVariations.changeWeek(try c.arg(0)) },
            "offered": { c in
                let id: String = try c.arg(0), name: String = try c.arg(1), ways: [SetVariation] = try c.arg(2)
                return ways.map { PlanVariations.offered(id, name, $0) }
            },
            "write": { c in
                var days: [WorkoutDay] = try c.arg(0)
                let second = PlanVariations.write(&days, try c.arg(1), try c.arg(2))
                return obj(["days": days, "second": second, "note": PlanVariations.changeNote(days),
                            "weeks": [2, 3, 6].map { w in days.map { Loading.dayForWeek($0, w) } }])
            },
        ])
    }
}
