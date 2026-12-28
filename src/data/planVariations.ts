// ── Variations in a plan ──────────────────────────────────────────────────────
// Where a training block changes HOW an exercise is done instead of which one.
// Two places, both on the smaller exercises:
//
//   • The second day. A lift trained twice a week is done with another grip the
//     second time, so the week covers the muscle from two angles.
//   • Halfway. From the middle of the hard weeks, one or two exercises in each
//     workout move to one side at a time, another grip, or slower or paused reps.
//
// Why this much and no more. Some planned variation grows a muscle more evenly
// than the same sets all block; changing things often or at random costs
// progress (Kassiano et al. 2022). So a change comes once, and every version
// gets a few weeks to progress in. One side at a time builds the same muscle as
// both together, while strength follows what you practise (2025 meta-analysis),
// so main lifts never change: they are what the block is trying to move.
//
// Pure data and one function that writes onto the planner's days. How a set was
// done, and what that does to the muscles it trains, is variations.ts.

import type { MovementPattern } from './taxonomy';
import type { Exercise, WorkoutDay } from './program';
import type { ExperienceLevel, PhaseKind } from './plan';
import { isEasyPhase } from './plan';
import type { SetVariation } from './variations';
import { hasVariation, isRepStyle } from './variations';
import { variationOptionsFor } from './variationOptions';
import { resolveExerciseIdentity } from './analytics';

/** Another grip for the second day of the week a lift is trained. */
const SECOND_DAY: Partial<Record<MovementPattern, SetVariation>> = {
  'Pull Down': { grip: 'close' },
  'Pull Up': { grip: 'neutral' },
  Row: { grip: 'wide' },
  Curl: { grip: 'close' },
};

/**
 * One side at a time, best first. Only on a cable or a machine, where both
 * sides share the load and the stronger one can hide the weaker. A pair of
 * dumbbells already makes each side do its own work.
 */
const ONE_SIDE: MovementPattern[] = [
  'Leg Extension', 'Leg Curl', 'Tricep Extension', 'Lateral Raise', 'Curl', 'Reverse Fly', 'Fly', 'Leg Press',
];

/** Another grip or rep style, best first. */
const ANOTHER_WAY: Array<[MovementPattern, SetVariation]> = [
  ['Pull Down', { grip: 'close' }],
  ['Row', { grip: 'wide' }],
  ['Pull Up', { grip: 'neutral' }],
  ['Calf Raise', { technique: 'paused' }],
  ['Curl', { grip: 'close' }],
  ['Curl', { technique: 'tempo' }],
  ['Tricep Extension', { technique: 'tempo' }],
  ['Crunch', { technique: 'tempo' }],
  ['Hip Thrust', { technique: 'paused' }],
  ['Hip Hinge', { technique: 'tempo' }],
  ['Row', { technique: 'paused' }],
  ['Lunge', { technique: 'paused' }],
  ['Squat', { technique: 'paused' }],
  ['Horizontal Press', { technique: 'paused' }],
  ['Vertical Press', { technique: 'paused' }],
  ['Fly', { technique: 'paused' }],
  ['Lateral Raise', { technique: 'tempo' }],
];

/** Fewer hard weeks than this leaves no version long enough to progress in. */
const MIN_HARD_WEEKS = 4;

/** The part of a variation this exercise can actually be done with. */
export function offeredVariation(id: string, name: string, v: SetVariation): SetVariation {
  const o = variationOptionsFor(id, name);
  return {
    ...(v.technique && isRepStyle(v.technique) && o.techniques.includes(v.technique) ? { technique: v.technique } : {}),
    ...(v.grip && o.grips.includes(v.grip) ? { grip: v.grip } : {}),
    ...(v.limb && o.limbs.includes(v.limb) ? { limb: v.limb } : {}),
  };
}

/**
 * The block week (1-based) the planned changes start: the second half of the
 * hard weeks. Null when the block is too short, or when that would be the peak
 * week, which is no time to meet something new.
 */
export function changeWeek(phases: PhaseKind[]): number | null {
  const hard = phases.flatMap((p, w) => (isEasyPhase(p) ? [] : [w]));
  if (hard.length < MIN_HARD_WEEKS) return null;
  const w = hard[Math.ceil(hard.length / 2)];
  return phases[w] === 'peak' ? null : w + 1;
}

const patternOf = (ex: Exercise) => resolveExerciseIdentity(ex.id, ex.name).workoutType;
const sharesTheLoad = (ex: Exercise) => resolveExerciseIdentity(ex.id, ex.name).weightType === 'Machine';

/**
 * A smaller exercise the coach progresses, trained every week and not already
 * done some particular way.
 */
const open = (ex: Exercise) => !ex.main && ex.loading == null && ex.weeks == null && ex.later == null && !hasVariation(ex);

function oneSide(ex: Exercise): SetVariation | null {
  const pattern = patternOf(ex);
  if (!pattern || !ONE_SIDE.includes(pattern) || !sharesTheLoad(ex)) return null;
  const limb = variationOptionsFor(ex.id, ex.name).limbs.find(l => l !== 'two-arm');
  return limb ? { limb } : null;
}

function anotherWay(ex: Exercise): SetVariation | null {
  const pattern = patternOf(ex);
  const way = ANOTHER_WAY.find(([p, v]) => p === pattern && hasVariation(offeredVariation(ex.id, ex.name, v)));
  return way ? way[1] : null;
}

/** Which day (1-based) an exercise first comes up on, for a second-day grip's reason. */
export interface SecondDay { dayId: number; exerciseId: string; firstDayId: number }

/**
 * Write the block's variations onto its days. `days` may already carry some
 * from the plan's author (a pinned grip, a `later`); those stay, and count
 * toward what a workout is given. Returns the second-day grips so the planner
 * can explain them.
 */
export function planVariations(days: WorkoutDay[], phases: PhaseKind[], experience: ExperienceLevel): SecondDay[] {
  // A new lifter gets better at a lift by repeating it, so no second-day grips
  // and one change per workout.
  const beginner = experience === 'beginner';
  const second: SecondDay[] = [];
  if (!beginner) {
    const seen = new Map<string, { dayId: number; times: number }>();
    for (const day of days) {
      for (const ex of day.exercises) {
        const before = seen.get(ex.id);
        const pattern = patternOf(ex);
        const grip = pattern ? SECOND_DAY[pattern] : undefined;
        if (before && before.times % 2 === 1 && grip && open(ex)) {
          const v = offeredVariation(ex.id, ex.name, grip);
          if (hasVariation(v)) {
            Object.assign(ex, v);
            second.push({ dayId: day.id, exerciseId: ex.id, firstDayId: before.dayId });
          }
        }
        seen.set(ex.id, { dayId: before?.dayId ?? day.id, times: (before?.times ?? 0) + 1 });
      }
    }
  }

  const week = changeWeek(phases);
  if (week == null) return second;

  // One decision per exercise, so the same lift on two days changes on both.
  // An exercise done two ways already has its variation.
  const settled = new Set(second.map(s => s.exerciseId));
  const chosen = new Map<string, SetVariation>();
  for (const day of days) {
    const able = day.exercises.filter(ex => open(ex) && !settled.has(ex.id));
    const authored = day.exercises.filter(ex => ex.later != null).length;
    const already = able.filter(ex => chosen.has(ex.id)).map(ex => chosen.get(ex.id)!);
    const best = (
      rank: (ex: Exercise) => number, way: (ex: Exercise) => SetVariation | null,
    ): [Exercise, SetVariation] | null => {
      const list = able.filter(ex => !chosen.has(ex.id))
        .map((ex, i) => ({ ex, v: way(ex), rank: rank(ex) * 100 + i }))
        .filter(x => x.v != null)
        .sort((a, b) => a.rank - b.rank);
      return list.length > 0 ? [list[0].ex, list[0].v!] : null;
    };
    const pickSide = () => best(ex => ONE_SIDE.indexOf(patternOf(ex)!), oneSide);
    const pickWay = () => best(ex => ANOTHER_WAY.findIndex(([p]) => p === patternOf(ex)), anotherWay);
    const picks: Array<[Exercise, SetVariation] | null> = [];
    if (beginner) {
      if (already.length + authored === 0) picks.push(pickSide() ?? pickWay());
    } else {
      // At most one of them one side at a time, which takes about twice as long
      if (!already.some(v => v.limb)) picks.push(pickSide());
      if (picks[0]) chosen.set(picks[0][0].id, picks[0][1]);
      if (authored === 0 && !already.some(v => !v.limb)) picks.push(pickWay());
    }
    for (const p of picks) if (p) chosen.set(p[0].id, p[1]);
    // Anything here that could have changed and didn't stays put all week
    for (const ex of able) if (!chosen.has(ex.id)) settled.add(ex.id);
  }
  for (const day of days) {
    for (const ex of day.exercises) {
      const v = chosen.get(ex.id);
      if (v && open(ex)) ex.later = { week, ...v };
    }
  }
  return second;
}

/** What the plan's timeline says about the changes; null when there are none. */
export function changeNote(days: WorkoutDay[]): string | null {
  const changing = days.flatMap(d => d.exercises).filter(ex => ex.later);
  if (changing.length === 0) return null;
  const changes = changing.map(ex => ex.later!);
  const kinds = [
    changes.some(v => v.limb) ? 'one side at a time' : '',
    changes.some(v => v.grip) ? 'another grip' : '',
    changes.some(v => v.technique) ? 'slow or paused reps' : '',
  ].filter(Boolean);
  const list = kinds.length < 3 ? kinds.join(', or ') : `${kinds[0]}, ${kinds[1]}, or ${kinds[2]}`;
  // A plan's author can change a main lift too (Nippard's two-grip pulldown)
  const smaller = !changing.some(ex => ex.main);
  return `From week ${changes[0].week}, some ${smaller ? 'of the smaller ' : ''}exercises change how you do them: ${list}. `
    + `${smaller ? 'The main lifts stay' : 'Everything else stays'} the same, so you can keep adding weight.`;
}
