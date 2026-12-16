import XCTest
@testable import LiftLogCore

final class RestTimerTests: XCTestCase {
    let t0 = 1_780_000_000_000.0

    func testCountsDownAgainstTheClockSoSuspensionCannotStallIt() {
        let t = RestTimer.start(seconds: 120, now: t0)
        XCTAssertEqual(t.remaining(now: t0), 120)
        XCTAssertEqual(t.remaining(now: t0 + 30_400), 90)
        XCTAssertEqual(t.fraction(now: t0 + 60_000), 0.5, accuracy: 1e-9)
        // The app was suspended for five minutes: the answer is still right, with nothing having ticked.
        XCTAssertEqual(t.remaining(now: t0 + 300_000), 0)
        XCTAssertTrue(t.isOver(now: t0 + 300_000))
        XCTAssertEqual(t.elapsed(now: t0 + 300_000), 300)
        XCTAssertEqual(t.fraction(now: t0 + 300_000), 0)
    }

    func testAdjustNeverMovesTheDeadlineIntoThePast() {
        var t = RestTimer.start(seconds: 20, now: t0)
        t.adjust(by: -15, now: t0)
        XCTAssertEqual(t.remaining(now: t0), 5)
        t.adjust(by: -15, now: t0)
        XCTAssertEqual(t.remaining(now: t0), 0)
        // +15 on a rest that ended a minute ago gives 15 s from now, not 15 s after the old deadline.
        t.adjust(by: 15, now: t0 + 60_000)
        XCTAssertEqual(t.remaining(now: t0 + 60_000), 15)
        t.restart(seconds: 90, now: t0 + 61_000)
        XCTAssertEqual(t.remaining(now: t0 + 61_000), 90); XCTAssertEqual(t.duration, 90)
    }

    func testARunningRestSurvivesARelaunchAndAStaleOneIsDropped() throws {
        let store = try LiftLogStore()
        RestTimerStore.save(.start(seconds: 180, now: t0), store: store)
        XCTAssertEqual(RestTimerStore.current(now: t0 + 100_000, store: store)?.remaining(now: t0 + 100_000), 80)
        XCTAssertNotNil(RestTimerStore.current(now: t0 + 200_000, store: store), "just finished: still shown as 'Rest over'")
        XCTAssertNil(RestTimerStore.current(now: t0 + 180_000 + RestTimerStore.staleAfterMs + 1, store: store))
        XCTAssertNil(store.getItem(RestTimerStore.key))
    }
}
