// Loading rules — how a published plan says to load its main lifts.
//
// Most plans are days, lifts, sets and reps, and the coach's double progression
// runs them. Some plans ARE their loading: GZCLP adds weight every session and
// changes the sets when you miss, 5/3/1 climbs a three-week wave of percentages.
// A program slot from one of those carries a rule id (`Exercise.loading`), and
// this module turns that rule plus the log into the day's sets.
//
// How it divides the work with the coach (recommendations.ts):
//   · The rules run the opening weeks close to how the author wrote them, then
//     hand the lift to the coach (`weeks`). Two sessions in a row with missed
//     reps hand it over early.
//   · Plans whose weekly wave IS the program (no `weeks`) keep their rules for
//     the whole block, and answer two misses with a lighter max instead.
//   · Anything the lifter changes by hand is theirs: an edited dose or "my own
//     progression" switches the rule off.
//
// No state is stored. Each workout replays the block's sessions, so an edited
// or synced session changes the next prescription the way it should. The one
// thing the log has to carry is what was asked for, and it already does: a set
// done under a rule records its own target as the rep range in force.
//
// Pure: no store reads. The caller passes the log, the blocks and the 1RMs.

import type { Exercise, WorkoutDay } from './program';
import type { TrainingSnapshot } from './analytics';
import { epley1RM, sessionTimestamp } from './analytics';
import type { Session, SetLog } from '../db/database';
import type { TrainingBlock } from './plan';
import { blockAnchor, blockWeekIndex, isEasyPhase } from './plan';
import type { OneRepMax } from './strength';
import type { PrescribedSet, SetPlan, WeightRec } from './recommendations';
import { E1RM_VALID_REPS } from './recommendations';
import { currentMax } from './strength';
import { countsForStrength, isExtension, styleOf } from './variations';
import { fmtWeight } from './units';
import { getExerciseMeta } from './exercises';

// ── The rules, as data ────────────────────────────────────────────────────────

/** One set. Its load is `pct` of the reference (the day's weight, or the max) plus `add` lbs. */
export interface LoadRow {
  reps: number;
  /** the top of the set's own range ("4–6"); absent = exactly `reps` */
  cap?: number;
  /** as many good reps as possible, `reps` at least ("5+") */
  amrap?: boolean;
  pct?: number;
  add?: number;
}

export interface LoadingRule {
  /**
   * linear — one weight for the day; clean sessions add `step`, `rows` are the
   *          set schemes to fall through on a miss.
   * wave   — percentages of a max, `rows` are the block's weeks (empty = the
   *          lift isn't trained that week).
   * speed  — `pct` of the weight used on the lift's heavy day.
   */
  kind: 'linear' | 'wave' | 'speed';
  rows: LoadRow[][];
  /** weeks before the coach takes the lift over; absent = the rule keeps the block */
  weeks?: number;
  /** lbs added per clean session (linear) or per finished cycle (wave) */
  step?: number;
  // ── linear ──
  /** first session's share of the 1RM */
  start?: number;
  /** first session's weight when nothing is known about the lift, and the least it starts at */
  bar?: number;
  /** the last set has to reach this many reps before weight goes up */
  raiseAt?: number;
  // ── wave ──
  /** the training max as a share of the 1RM */
  tm?: number;
  /** a clean cycle adds `step` to the max after these weeks (1-based) */
  raiseAfter?: number[];
  /** reps on the heaviest set → lbs added to the max: [at least, lbs], best last */
  topRaise?: Array<[number, number]>;
  /** every clean session adds `step` to the max, unless a `topRaise` day already drives it */
  raiseEach?: boolean;
  /** share the max loses for each missed session (default: 10% after two in a row) */
  missDrop?: number;
  /** rules that share one max for the same lift */
  group?: string;
}

const OPENING_WEEKS = 4;

const sets = (n: number, reps: number, extra: Partial<LoadRow> = {}): LoadRow[] =>
  Array.from({ length: n }, () => ({ reps, ...extra }));
const at = (pct: number, reps: number, extra: Partial<LoadRow> = {}): LoadRow => ({ reps, pct, ...extra });
const plus = (rows: LoadRow[]): LoadRow[] =>
  rows.map((r, i) => (i === rows.length - 1 ? { ...r, amrap: true } : r));

// 5/3/1 with Boring But Big: the wave, then five sets of ten at half the training max.
const BIG = sets(5, 10, { pct: 0.5 });
const FIVES = [...plus([at(0.65, 5), at(0.75, 5), at(0.85, 5)]), ...BIG];
const THREES = [...plus([at(0.7, 3), at(0.8, 3), at(0.9, 3)]), ...BIG];
const ONES = [...plus([at(0.75, 5), at(0.85, 3), at(0.95, 1)]), ...BIG];
const EASY_WAVE = [at(0.4, 5), at(0.5, 5), at(0.6, 5), ...sets(5, 10, { pct: 0.4 })];
const wave531 = (step: number): LoadingRule => ({
  kind: 'wave', tm: 0.9, step, raiseAfter: [3, 6],
  rows: [FIVES, THREES, ONES, FIVES, THREES, ONES, EASY_WAVE],
});

const FIGHTER = [sets(3, 5, { pct: 0.75 }), sets(3, 5, { pct: 0.8 }), sets(3, 3, { pct: 0.9 })];
const fighter = (step: number): LoadingRule => ({
  kind: 'wave', tm: 0.9, step, raiseAfter: [6], rows: [...FIGHTER, ...FIGHTER],
});

const NSUNS_RAISE: Array<[number, number]> = [[2, 5], [4, 10], [6, 15]];
const nsunsMain = (backOff: LoadRow[]): LoadingRule => ({
  kind: 'wave', tm: 0.9, weeks: OPENING_WEEKS, topRaise: NSUNS_RAISE, group: 'nsuns',
  rows: [[at(0.75, 5), at(0.85, 3), at(0.95, 1, { amrap: true }), ...plus(backOff)]],
});
const nsunsSecond = (step: number, first: number): LoadingRule => ({
  kind: 'wave', tm: 0.9, weeks: OPENING_WEEKS, step, raiseEach: true, group: 'nsuns',
  rows: [[at(0.5, first), at(0.6, 5), at(0.7, 3), at(0.7, 5), at(0.7, 7), at(0.7, 4), at(0.7, 6), at(0.7, 8)]],
});

const gzclp = (tier: 1 | 2, step: number): LoadingRule => ({
  kind: 'linear', weeks: OPENING_WEEKS, step,
  ...(tier === 1
    ? { start: 0.75, rows: [plus(sets(5, 3)), plus(sets(6, 2)), plus(sets(10, 1))] }
    : { start: 0.55, rows: [sets(3, 10), sets(3, 8), sets(3, 6)] }),
});

const pplMain = (n: number, step: number): LoadingRule => ({
  kind: 'linear', weeks: OPENING_WEEKS, step, start: 0.75, rows: [plus(sets(n, 5))],
});

// Candito's percentages are of the 1RM itself, nudged by one plate jump either way.
const JUMP = 5;
const candito = (...rows: LoadRow[][]): LoadingRule => ({
  kind: 'wave', tm: 1, missDrop: 0.025, group: 'candito',
  // Week 6 is an easy one: the opening sheet at half the sets
  rows: [...rows, rows[0].slice(0, Math.ceil(rows[0].length / 2))],
});
const MAX_OUT = [at(0.975, 1, { cap: 4 })];
const BENCH_1 = [at(0.5, 10), at(0.675, 10), at(0.75, 8), at(0.775, 6)];
const BENCH_2 = [at(0.725, 10), at(0.775, 8), at(0.8, 6, { cap: 8, add: JUMP })];

export const LOADING_RULES: Record<string, LoadingRule> = {
  // StrongLifts 5×5
  'fives': { kind: 'linear', weeks: OPENING_WEEKS, step: 5, start: 0.43, bar: 45, rows: [sets(5, 5)] },
  'fives-deadlift': { kind: 'linear', weeks: OPENING_WEEKS, step: 10, start: 0.43, bar: 95, rows: [sets(1, 5)] },
  // GZCLP
  'tier1-upper': gzclp(1, 5),
  'tier1-lower': gzclp(1, 10),
  'tier2-upper': gzclp(2, 5),
  'tier2-lower': gzclp(2, 10),
  'tier3': { kind: 'linear', weeks: OPENING_WEEKS, step: 5, start: 0.5, raiseAt: 25, rows: [plus(sets(3, 15))] },
  // Tactical Barbell Fighter
  'fighter-upper': fighter(5),
  'fighter-lower': fighter(10),
  // 5/3/1 Boring But Big
  '531-upper': wave531(5),
  '531-lower': wave531(10),
  // PHAT speed work
  'speed': { kind: 'speed', rows: [sets(6, 3, { pct: 0.65 })] },
  // Reddit PPL
  'ppl-upper': pplMain(5, 5),
  'ppl-squat': pplMain(3, 5),
  'ppl-deadlift': pplMain(1, 10),
  // nSuns 5/3/1 LP
  'nsuns-main': nsunsMain([at(0.9, 3), at(0.85, 3), at(0.8, 3), at(0.75, 5), at(0.7, 5), at(0.65, 5)]),
  'nsuns-bench': nsunsMain([at(0.9, 3), at(0.85, 5), at(0.8, 3), at(0.75, 5), at(0.7, 3), at(0.65, 5)]),
  'nsuns-deadlift': nsunsMain([at(0.9, 3), at(0.85, 3), at(0.8, 3), at(0.75, 3), at(0.7, 3), at(0.65, 3)]),
  'nsuns-volume': {
    kind: 'wave', tm: 0.9, weeks: OPENING_WEEKS, group: 'nsuns',
    rows: [plus([at(0.65, 8), at(0.75, 6), at(0.85, 4), at(0.85, 4), at(0.85, 4), at(0.8, 5), at(0.75, 6), at(0.7, 7), at(0.65, 8)])],
  },
  'nsuns-second-upper': nsunsSecond(5, 6),
  'nsuns-second-lower': nsunsSecond(10, 5),
  // Candito 6 Week Strength
  'candito-squat-a': candito(
    sets(4, 6, { pct: 0.8 }),
    [at(0.8, 8, { cap: 10 }), ...sets(5, 3, { pct: 0.8, add: JUMP })],
    sets(3, 4, { cap: 6, pct: 0.85, add: JUMP }),
    [at(0.9, 3, { add: -JUMP }), at(0.9, 3), at(0.9, 3, { add: JUMP })],
    MAX_OUT,
  ),
  'candito-squat-b': candito(
    sets(4, 8, { pct: 0.7 }),
    [at(0.8, 7, { cap: 10, add: JUMP }), ...sets(8, 3, { pct: 0.8, add: -JUMP })],
    [at(0.85, 4, { cap: 6, add: 2 * JUMP })],
    [at(0.9, 3, { add: JUMP }), at(0.95, 1, { cap: 2 })],
    [],
  ),
  'candito-deadlift-a': candito(
    sets(2, 6, { pct: 0.8 }), [], sets(2, 3, { cap: 6, pct: 0.875 }), [],
    [at(0.675, 4), at(0.7, 4), at(0.725, 2)],
  ),
  'candito-deadlift-b': candito(
    sets(2, 8, { pct: 0.7 }), [], [], [at(0.9, 3, { add: JUMP }), at(0.95, 1, { cap: 2 })], MAX_OUT,
  ),
  'candito-bench-a': candito(
    BENCH_1, BENCH_2, sets(3, 4, { cap: 6, pct: 0.85 }),
    [at(0.875, 3, { add: -JUMP }), at(0.9, 3, { add: -JUMP }), at(0.9, 3)], MAX_OUT,
  ),
  'candito-bench-b': candito(
    BENCH_1, BENCH_2, sets(3, 4, { cap: 6, pct: 0.85, add: JUMP }),
    [at(0.875, 3), at(0.9, 2, { cap: 4 }), at(0.95, 1, { cap: 2 })], [],
  ),
  'candito-bench-c': {
    kind: 'wave', tm: 1, missDrop: 0.025, group: 'candito',
    rows: [[at(0.8, 6, { amrap: true })], [at(0.8, 6, { amrap: true, add: -JUMP })], [], [], [], []],
  },
};

/**
 * A lift whose own max is unknown, estimated from a close relative's. Our own
 * conservative ratios, used only until the lift has a log or a max of its own.
 */
export const RELATED_LIFTS: Record<string, { from: string; ratio: number }> = {
  'sumo-deadlift': { from: 'conventional-deadlift', ratio: 0.9 },
  'front-squat': { from: 'barbell-back-squat', ratio: 0.75 },
  'smith-machine-bench-press': { from: 'flat-barbell-bench-press', ratio: 0.85 },
  'incline-barbell-press': { from: 'flat-barbell-bench-press', ratio: 0.75 },
};

// ── Reading a slot ────────────────────────────────────────────────────────────

type RuleSlot = Pick<Exercise, 'loading' | 'progression' | 'rangeSource'>;

/** The rule running this slot, or null when the coach or the lifter does. */
export function ruleFor(slot: RuleSlot): LoadingRule | null {
  if (!slot.loading || slot.progression === 'manual' || slot.rangeSource === 'user') return null;
  return Object.hasOwn(LOADING_RULES, slot.loading) ? LOADING_RULES[slot.loading] : null;
}

/** The set scheme for a 0-based block week, before any miss changes it. */
function rowsAt(rule: LoadingRule, week: number): LoadRow[] {
  return rule.kind === 'wave' ? rule.rows[week % rule.rows.length] : rule.rows[0];
}

/** Has the coach got the lift by this week? */
const handedOver = (rule: LoadingRule, week: number) => rule.weeks != null && week >= rule.weeks;

/** Is a slot's planned change (`later`) in force in this 0-based block week? */
const changed = (ex: Exercise, week: number) => ex.later != null && week + 1 >= ex.later.week;

/** The slot done the way its planned change says. */
function withLater(ex: Exercise): Exercise {
  const out = { ...ex };
  delete out.technique;
  delete out.grip;
  delete out.limb;
  return Object.assign(out, styleOf(ex.later!));
}

/**
 * The day as it is trained in one week of the block (0-based): slots that
 * alternate, or whose wave skips the week, step out, and a slot whose planned
 * change has come takes its new variation. A null week (no scheduled block)
 * shows everything as the block opened.
 */
export function dayForWeek(day: WorkoutDay, week: number | null): WorkoutDay {
  if (week == null || week < 0) return day;
  const exercises = day.exercises.filter(ex => {
    if (ex.weeks && !ex.weeks.includes(week + 1)) return false;
    const rule = ruleFor(ex);
    return !rule || rowsAt(rule, week).length > 0;
  });
  if (exercises.length === day.exercises.length && !exercises.some(ex => changed(ex, week))) return day;
  return { ...day, exercises: exercises.map(ex => (changed(ex, week) ? withLater(ex) : ex)) };
}

/** The same, with each slot's set count as its rule has it, for counting sets and minutes. */
export function sizedDayForWeek(day: WorkoutDay, week: number | null): WorkoutDay {
  if (week == null || week < 0) return day;
  const shown = dayForWeek(day, week);
  return {
    ...shown,
    exercises: shown.exercises.map(ex => {
      const rule = ruleFor(ex);
      return rule && !handedOver(rule, week) ? { ...ex, sets: rowsAt(rule, week).length } : ex;
    }),
  };
}

/**
 * How long after the handover the coach still leaves set counts alone. It judges
 * volume over the last 28 days, which right after a 5 × 5 opening are mostly the
 * plan's sets: trimming a lift that just went from 5 sets to 3 cuts it twice.
 */
const SETTLING_WEEKS = 2;

/**
 * Should the coach leave this program's set counts alone this week? True while
 * a plan's own rules are still in charge of it: the opening weeks and the two
 * that settle after them, or the whole block when the plan's wave is the program.
 */
export function rulesInForce(program: WorkoutDay[], week: number | null): boolean {
  if (week == null || week < 0) return false;
  return program.some(d => d.exercises.some(ex => {
    const rule = ruleFor(ex);
    return !!rule && (week < OPENING_WEEKS + SETTLING_WEEKS || (rule.kind === 'wave' && rule.weeks == null));
  }));
}

/** "5 · 3 · 1+ · 5 × 10" — a set scheme in one line; long ones are just counted. */
export function rowsLabel(rows: Array<{ reps: number; cap?: number; amrap?: boolean }>): string {
  const runs: Array<{ text: string; n: number }> = [];
  for (const r of rows) {
    const text = r.cap ? `${r.reps}–${r.cap}` : `${r.reps}${r.amrap ? '+' : ''}`;
    const last = runs[runs.length - 1];
    if (last?.text === text) last.n += 1;
    else runs.push({ text, n: 1 });
  }
  if (runs.length === 1) return `${runs[0].n} × ${runs[0].text}`;
  if (runs.length > 4) return `${rows.length} sets`;
  return runs.map(r => (r.n > 1 ? `${r.n} × ${r.text}` : r.text)).join(' · ');
}

/** The scheme a slot opens the block with, for showing a plan before it starts. */
export function openingLabel(slot: RuleSlot): string | null {
  const rule = ruleFor(slot);
  const rows = rule?.rows.find(r => r.length > 0);
  return rows ? rowsLabel(rows) : null;
}

// ── Reading the log ───────────────────────────────────────────────────────────

export interface LoadingContext {
  snapshot: TrainingSnapshot;
  /** every started block, oldest first; the last one is running now */
  blocks: Array<Pick<TrainingBlock, 'startDate' | 'phases' | 'program' | 'openEnded'>>;
  /** the live program: the running block's, with any edits */
  program: WorkoutDay[];
  dayId: number;
  now: number;
  maxOf: (exerciseId: string) => Pick<OneRepMax, 'weight' | 'updatedAt' | 'source'> | null;
}

/** The latest scheduled block's 0-based week, or null when none is running its weeks. */
export function loadingWeek(block: LoadingContext['blocks'][number] | null | undefined, now: number): number | null {
  if (!block || block.openEnded) return null;
  const week = blockWeekIndex(block as TrainingBlock, now);
  return week >= 0 && week < block.phases.length ? week : null;
}

interface Done { ts: number; week: number; dayId: number; rows: SetLog[] }

const workRows = (logs: SetLog[], exerciseId: string) =>
  logs.filter(s => s.exerciseId === exerciseId && !isExtension(s.technique)).sort((a, b) => a.setNumber - b.setNumber);

const startOf = (b: LoadingContext['blocks'][number]) => blockAnchor(b).getTime();

/** This lift's sessions inside one block, oldest first. */
function sessionsIn(ctx: LoadingContext, index: number, exerciseId: string): Done[] {
  const block = ctx.blocks[index];
  const from = startOf(block);
  const to = index + 1 < ctx.blocks.length ? startOf(ctx.blocks[index + 1]) : Infinity;
  const out: Done[] = [];
  for (const s of ctx.snapshot.sessions) {
    const ts = sessionTimestamp(s);
    if (ts < from || ts >= to) continue;
    const rows = workRows(ctx.snapshot.setsBySession.get(s.id!) ?? [], exerciseId);
    if (rows.length > 0) out.push({ ts, week: blockWeekIndex(block as TrainingBlock, ts), dayId: s.dayId, rows });
  }
  return out.sort((a, b) => a.ts - b.ts);
}

const programOf = (ctx: LoadingContext, index: number) =>
  (index === ctx.blocks.length - 1 ? ctx.program : ctx.blocks[index].program);

/** The rule id a lift carries on one day of a program. */
const tagOn = (program: WorkoutDay[], dayId: number, exerciseId: string): string | undefined => {
  const slot = program.find(d => d.id === dayId)?.exercises.find(e => e.id === exerciseId);
  return slot && ruleFor(slot) ? slot.loading : undefined;
};

/**
 * Sessions the coach must not read when it prescribes this slot: the same lift
 * trained under a DIFFERENT dose on another day of the running block. A lift
 * with a heavy day and a speed day is two prescriptions, and averaging them
 * would talk the heavy one down.
 */
export function otherDose(ctx: LoadingContext, ex: Pick<Exercise, 'id'>): (s: Session) => boolean {
  const block = ctx.blocks[ctx.blocks.length - 1];
  const tags = ctx.program
    .filter(d => d.exercises.some(e => e.id === ex.id))
    .map(d => tagOn(ctx.program, d.id, ex.id));
  if (!block || !tags.some(t => t != null)) return () => false;
  const from = startOf(block);
  const mine = tagOn(ctx.program, ctx.dayId, ex.id);
  return s => sessionTimestamp(s) >= from
    && ctx.program.some(d => d.id === s.dayId && d.exercises.some(e => e.id === ex.id))
    && tagOn(ctx.program, s.dayId, ex.id) !== mine;
}

/** The weight most of the sets used (a tie goes to the heavier). */
function commonWeight(rows: Array<{ weight: number }>): number {
  const counts = new Map<number, number>();
  for (const r of rows) counts.set(r.weight, (counts.get(r.weight) ?? 0) + 1);
  let best = rows[0].weight, n = 0;
  for (const [w, c] of counts) if (c > n || (c === n && w > best)) { best = w; n = c; }
  return best;
}

/** Fell short of the reps asked for — the targets are on the logs themselves. */
const missedReps = (rows: SetLog[]) => rows.some(s => s.repLow != null && s.reps < s.repLow);

// ── The max a wave runs on ────────────────────────────────────────────────────

/** How far back a logged set still says something about today's strength. */
const EVIDENCE_WEEKS = 16;
/** a later block picks up the max of one that ended at most this long ago */
const CHAIN_WEEKS = 8;
const WEEK_MS = 7 * 86_400_000;
/** a top set this far under the plan's weight counts as a missed session */
const UNDERLOADED = 0.9;

function bestE1rm(ctx: LoadingContext, exerciseId: string, from: number, to: number): { e1rm: number; weight: number; reps: number; ts: number } | null {
  let best: { e1rm: number; weight: number; reps: number; ts: number } | null = null;
  for (const session of ctx.snapshot.sessions) {
    const ts = sessionTimestamp(session);
    if (ts < from || ts >= to) continue;
    for (const s of ctx.snapshot.setsBySession.get(session.id!) ?? []) {
      if (s.exerciseId !== exerciseId || s.weight <= 0 || s.reps <= 0 || s.reps > E1RM_VALID_REPS || !countsForStrength(s.technique)) continue;
      const e1rm = epley1RM(s.weight, s.reps);
      if (!best || e1rm > best.e1rm) best = { e1rm, weight: s.weight, reps: s.reps, ts };
    }
  }
  return best;
}

/** What was known about the lift's 1RM before a moment: the entered max, or a better logged set. */
function maxBefore(ctx: LoadingContext, exerciseId: string, ts: number): number | null {
  const stored = ctx.maxOf(exerciseId);
  const since = Math.min(ts, ctx.now) - EVIDENCE_WEEKS * WEEK_MS;
  const own = currentMax(stored && stored.updatedAt < ts ? stored as OneRepMax : null, bestE1rm(ctx, exerciseId, since, ts));
  if (own) return own.value;
  const related = Object.hasOwn(RELATED_LIFTS, exerciseId) ? RELATED_LIFTS[exerciseId] : null;
  const other = related ? maxBefore(ctx, related.from, ts) : null;
  return other == null ? null : other * related!.ratio;
}

interface WaveState { max: number | null; missedTwice: boolean }

/** Replay a block's sessions of one lift up to (not including) a week. */
function waveState(ctx: LoadingContext, index: number, exerciseId: string, group: string, week: number): WaveState {
  const program = programOf(ctx, index);
  const start = startOf(ctx.blocks[index]);
  const inBlock = sessionsIn(ctx, index, exerciseId);
  const groupOf = (tag: string | undefined) => (tag ? LOADING_RULES[tag].group ?? tag : null);

  // The max the block opened on, and the moment it was settled: sessions up to
  // then set it, so they don't also raise it.
  let max: number | null = null;
  let settled = start - 1;
  const stored = ctx.maxOf(exerciseId);
  const previous = index > 0 ? ctx.blocks[index - 1] : null;
  if (stored && stored.updatedAt >= start) {
    max = stored.weight;
    settled = stored.updatedAt;
  } else {
    const ran = previous && !previous.openEnded
      && start - (startOf(previous) + previous.phases.length * WEEK_MS) < CHAIN_WEEKS * WEEK_MS
      && previous.program.some(d => groupOf(tagOn(previous.program, d.id, exerciseId)) === group);
    // The same wave again carries its own max on, however slowly it climbs —
    // unless a new one has been entered since that block began.
    if (ran && !(stored && stored.updatedAt >= startOf(previous) + previous.phases.length * WEEK_MS)) {
      max = waveState(ctx, index - 1, exerciseId, group, previous.phases.length).max;
    }
    max ??= maxBefore(ctx, exerciseId, start);
    if (max == null) {
      // Nothing known: the first session's own sets say what the lifter can do
      const first = inBlock.find(s => bestE1rm(ctx, exerciseId, s.ts, s.ts + 1));
      if (first) { max = Math.round(bestE1rm(ctx, exerciseId, first.ts, first.ts + 1)!.e1rm); settled = first.ts; }
    }
  }
  if (max == null) return { max, missedTwice: false };

  const drivenByTopSet = program.some(d => {
    const tag = tagOn(program, d.id, exerciseId);
    return groupOf(tag) === group && !!LOADING_RULES[tag!].topRaise;
  });
  let misses = 0;
  let trained = false, clean = true, missedTwice = false;
  const cycleTag = program.map(d => tagOn(program, d.id, exerciseId)).find(tag => groupOf(tag) === group);
  const cycle = cycleTag ? LOADING_RULES[cycleTag] : null;
  for (let w = 0; w < week; w++) {
    for (const s of inBlock) {
      if (s.week !== w || s.ts <= settled) continue;
      const tag = tagOn(program, s.dayId, exerciseId);
      if (groupOf(tag) !== group) continue;
      const own = LOADING_RULES[tag!];
      const planned = Math.max(...rowsAt(own, w).map(r => loadOf(r, max! * (own.tm ?? 1), exerciseId)), 0);
      const top = s.rows.reduce((a, b) => (b.weight > a.weight ? b : a));
      trained = true;
      if (missedReps(s.rows) || top.weight < planned * UNDERLOADED) {
        clean = false;
        misses += 1;
        if (own.missDrop) max *= 1 - own.missDrop;
        else if (misses === 2) {
          missedTwice = true;
          if (own.weeks == null) { max *= 0.9; misses = 0; }
        }
        continue;
      }
      misses = 0;
      if (own.topRaise) max += own.topRaise.reduce((best, [reps, lbs]) => (top.reps >= reps ? lbs : best), 0);
      else if (own.raiseEach && !drivenByTopSet) max += own.step ?? 0;
    }
    if (cycle?.raiseAfter?.includes(w + 1)) {
      if (trained && clean) max += cycle.step ?? 0;
      trained = false;
      clean = true;
    }
  }
  return { max, missedTwice };
}

// ── The day's sets ────────────────────────────────────────────────────────────

/** Bars load in 5 lb steps, and an empty one weighs 45. */
const PLATE_STEP = 5;
const EMPTY_BAR = 45;
const roundLoad = (lbs: number, exerciseId: string) => Math.max(
  getExerciseMeta(exerciseId).weightType === 'Barbell' ? EMPTY_BAR : PLATE_STEP,
  Math.round(lbs / PLATE_STEP) * PLATE_STEP,
);
const loadOf = (row: LoadRow, base: number, exerciseId: string) => roundLoad(base * (row.pct ?? 1) + (row.add ?? 0), exerciseId);

const toSets = (rows: LoadRow[], base: number | null, exerciseId: string): PrescribedSet[] => rows.map((r, i) => ({
  setNumber: i + 1,
  weight: base == null ? null : loadOf(r, base, exerciseId),
  targetReps: r.reps,
  ...(r.amrap ? { amrap: true } : {}),
  ...(r.cap ? { repCap: r.cap } : {}),
}));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The target a set was logged against, as the rep range to record on it: its
 * own, not the slot's. Nothing for a set beyond the plan, which had no target.
 */
export function targetRange(plan: SetPlan, workingIndex: number): { repLow?: number; repHigh?: number } {
  const row = plan.sets[workingIndex];
  return row?.targetReps == null ? {} : { repLow: row.targetReps, repHigh: row.repCap ?? row.targetReps };
}

/** What to do on the open-ended set, when there is one. */
function openSetLine(rows: LoadRow[]): string {
  const i = rows.findIndex(r => r.amrap);
  if (i < 0) return '';
  const ask = 'as many good reps as you can and stop with one left.';
  return rows.length === 1 ? ` Do ${ask}` : ` On set ${i + 1}, do ${ask}`;
}

export type LoadingResult =
  /** the rule has the lift: these are the sets */
  | { plan: SetPlan }
  /** the coach has it from here, and why */
  | { handover: 'weeks' | 'missed' };

/**
 * Today's sets for a slot that runs on a rule. Null when it doesn't, when no
 * scheduled block is running, or in a planned easy week, which the coach eases
 * off for the rules that don't plan their own.
 */
export function loadingPlan(ex: Exercise, ctx: LoadingContext): LoadingResult | null {
  const rule = ruleFor(ex);
  const index = ctx.blocks.length - 1;
  const week = loadingWeek(ctx.blocks[index], ctx.now);
  if (!rule || week == null) return null;
  if (handedOver(rule, week)) return { handover: 'weeks' };
  const easy = isEasyPhase(ctx.blocks[index].phases[week]);
  if (easy && (rule.kind === 'linear' || rule.weeks != null)) return null;
  const done = sessionsIn(ctx, index, ex.id).filter(s => tagOn(ctx.program, s.dayId, ex.id) === ex.loading);
  const result = rule.kind === 'linear' ? linearPlan(ex, rule, ctx, done)
    : rule.kind === 'speed' ? speedPlan(ex, rule, ctx)
      : wavePlan(ex, rule, ctx, index, week);
  return result && 'plan' in result ? { plan: { ...result.plan, byRule: true } } : result;
}

function linearPlan(ex: Exercise, rule: LoadingRule, ctx: LoadingContext, done: Done[]): LoadingResult {
  const step = rule.step ?? 0;
  // The opening weight only; from then on the log decides
  const known = done.length === 0 ? maxBefore(ctx, ex.id, Infinity) : null;
  let weight = known != null ? Math.max(roundLoad(known * rule.start!, ex.id), rule.bar ?? 0) : rule.bar ?? null;
  let stage = 0, misses = 0;
  let last: 'none' | 'up' | 'repeat' | 'short' | 'missed' | 'restaged' = 'none';
  for (const s of done) {
    const rows = rule.rows[stage];
    const worked = s.rows.slice(0, rows.length);
    weight = commonWeight(worked);
    if (worked.some((r, i) => r.reps < rows[i].reps)) {
      misses += 1;
      if (misses === 2) return { handover: 'missed' };
      last = 'missed';
      if (stage + 1 < rule.rows.length) { stage += 1; last = 'restaged'; }
      continue;
    }
    if (worked.length < rows.length) { last = 'short'; continue; }
    misses = 0;
    if (rule.raiseAt != null && worked[worked.length - 1].reps < rule.raiseAt) { last = 'repeat'; continue; }
    weight += step;
    last = 'up';
  }
  const rows = rule.rows[stage];
  const up = `Get every rep and it goes up ${fmtWeight(step)} next time.`;
  const goal = (rule.raiseAt != null ? `It goes up ${fmtWeight(step)} once the last set reaches ${rule.raiseAt} reps.` : up) + openSetLine(rows);
  if (weight == null) {
    return {
      plan: {
        rec: null, sets: toSets(rows, null, ex.id),
        goal: `Pick a weight you could do for ${plural(3, 'more rep')} than the plan asks. ${goal}`,
      },
    };
  }
  const reasons: Record<typeof last, string> = {
    none: known != null
      ? `The plan starts light on purpose, at about ${Math.round((weight / known) * 100)}% of your best, so there is room to add weight every time.`
      : 'The plan starts light on purpose, so there is room to add weight every time.',
    up: `You got every rep last time, so it goes up ${fmtWeight(step)}.`,
    repeat: `Same weight until the last set reaches ${rule.raiseAt} reps.`,
    short: 'Last session stopped before the last set, so this one repeats it.',
    missed: 'You missed reps last time, so this repeats the same weight. Miss again and the coach takes over this lift.',
    restaged: `You missed reps last time, so it's the same weight in shorter sets: ${rowsLabel(rows)}. Miss again and the coach takes over this lift.`,
  };
  const rec: WeightRec = {
    weight, direction: last === 'up' ? 'up' : 'hold', kind: last === 'up' ? 'increase' : 'hold', reason: reasons[last],
  };
  return { plan: { rec, sets: toSets(rows, weight, ex.id), goal } };
}

function wavePlan(ex: Exercise, rule: LoadingRule, ctx: LoadingContext, index: number, week: number): LoadingResult | null {
  const { max, missedTwice } = waveState(ctx, index, ex.id, rule.group ?? ex.loading!, week);
  if (missedTwice && rule.weeks != null) return { handover: 'missed' };
  const rows = rowsAt(rule, week);
  if (rows.length === 0) return null;
  const tm = rule.tm ?? 1;
  const base = max == null ? null : max * tm;
  const planned = toSets(rows, base, ex.id);
  const open = openSetLine(rows);
  if (base == null) {
    return {
      plan: {
        rec: null, sets: planned,
        goal: `These sets run on percentages of your one-rep max. Enter it, or work up by feel today and the coach reads it from your sets.${open}`,
      },
    };
  }
  const top = rows.reduce((a, b) => ((b.pct ?? 1) > (a.pct ?? 1) ? b : a));
  const reason = `Week ${week + 1} works up to ${Math.round((top.pct ?? 1) * 1000) / 10}% of ${tm < 1
    ? `your training max, ${fmtWeight(Math.round(base))}. That is ${Math.round(tm * 100)}% of your one-rep max, so the plan has room to climb`
    : `your one-rep max, ${fmtWeight(Math.round(base))}`}.`;
  const next = rule.topRaise ? 'The reps on your heaviest set decide how much next week goes up.'
    : rule.raiseEach ? `Get every rep and the weights go up next week.`
      : rule.raiseAfter ? `Get the reps every week and the training max goes up ${fmtWeight(rule.step ?? 0)} for the next cycle.`
        : 'Miss the reps and the coming weeks get a little lighter.';
  return {
    plan: {
      rec: { weight: Math.max(...planned.map(s => s.weight!)), direction: 'hold', kind: 'hold', reason },
      sets: planned,
      goal: next + open,
    },
  };
}

/** A heavy day's sets sit near this share of the max, when only the max is known. */
const HEAVY_DAY_SHARE = 0.87;

function speedPlan(ex: Exercise, rule: LoadingRule, ctx: LoadingContext): LoadingResult {
  const rows = rule.rows[0];
  const goal = 'Move every rep as fast as you can with clean form. If it slows down, the weight is too heavy. It follows your heavy day up.';
  // The last session that wasn't itself speed work, in this block or before it
  const tagAt = (s: Session) => {
    const ts = sessionTimestamp(s);
    let i = ctx.blocks.length - 1;
    while (i >= 0 && startOf(ctx.blocks[i]) > ts) i -= 1;
    return i < 0 ? undefined : tagOn(programOf(ctx, i), s.dayId, ex.id);
  };
  let heavy: number | null = null, heavyTs = -Infinity;
  for (const s of ctx.snapshot.sessions) {
    const ts = sessionTimestamp(s);
    const worked = workRows(ctx.snapshot.setsBySession.get(s.id!) ?? [], ex.id);
    if (worked.length === 0 || ts <= heavyTs || tagAt(s) === ex.loading) continue;
    heavy = commonWeight(worked);
    heavyTs = ts;
  }
  const max = heavy == null ? ctx.maxOf(ex.id)?.weight ?? null : null;
  const base = heavy != null && heavy > 0 ? heavy : max != null ? max * HEAVY_DAY_SHARE : null;
  if (base == null) return { plan: { rec: null, sets: toSets(rows, null, ex.id), goal: `Pick a light weight, about two thirds of what you use on your heavy day. ${goal}` } };
  const planned = toSets(rows, base, ex.id);
  return {
    plan: {
      rec: { weight: planned[0].weight!, direction: 'hold', kind: 'hold', reason: `Speed work, at about ${Math.round(rows[0].pct! * 100)}% of your heavy-day weight. It is meant to feel light.` },
      sets: planned, goal,
    },
  };
}

// ── Reading rule sessions from outside ────────────────────────────────────────

/** Sets lighter than this share of the session's heaviest are back-off work. */
const BACK_OFF_SHARE = 0.8;

/**
 * What a rule session says about the lift's working weight: the heavy sets.
 * Half a 5/3/1 day is five sets of ten at half the max, and reading those as
 * the working weight would hand the coach a lift 40% too light. Sessions logged
 * under an ordinary range pass through untouched.
 */
export function heavySets<T extends { weight: number; repLow?: number; repHigh?: number }>(rows: T[]): T[] {
  if (!rows.some(s => s.repLow != null && s.repLow === s.repHigh)) return rows;
  const top = Math.max(...rows.map(s => s.weight));
  if (top <= 0) return rows;
  return rows.filter(s => s.weight >= top * BACK_OFF_SHARE);
}
