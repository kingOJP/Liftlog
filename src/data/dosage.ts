// THE prescription resolver — how many sets, in what rep range, for one
// exercise in one context.
//
// This used to live in two incompatible places: `dosage()` inside the planner
// (goal-aware, only ever run when a plan was built) and a hardcoded
// `{ sets: 3, repLow: 8, repHigh: 12 }` scattered across the library seed, the
// day editor, the mid-workout add panel and the worker's exercise-promotion
// path. The result was that an exercise entering your program by any route
// other than the plan wizard carried a rep range nobody chose — a barbell
// deadlift got the same 3×8–12 as a cable row, whatever you were training for.
//
// A rep range is a property of a PRESCRIPTION, not of a movement. The movement
// is "conventional deadlift"; the prescription is "3 × 5–8, because you're
// chasing hypertrophy and this is a heavy axial pull". So dosage is computed
// here, from (goal, athlete, movement, slot), and never stored on the exercise.
//
// Pure functions only — no store reads, no history loads. Callers supply the
// context, which keeps this testable and free of import cycles with planStore.

import type { Exercise } from './program';
import type { Goal, ExperienceLevel, PhaseKind } from './plan';
import type { WeightType } from './taxonomy';
import type { MovementPattern } from './taxonomy';
import type { ExerciseProfile } from './substitution';

/** sets × rep range — the prescription, without the exercise it belongs to. */
export type RepPrescription = Pick<Exercise, 'sets' | 'repLow' | 'repHigh'> & {
  /** where the numbers came from (recorded on the slot as `rangeSource`) */
  source?: 'plan' | 'history';
};

/**
 * THE validator for user-typed sets × reps. Three screens used to apply their
 * own `Number(x) || fallback || 3`, which accepted -3, 2.5 and a low above the
 * high. Whole numbers ≥ 1; a half-entered range falls back to the suggestion;
 * a reversed range is put the right way round.
 */
export function parseDose(
  sets: string | number,
  repLow: string | number,
  repHigh: string | number,
  fallback: RepPrescription | null,
): RepPrescription {
  const int = (v: string | number): number | null => {
    const n = typeof v === 'number' ? v : Number(String(v).trim());
    return Number.isInteger(n) && n >= 1 ? n : null;
  };
  const s = int(sets) ?? fallback?.sets ?? 3;
  let lo = int(repLow);
  let hi = int(repHigh);
  if (lo == null && hi == null) {
    return fallback?.repLow != null && fallback.repHigh != null
      ? { sets: Math.min(MAX_SETS, s), repLow: fallback.repLow, repHigh: fallback.repHigh }
      : { sets: Math.min(MAX_SETS, s) };
  }
  lo ??= hi!;
  hi ??= lo;
  if (lo > hi) [lo, hi] = [hi, lo];
  return { sets: Math.min(MAX_SETS, s), repLow: lo, repHigh: hi };
}

/** The parts of a program slot that change the dose. */
export interface DosageSlot {
  /** the day's heavy anchor — more sets, lower reps */
  main?: boolean;
}

// Movements whose stimulus lives at high reps: small muscles, long ranges, and
// loads too light for the rep count to matter much.
const HIGH_REP_PATTERNS = new Set<MovementPattern>([
  'Lateral Raise', 'Calf Raise', 'Face Pull', 'Reverse Fly', 'Crunch',
  // Stability and cuff work: light by nature, and the stimulus is control
  // rather than load, so a low-rep prescription would miss the point.
  'Abduction', 'Adduction', 'Anti-Rotation', 'Rotation',
]);

// Heavy axial patterns — the barbell hinge and squat families. These load the
// spine directly and cost far more systemic fatigue per rep than any other
// compound, and technique is the first thing to go as a set drags on. A set of
// 12 deadlifts is not "a set of 12" in the way a set of 12 rows is.
const HEAVY_AXIAL_PATTERNS = new Set<MovementPattern>(['Hip Hinge', 'Squat']);

// A landmine is a barbell held at the chest or in one hand with its far end on
// the floor, so there is no bar across the back and only part of its weight to hold.
const LIGHT_BARBELL_LIFTS = new Set(['landmine-squat', 'landmine-single-leg-rdl']);

/**
 * A barbell hinge or squat. The barbell condition matters: a cable pull-through
 * and a 45° hip extension are both Hip Hinge, but neither loads the spine the
 * way a deadlift does, and neither earns the lower rep range.
 */
export function isHeavyAxial(profile: ExerciseProfile): boolean {
  return profile.weightType === 'Barbell' &&
    !LIGHT_BARBELL_LIFTS.has(profile.id) &&
    profile.workoutType != null &&
    HEAVY_AXIAL_PATTERNS.has(profile.workoutType);
}

/**
 * Lowering-only reps: each one is slow and takes more out of the muscle than a
 * normal rep, so they stay in short sets whatever the goal or the slot asks for.
 */
export const NEGATIVE_REPS = { repLow: 5, repHigh: 8 };
export function isNegativeOnly(id: string): boolean {
  return id === 'negative-pull-ups';
}

/** The fewest reps a beginner is prescribed (Olympic lifts aside). */
export const BEGINNER_REP_FLOOR = 5;

/**
 * The dose for an exercise in a slot, given the plan's goal and the athlete.
 * The single source of truth — the planner, the day editor, the mid-workout add
 * panel and quick workouts all resolve through here.
 */
export function dosage(
  goal: Goal,
  slot: DosageSlot,
  profile: ExerciseProfile,
  experience: ExperienceLevel,
): RepPrescription {
  // Timed work — planks, carries, dead hangs — is prescribed in SECONDS, and
  // the numbers below are durations, not repetitions. It sits ahead of EVERY
  // other branch because a hold is a hold whoever is doing it and whatever
  // pattern it has been filed under: a plank whose metadata was edited onto a
  // high-rep pattern must still read "30–45 seconds", not "12–20 seconds".
  if (profile.unit === 'seconds') {
    if (experience === 'beginner') return { sets: 2, repLow: 20, repHigh: 30 };
    return goal === 'sport-support'
      ? { sets: 2, repLow: 30, repHigh: 45 }
      : { sets: 3, repLow: 30, repHigh: 45 };
  }
  // Olympic lifts and complexes are technique-limited: speed and bar path
  // break down long before the muscles are tired, so they are always done in
  // low-rep sets. This is the one place a beginner goes under 5 reps — for
  // these lifts, more reps is the riskier prescription, not the safer one.
  if (profile.workoutType === 'Olympic Lift') {
    return experience === 'beginner'
      ? { sets: 3, repLow: 3, repHigh: 5 }
      : { sets: 4, repLow: 3, repHigh: 5 };
  }
  if (isNegativeOnly(profile.id)) return { sets: slot.main ? 3 : 2, ...NEGATIVE_REPS };
  if (profile.workoutType && HIGH_REP_PATTERNS.has(profile.workoutType)) {
    return experience === 'beginner'
      ? { sets: 2, repLow: 12, repHigh: 20 }
      : { sets: 3, repLow: 12, repHigh: 20 };
  }
  const compound = profile.mechanics === 'compound';

  // Lifting in service of another sport. The dose is maximal-strength work at
  // low volume: heavy multi-joint lifts in the 4–6 region, accessories kept
  // deliberately cheap, and nothing taken near failure. It sits ahead of the
  // beginner branch's peers but after it, because a novice endurance athlete
  // still needs to learn the movement before loading it.
  //
  // This is the same prescription the sport templates carry per slot
  // (sports.ts) — having it here too is what makes an exercise added in the day
  // editor, mid-workout or in a quick workout come out dosed for the sport
  // instead of falling through to a hypertrophy default.
  if (goal === 'sport-support' && experience !== 'beginner') {
    if (profile.workoutType === 'Jump') return { sets: 3, repLow: 4, repHigh: 6 };
    if (slot.main && compound) return { sets: 4, repLow: 4, repHigh: 6 };
    if (compound) return { sets: 3, repLow: 6, repHigh: 8 };
    return { sets: 2, repLow: 8, repHigh: 12 };
  }

  // Beginners: fewer sets than everyone else, so total volume stays in the range
  // a new lifter actually recovers from — but the rep range follows the goal like
  // anyone's. The only limit is a floor of 5: sets of five are how most novice
  // strength programmes teach the big lifts, while the threes and singles below
  // that are near-maximal work technique isn't ready for.
  if (experience === 'beginner') {
    if (!compound) return { sets: 2, repLow: 10, repHigh: 15 };
    const sets = slot.main ? 3 : 2;
    const heavyMain = slot.main &&
      (goal === 'strength' || goal === 'athletic' || goal === 'sport-support');
    if (heavyMain || isHeavyAxial(profile)) return { sets, repLow: BEGINNER_REP_FLOOR, repHigh: 8 };
    if (goal === 'strength' || (slot.main && goal === 'hypertrophy')) return { sets, repLow: 6, repHigh: 10 };
    return { sets, repLow: 8, repHigh: 12 };
  }

  // Heavy axial work is capped well below the other compounds. Chasing a rep
  // total of 3×12 on a deadlift buys a lot of spinal fatigue and degraded bar
  // paths for stimulus you could get more cheaply elsewhere — which is exactly
  // why every serious programme keeps the pull in the 3–8 region.
  if (isHeavyAxial(profile)) {
    if (goal === 'strength') return { sets: 4, repLow: 3, repHigh: 5 };
    if (goal === 'athletic') return { sets: 4, repLow: 4, repHigh: 6 };
    return { sets: 3, repLow: 5, repHigh: 8 };
  }

  if (slot.main && compound) {
    if (goal === 'strength') return { sets: 4, repLow: 4, repHigh: 6 };
    if (goal === 'athletic') return { sets: 4, repLow: 5, repHigh: 8 };
    if (goal === 'hypertrophy') return { sets: 3, repLow: 6, repHigh: 10 };
    return { sets: 3, repLow: 8, repHigh: 12 };
  }
  if (compound) {
    return goal === 'strength'
      ? { sets: 3, repLow: 6, repHigh: 10 }
      : { sets: 3, repLow: 8, repHigh: 12 };
  }
  // isolation
  if (goal === 'strength') return { sets: 3, repLow: 8, repHigh: 12 };
  if (goal === 'hypertrophy') return { sets: 3, repLow: 10, repHigh: 15 };
  return { sets: 3, repLow: 12, repHigh: 15 };
}

// ── History-derived prescription ─────────────────────────────────────────────

/** Minimal shape of a past session — just the working sets that were logged. */
export interface DosageHistorySession {
  sets: { reps: number }[];
}

/** Sessions read when inferring a range from what the lifter actually does. */
const HISTORY_SAMPLE_SESSIONS = 3;
/** Half-width of the derived range around the lifter's typical reps. */
const DERIVED_RANGE_SPREAD = 2;
const MIN_SETS = 2;
const MAX_SETS = 5;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * The range this lifter actually works this movement in, read off their own
 * log. Used when there's no plan to prescribe from: inventing 8–12 would be a
 * guess, but "you do about 10 reps for 3 sets" is data.
 *
 * @param history newest-first sessions of this exercise; empty → null
 */
export function rangeFromHistory(history: DosageHistorySession[]): RepPrescription | null {
  const recent = history.filter(h => h.sets.length > 0).slice(0, HISTORY_SAMPLE_SESSIONS);
  if (recent.length === 0) return null;

  // Reps are whole numbers; a legacy fractional log must not yield a fractional range.
  const typicalReps = Math.round(median(recent.flatMap(h => h.sets.map(s => s.reps))));
  const typicalSets = median(recent.map(h => h.sets.length));

  return {
    sets: Math.min(MAX_SETS, Math.max(MIN_SETS, Math.round(typicalSets))),
    repLow: Math.max(1, typicalReps - DERIVED_RANGE_SPREAD),
    repHigh: typicalReps + DERIVED_RANGE_SPREAD,
    source: 'history',
  };
}

// ── The cascade ──────────────────────────────────────────────────────────────

export interface PrescriptionInput {
  /** The exercise, normalized (substitution.profileFor) */
  profile: ExerciseProfile;
  /** The slot it occupies, when it has one */
  slot?: DosageSlot;
  /** The active plan's goal — null when the user has no plan */
  goal: Goal | null;
  experience: ExperienceLevel;
  /** This exercise's own recent sessions, newest first */
  history?: DosageHistorySession[];
}

/**
 * What to prescribe for an exercise that is NOT already carrying a slot's
 * prescription — a mid-workout addition, a quick-workout pick, a lift logged
 * under a day that no longer lists it.
 *
 * The cascade, most informed first:
 *   1. an active plan  → dose it for that goal and athlete
 *   2. no plan, but the lifter has trained it → read the range off their log
 *   3. neither         → null. No targets is honest; a made-up 8–12 is not.
 */
export function resolvePrescription(input: PrescriptionInput): RepPrescription | null {
  if (input.goal) {
    return { ...dosage(input.goal, input.slot ?? {}, input.profile, input.experience), source: 'plan' };
  }
  return rangeFromHistory(input.history ?? []);
}

// ── Strength intensity structure (audit F9, decision D4) ─────────────────────
// A strength block promises that "reps drop and loads climb" across build →
// push → peak. Before this, the phase tags changed nothing the engine could
// see: a 4×4–6 main lift stayed 4×4–6 for the whole block. Two layers now
// enforce it, both keyed off the same gate (`strengthMainSlot`): the rep range
// of a main lift tightens by phase, and its sets are laid out as one top set
// plus back-offs. Neither needs a 1RM input or an RPE — the engine still reads
// what was lifted, and the top set is what it judges.

/** How many reps the main-lift range tightens by in each strength phase. */
export const STRENGTH_PHASE_SHIFT: Partial<Record<PhaseKind, number>> = {
  intensification: 1,
  peak: 2,
};

/** Back-off sets as a fraction of the top set, by phase (0.9 outside a peak). */
export const BACKOFF_PCT: Partial<Record<PhaseKind, number>> = {
  peak: 0.85,
};
export const DEFAULT_BACKOFF_PCT = 0.9;

export function backoffFactor(phase: PhaseKind | null | undefined): number {
  return (phase && BACKOFF_PCT[phase]) ?? DEFAULT_BACKOFF_PCT;
}

type SlotLike = Pick<Exercise, 'main' | 'repLow' | 'repHigh' | 'rangeSource' | 'progression'>;

/**
 * Is this a strength block's main lift, dosed by the plan in the strength tier
 * (ceiling ≤ 6)? Beginners never qualify — their main work is 5–8, so
 * no phase shift can take it under the beginner floor — and a range the lifter typed themselves is theirs to keep.
 */
export function strengthMainSlot(slot: SlotLike, goal: Goal | null | undefined): boolean {
  return goal === 'strength' && slot.main === true && slot.progression !== 'manual' &&
    slot.repLow != null && slot.repHigh != null && slot.repHigh <= 6 &&
    slot.rangeSource !== 'user' && slot.rangeSource !== 'history';
}

/**
 * The rep range in force for a slot THIS week. Only a strength block's main
 * lifts move: build weeks keep the dosed range (4–6 / 3–5), push weeks sit one
 * rep lower (3–5 / 2–4), peak weeks two (2–4 / 1–3). Easy weeks keep the base
 * range at a backed-off load. Everything else returns the slot untouched.
 */
export function phaseRange(
  slot: SlotLike, goal: Goal | null | undefined, phase: PhaseKind | null | undefined,
): { repLow: number; repHigh: number } | null {
  if (!strengthMainSlot(slot, goal)) return null;
  const shift = (phase && STRENGTH_PHASE_SHIFT[phase]) ?? 0;
  if (shift === 0) return null;
  const repLow = Math.max(1, slot.repLow! - shift);
  const repHigh = Math.max(repLow + 1, slot.repHigh! - shift);
  return { repLow, repHigh };
}

/** Apply `phaseRange` to every slot of a day — the overlay WorkoutView trains against. */
export function applyPhaseRanges<T extends { exercises: Exercise[] }>(
  day: T, goal: Goal | null | undefined, phase: PhaseKind | null | undefined,
): T {
  let changed = false;
  const exercises = day.exercises.map(ex => {
    const r = phaseRange(ex, goal, phase);
    if (!r) return ex;
    changed = true;
    return { ...ex, ...r };
  });
  return changed ? { ...day, exercises } : day;
}

/**
 * Should this slot be prescribed as a top set plus back-offs? The strength
 * main lifts, for anyone past the beginner floor, on a loadable implement.
 */
export function topSetScheme(
  slot: SlotLike, goal: Goal | null | undefined, experience: ExperienceLevel | undefined,
  weightType: WeightType | null | undefined,
): boolean {
  return strengthMainSlot(slot, goal) && experience !== 'beginner' && weightType !== 'Bodyweight' && weightType !== 'Assisted Machine';
}
