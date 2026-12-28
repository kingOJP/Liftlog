import { describe, it, expect, beforeEach } from 'vitest';
import {
  LOADING_RULES, dayForWeek, heavySets, loadingPlan, openingLabel, otherDose, rowsLabel, ruleFor, rulesInForce,
  sizedDayForWeek, targetRange,
} from './loading';
import type { LoadingContext } from './loading';
import type { Exercise, WorkoutDay } from './program';
import type { PhaseKind } from './plan';
import type { Session, SetLog } from '../db/database';
import type { SetPlan } from './recommendations';
import { buildSnapshot } from './analytics';
import { PLAN_TEMPLATES } from './planTemplates';

beforeEach(() => localStorage.clear());

const DAY = 86_400_000;
const START = '2026-03-02'; // a Monday
const at = (week: number, day = 0) => new Date(2026, 2, 2, 12).getTime() + (week * 7 + day) * DAY;
const PHASES: PhaseKind[] = Array(8).fill('accumulation');

const BENCH = 'flat-barbell-bench-press';
const SQUAT = 'barbell-back-squat';
const slot = (id: string, loading: string, extra: Partial<Exercise> = {}): Exercise =>
  ({ id, name: id, sets: 3, repLow: 5, repHigh: 8, rangeSource: 'plan', loading, ...extra });

/** A lifter on one program: logs what each plan asks, or whatever the test says they managed. */
class Lifter {
  sessions: Session[] = [];
  logs: SetLog[] = [];
  program: WorkoutDay[];
  phases: PhaseKind[];
  max: { weight: number; updatedAt: number } | null;
  constructor(program: Exercise[][], max: number | null = null, phases = PHASES) {
    this.program = program.map((exercises, i) => ({ id: i + 1, label: `Day ${i + 1}`, muscleGroup: '', color: '', exercises }) as unknown as WorkoutDay);
    this.max = max == null ? null : { weight: max, updatedAt: at(0) - 30 * DAY };
    this.phases = phases;
  }
  ctx(week: number, dayId = 1, dayOfWeek = dayId - 1): LoadingContext {
    return {
      snapshot: buildSnapshot(this.sessions, this.logs),
      blocks: [{ startDate: START, phases: this.phases, program: this.program }],
      program: this.program, dayId, now: at(week, dayOfWeek),
      maxOf: () => (this.max ? { ...this.max, source: 'tested' } : null),
    };
  }
  ask(week: number, dayId = 1, i = 0, dayOfWeek = dayId - 1) {
    return loadingPlan(this.program[dayId - 1].exercises[i], this.ctx(week, dayId, dayOfWeek));
  }
  plan(week: number, dayId = 1, i = 0, dayOfWeek = dayId - 1): SetPlan {
    const r = this.ask(week, dayId, i, dayOfWeek);
    if (!r || !('plan' in r)) throw new Error(`no plan: ${JSON.stringify(r)}`);
    return r.plan;
  }
  /** Train it: every set as asked, unless `reps` or `weight` says otherwise. */
  train(week: number, opts: { dayId?: number; i?: number; dayOfWeek?: number; reps?: (asked: number, set: number, plan: SetPlan) => number; weight?: number } = {}) {
    const { dayId = 1, i = 0, dayOfWeek = dayId - 1, reps = (r: number) => r } = opts;
    const plan = this.plan(week, dayId, i, dayOfWeek);
    const id = this.sessions.length + 1;
    const ts = at(week, dayOfWeek);
    this.sessions.push({ id, dayId, weekNumber: week + 1, startedAt: ts - 3_600_000, completedAt: ts });
    plan.sets.forEach((s, n) => this.logs.push({
      id: this.logs.length + 1, sessionId: id, exerciseId: this.program[dayId - 1].exercises[i].id,
      setNumber: n + 1, weight: opts.weight ?? s.weight ?? 0, reps: reps(s.targetReps!, n, plan), ...targetRange(plan, n),
    }));
    return plan;
  }
}
const weights = (p: SetPlan) => p.sets.map(s => s.weight);

describe('rule data', () => {
  it('gives every rule a template that uses it, and every template a rule that exists', () => {
    const used = new Set(PLAN_TEMPLATES.flatMap(t => Object.values(t.layouts)).flat().flatMap(d => d.slots).flatMap(s => s.loading ?? []));
    expect([...used].sort()).toEqual(Object.keys(LOADING_RULES).sort());
  });

  it('gives a fixed cycle exactly as many weeks as its rules', () => {
    for (const t of PLAN_TEMPLATES) for (const s of Object.values(t.layouts).flat().flatMap(d => d.slots)) {
      const rule = s.loading ? LOADING_RULES[s.loading] : null;
      if (rule?.kind === 'wave' && rule.weeks == null) expect(rule.rows.length, `${t.id} ${s.loading}`).toBe(t.phases!.length);
    }
  });
});

describe('weight every session (StrongLifts, GZCLP, Reddit PPL)', () => {
  it('starts light and adds 5 lbs after every clean session', () => {
    const l = new Lifter([[slot(SQUAT, 'fives')]], 300);
    expect(weights(l.train(0))).toEqual([130, 130, 130, 130, 130]);
    expect(weights(l.train(0, { dayOfWeek: 2 }))[0]).toBe(135);
    expect(weights(l.train(1))[0]).toBe(140);
    expect(l.plan(1, 1, 0, 2).rec).toMatchObject({ kind: 'increase', weight: 145 });
  });

  it('starts at the empty bar when nothing is known, and follows the weight actually used', () => {
    const l = new Lifter([[slot(SQUAT, 'fives')]]);
    expect(weights(l.plan(0))[0]).toBe(45);
    l.train(0, { weight: 95 });
    expect(weights(l.plan(0, 1, 0, 2))[0]).toBe(100);
  });

  it('repeats the weight after one missed session and hands over after two in a row', () => {
    const l = new Lifter([[slot(SQUAT, 'fives')]], 300);
    l.train(0);
    l.train(0, { dayOfWeek: 2, reps: (r, n) => (n === 4 ? r - 2 : r) });
    expect(l.plan(1).rec).toMatchObject({ kind: 'hold', weight: 135 });
    l.train(1, { reps: (r, n) => (n === 4 ? r - 1 : r) });
    expect(l.ask(1, 1, 0, 2)).toEqual({ handover: 'missed' });
  });

  it('keeps the weight and shortens the sets when a GZCLP lift misses', () => {
    const l = new Lifter([[slot(SQUAT, 'tier1-lower')]], 400);
    expect(rowsLabel(l.plan(0).sets.map(s => ({ reps: s.targetReps!, amrap: s.amrap })))).toBe('4 × 3 · 3+');
    l.train(0, { reps: (r, n) => (n === 4 ? 2 : r) });
    const next = l.plan(1);
    expect(next.sets.map(s => s.targetReps)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(weights(next)[0]).toBe(300);
    l.train(1);
    expect(weights(l.plan(2))[0]).toBe(310);
  });

  it('waits for 25 reps on the last set before a light lift goes up', () => {
    const l = new Lifter([[slot('lat-pull-down', 'tier3')]], 200);
    l.train(0, { reps: (r, n) => (n === 2 ? 20 : r) });
    expect(weights(l.plan(0, 1, 0, 3))[0]).toBe(100);
    l.train(0, { dayOfWeek: 3, reps: (r, n) => (n === 2 ? 25 : r) });
    expect(weights(l.plan(1))[0]).toBe(105);
  });

  it('gives the lift to the coach after week 4, and in a planned easy week', () => {
    const l = new Lifter([[slot(SQUAT, 'fives')]], 300);
    expect(l.ask(4)).toEqual({ handover: 'weeks' });
    const easy = new Lifter([[slot(SQUAT, 'fives')]], 300, ['accumulation', 'accumulation', 'accumulation', 'deload']);
    expect(easy.ask(3)).toBeNull();
  });
});

describe('5/3/1 and Fighter: a wave on a training max', () => {
  const big = () => new Lifter([[slot(BENCH, '531-upper')]], 250, ['accumulation', 'accumulation', 'intensification', 'accumulation', 'accumulation', 'intensification', 'deload']);

  it('works off 90% of the 1RM: 65/75/85, then five tens at half', () => {
    // training max 225
    expect(big().plan(0).sets.map(s => [s.weight, s.targetReps])).toEqual([
      [145, 5], [170, 5], [190, 5], [115, 10], [115, 10], [115, 10], [115, 10], [115, 10],
    ]);
    expect(big().plan(0).sets[2].amrap).toBe(true);
  });

  it('peaks at a single in week 3, then starts the next wave from a max 5 lbs higher', () => {
    const l = big();
    l.train(0); l.train(1);
    expect(weights(l.train(2)).slice(0, 3)).toEqual([170, 190, 215]);
    // 255 × 0.9 = 229.5
    expect(weights(l.plan(3)).slice(0, 3)).toEqual([150, 170, 195]);
  });

  it('does not raise the max after a wave with missed reps, and lowers it after two misses in a row', () => {
    const l = big();
    l.train(0); l.train(1);
    l.train(2, { reps: (r, n) => (n === 0 ? r - 1 : r) });
    expect(weights(l.plan(3)).slice(0, 3)).toEqual([145, 170, 190]);
    l.train(3, { reps: (r, n) => (n === 0 ? r - 1 : r) });
    // 250 less 10%, × 0.9 = 202.5
    expect(weights(l.plan(4)).slice(0, 3)).toEqual([140, 160, 180]);
  });

  it('runs its own light week instead of leaving it to the coach', () => {
    expect(weights(big().plan(6)).slice(0, 3)).toEqual([90, 115, 135]);
  });

  it('never hands over, whatever week it is', () => {
    const l = new Lifter([[slot(SQUAT, 'fighter-lower')]], 300, ['accumulation', 'accumulation', 'intensification', 'accumulation', 'accumulation', 'intensification']);
    expect(weights(l.plan(5))).toEqual([245, 245, 245]);
  });

  it('asks for a 1RM when there is none, then reads one from the first session', () => {
    const l = new Lifter([[slot(BENCH, '531-upper')]]);
    const first = l.plan(0);
    expect(first.rec).toBeNull();
    expect(first.goal).toMatch(/one-rep max/);
    l.train(0, { weight: 135 });
    expect(l.plan(1).sets[2].weight).toBeGreaterThan(100);
  });
});

describe('nSuns: the heaviest set sets the next week', () => {
  const lifter = () => new Lifter([[slot(BENCH, 'nsuns-volume')], [slot(BENCH, 'nsuns-bench')]], 300);
  const topSet = (reps: number) => (r: number, n: number) => (n === 2 ? reps : r);

  it.each([[1, 0], [2, 5], [4, 10], [6, 15]])('%i reps on the 95%% set moves the max %i lbs', (reps, lbs) => {
    const l = lifter();
    l.train(0);
    l.train(0, { dayId: 2, reps: topSet(reps) });
    expect(l.plan(1, 2).sets[2].weight).toBe(Math.round(((300 + lbs) * 0.9 * 0.95) / 5) * 5);
  });

  it('shares one max between the volume day and the heavy day', () => {
    const l = lifter();
    l.train(0);
    l.train(0, { dayId: 2, reps: topSet(6) });
    expect(l.plan(1, 1).sets[2].weight).toBe(Math.round((315 * 0.9 * 0.85) / 5) * 5);
  });
});

describe('Candito: six weeks of percentages', () => {
  const six: PhaseKind[] = ['accumulation', 'accumulation', 'intensification', 'intensification', 'peak', 'deload'];

  it('ends on one set of 1–4 at 97.5%, then a light week', () => {
    const l = new Lifter([[slot(SQUAT, 'candito-squat-a')]], 400, six);
    expect(l.plan(4).sets).toEqual([{ setNumber: 1, weight: 390, targetReps: 1, repCap: 4 }]);
    expect(l.plan(5).sets.map(s => [s.weight, s.targetReps])).toEqual([[320, 6], [320, 6]]);
  });

  it('comes down a little after missed reps', () => {
    const l = new Lifter([[slot(SQUAT, 'candito-squat-a')]], 400, six);
    l.train(0, { reps: r => r - 2 });
    expect(l.plan(1).sets[0].weight).toBe(310); // 390 × 0.8
  });
});

describe('PHAT speed work', () => {
  it('runs at 65% of the heavy day and follows it, never itself', () => {
    const l = new Lifter([[slot(BENCH, 'speed')], [{ id: BENCH, name: BENCH, sets: 3, repLow: 3, repHigh: 5 }]]);
    expect(l.plan(0).rec).toBeNull();
    l.sessions.push({ id: 1, dayId: 2, weekNumber: 1, startedAt: at(0, 1), completedAt: at(0, 1) });
    l.logs.push({ id: 1, sessionId: 1, exerciseId: BENCH, setNumber: 1, weight: 200, reps: 5 });
    expect(weights(l.train(0, { dayOfWeek: 3 }))).toEqual(Array(6).fill(130));
    expect(weights(l.plan(1))[0]).toBe(130);
  });

  it('keeps the speed sessions out of what the coach reads for the heavy day', () => {
    const l = new Lifter([[slot(BENCH, 'speed')], [{ id: BENCH, name: BENCH, sets: 3, repLow: 3, repHigh: 5 }]]);
    l.train(0, { weight: 100 });
    const skip = otherDose(l.ctx(0, 2), l.program[1].exercises[0]);
    expect(skip(l.sessions[0])).toBe(true);
    expect(otherDose(l.ctx(0, 1), l.program[0].exercises[0])(l.sessions[0])).toBe(false);
  });
});

describe('the week a day is trained in', () => {
  const day = {
    id: 1, label: 'Day 1', muscleGroup: '',
    exercises: [slot(SQUAT, 'fives'), slot(BENCH, 'fives', { weeks: [1, 3] }), slot('barbell-overhead-press', 'fives', { weeks: [2, 4] }), slot('conventional-deadlift', 'candito-deadlift-a')],
  } as unknown as WorkoutDay;
  const ids = (d: WorkoutDay) => d.exercises.map(e => e.id);

  it('shows only the lifts whose turn it is', () => {
    expect(ids(dayForWeek(day, 0))).toEqual([SQUAT, BENCH, 'conventional-deadlift']);
    // the wave has no deadlift in week 2
    expect(ids(dayForWeek(day, 1))).toEqual([SQUAT, 'barbell-overhead-press']);
    expect(dayForWeek(day, null)).toBe(day);
  });

  it('counts the sets the plan asks for, until the coach has the lift', () => {
    expect(sizedDayForWeek(day, 0).exercises[0].sets).toBe(5);
    expect(sizedDayForWeek(day, 4).exercises[0].sets).toBe(3);
  });

  it('keeps the coach off the set counts for the opening weeks and two more, or the whole of a fixed cycle', () => {
    const fives = [{ ...day, exercises: [slot(SQUAT, 'fives')] }];
    expect([0, 3, 4, 5, 6].map(w => rulesInForce(fives, w))).toEqual([true, true, true, true, false]);
    expect(rulesInForce([{ ...day, exercises: [slot(BENCH, '531-upper')] }], 7)).toBe(true);
    expect(rulesInForce([{ ...day, exercises: [slot(BENCH, 'fives', { loading: undefined })] }], 0)).toBe(false);
  });
});

describe('who runs the lift', () => {
  it('stands aside when the lifter set the dose or progresses it themselves, or the rule is unknown', () => {
    expect(ruleFor(slot(SQUAT, 'fives', { progression: 'manual' }))).toBeNull();
    expect(ruleFor(slot(SQUAT, 'fives', { rangeSource: 'user' }))).toBeNull();
    expect(ruleFor(slot(SQUAT, 'from-a-newer-version'))).toBeNull();
    expect(ruleFor(slot(SQUAT, 'toString'))).toBeNull();
  });

  it('labels how a slot opens', () => {
    expect(openingLabel(slot(SQUAT, 'fives'))).toBe('5 × 5');
    expect(openingLabel(slot(SQUAT, '531-upper'))).toBe('2 × 5 · 5+ · 5 × 10');
    expect(openingLabel(slot(SQUAT, 'nsuns-main'))).toBe('9 sets');
  });
});

describe('heavySets', () => {
  it('drops the back-off sets of a rule session, and leaves ordinary ones alone', () => {
    const big = [{ weight: 200, repLow: 1, repHigh: 1 }, { weight: 180, repLow: 3, repHigh: 3 }, { weight: 105, repLow: 10, repHigh: 10 }];
    expect(heavySets(big)).toHaveLength(2);
    const plain = [{ weight: 200, repLow: 5, repHigh: 8 }, { weight: 100, repLow: 5, repHigh: 8 }];
    expect(heavySets(plain)).toBe(plain);
  });
});
