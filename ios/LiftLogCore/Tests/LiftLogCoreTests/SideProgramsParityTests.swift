import XCTest
@testable import LiftLogCore

final class SideProgramsParityTests: XCTestCase {
    private struct NewSideProgram: Decodable {
        var name: String; var days: [WorkoutDay]?; var goal: Goal?; var light: Bool?; var templateId: String?; var equipment: EquipmentAccess?
    }

    private struct Patch: Decodable { var name: String?; var light: Bool?; var status: SideProgramStatus? }

    func testSideProgramsParity() throws {
        try Parity.run("sidePrograms", [
            "isSideDay": { c in SidePrograms.isSideDay(try c.arg(0)) },
            "getSidePrograms": { _ in SidePrograms.all() },
            "getRunningSidePrograms": { _ in SidePrograms.running() },
            "namedSideDays": { _ in SidePrograms.namedDays() },
            "lightDayIds": { _ in SidePrograms.lightDayIds().sorted() },
            "getFollowedPrograms": { c in PlanStore.getFollowedPrograms(try c.arg(0)) },
            "content": { _ in var s = PlanStore.getPlanState(); s.plans = []; return PlanStore.planStateHasContent(s) },
            "sideProgramOf": { c in (SidePrograms.of(try c.arg(0))?.id).json },
            "getGear": { c in PlanStore.getGear(try c.arg(0, SideProgram?.self)) },
            "startSideProgram": { c in
                let i: NewSideProgram = try c.arg(0)
                let started = SidePrograms.start(name: i.name, days: i.days ?? [], goal: i.goal ?? .general, light: i.light ?? false,
                                                 templateId: i.templateId, equipment: i.equipment, now: try c.arg(1))
                let state = PlanStore.getPlanState()
                let programs = state.sidePrograms!
                XCTAssertEqual(Set(programs.map(\.id)).count, programs.count)
                return obj(["started": started != nil, "state": try Self.withIndexIds(state)])
            },
            "programKind": { c in PlanMath.programKind(try c.arg(0)) },
            "sideProgramKind": { c in SidePrograms.kind(try c.arg(0)).json },
            "mainProgramKind": { _ in PlanStore.mainProgramKind() },
            "restartBlocker": { c in PlanStore.restartBlocker(try c.arg(0)).json },
            "renameActiveBlock": { c in
                PlanStore.renameActiveBlock(try c.arg(0), now: c.now)
                let state = PlanStore.getPlanState()
                return obj(["state": state, "shown": state.plans.flatMap(\.blocks).map(\.shownName)])
            },
            "update": { c in
                let p: Patch = try c.arg(1)
                SidePrograms.update(try c.arg(0), name: p.name, light: p.light, status: p.status, now: c.now)
                return PlanStore.getPlanState()
            },
            "newDay": { c in SidePrograms.newDay(try c.arg(0), now: try c.arg(1)) },
            "saveDay": { c in SidePrograms.saveDay(try c.arg(0), try c.arg(1), now: c.now); return PlanStore.getPlanState() },
            "moveDay": { c in SidePrograms.moveDay(try c.arg(0), try c.arg(1), by: try c.arg(2), now: c.now); return PlanStore.getPlanState() },
            "removeDay": { c in SidePrograms.removeDay(try c.arg(0), try c.arg(1), now: c.now); return PlanStore.getPlanState() },
            "mapDays": { c in
                let map = ExerciseMerges.flattenMerges(try c.arg(0))
                let changed = SidePrograms.mapDays(now: c.now) { ExerciseMerges.mergeProgramIds($0, map) { "name \($0)" } }
                return obj(["changed": changed, "state": PlanStore.getPlanState()])
            },
            "volume": { c in
                let snap = Analytics.buildSnapshot(try c.arg(0), try c.arg(1), lightDays: Set(try c.arg(2, [Int].self)))
                let m = Analytics.muscleSetTotals(snap), h = Analytics.headSetTotals(snap)
                func keyed(_ t: [MuscleGroup: Double]) -> [String: Double] { Dictionary(uniqueKeysWithValues: t.map { ($0.key.rawValue, $0.value) }) }
                return obj(["muscles": keyed(m.totals), "heads": h.byHead, "unspecified": keyed(h.unspecified)])
            },
            "progress": { c in
                Progress.assessSnapshot(Analytics.buildSnapshot(try c.arg(0), try c.arg(1)), .hypertrophy, phaseOf: PlanMath.phaseResolverFor(try c.arg(2)))
            },
            "retro": { c in
                Retrospective.computeBlockRetrospective(try c.arg(0), Analytics.buildSnapshot(try c.arg(1), try c.arg(2), lightDays: Set(try c.arg(3, [Int].self))), now: c.now)
            },
            "programSnapshot": { c in
                SessionHistory.programSnapshot(Analytics.buildSnapshot(try c.arg(0), try c.arg(1)), try c.arg(2), try c.arg(3)).sessions.map(\.id)
            },
            "coaching": { c in
                let now: Double = try c.arg(4)
                let past = try c.arg(1, [Session].self).filter { $0.completedAt! <= now }
                let r = Insights.computeCoaching(try c.arg(0), Analytics.buildSnapshot(past, try c.arg(2)), now: now, goal: .hypertrophy, side: try c.arg(3))
                return obj(["nextDay": r.nextDay.json, "highlights": r.highlights, "opportunities": r.opportunities])
            },
        ])
    }

    /// A program's id is a fresh guid on each platform, so the fixture numbers them instead.
    private static func withIndexIds(_ state: PlanState) throws -> JSONValue {
        guard case .object(var o) = try Parity.toJSON(state), case .array(let programs)? = o["sidePrograms"] else { return .null }
        o["sidePrograms"] = .array(programs.enumerated().map { i, p in
            guard case .object(var q) = p else { return p }
            q["id"] = .number(Double(i))
            return .object(q)
        })
        return .object(o)
    }
}
