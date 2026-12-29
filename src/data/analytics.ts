// Shared analytics core for everything that reads workout history.
// One place owns: the training snapshot (a single IndexedDB read), e1RM math,
// per-session set grouping, and muscle-involvement resolution. metrics.ts,
// insights.ts and the views build on these pure helpers, so the heavy lifting
// is testable without a browser database.

import { dumpIDB } from '../db/database';
import type { Session, SetLog } from '../db/database';
import type { MuscleGroup, MovementPattern } from './taxonomy';
import { startOfWeek } from './program';
import type { Goal, ExperienceLevel } from './plan';
import { EXERCISES, EXERCISE_MAP, getExerciseMeta, headsFor } from './exercises';
import { getExerciseLibrary } from './programStore';
import { lightDayIds } from './sidePrograms';
import { adjustInvolvement, countsForStrength, effectiveLimb, setCredit, variationKey } from './variations';
import type { SetVariation } from './variations';

// Secondary muscles count as a fraction of a direct ("hard") set
export const SECONDARY_SET_WEIGHT = 0.5;

// ~10–20 hard sets per muscle per week is the commonly cited effective range
// for hypertrophy, and the default band for every lifting-first goal. Shared by
// the coach planner, insights, metrics and heatmap.
export const SETS_TARGET_LOW = 10;
export const SETS_TARGET_HIGH = 20;

// ── Weekly volume band ────────────────────────────────────────────────────────
// The band is a property of the *goal*, not a global constant: an athlete
// lifting to support another sport is chasing strength per unit of fatigue, and
// measuring them against a hypertrophy dose makes every engine push volume up
// (coach adds sets → insights flags "low" → the retrospective carries
// "under-target" into the next block). volumeTargetFor is the single place that
// decision lives; every consumer takes a band rather than importing the
// constants directly.

export interface VolumeTarget {
  low: number;
  high: number;
}

export const DEFAULT_VOLUME_TARGET: VolumeTarget = { low: SETS_TARGET_LOW, high: SETS_TARGET_HIGH };

/**
 * Sport-support sits at 4–10 weekly sets per muscle: two sessions of two or
 * three multi-joint lifts at 3–4 sets is the dose the concurrent-training
 * literature supports (Rønnestad & Mujika 2014), and pushing past it buys
 * fatigue that lands on the next endurance session rather than adaptation.
 * Every other goal takes its band from the athlete's level.
 */
export function volumeTargetFor(
  goal: Goal | null | undefined,
  experience: ExperienceLevel | null | undefined = null,
): VolumeTarget {
  if (goal === 'sport-support') return { low: 4, high: 10 };
  // Functional strength is organised around movements, not muscles: arms, calves
  // and chest are worked mostly as part of something bigger. Four sets is enough
  // to keep them, so the coach doesn't spend the block adding curls. The ceiling
  // is the athlete's usual one, because the trunk is trained in every workout.
  if (goal === 'athletic') return { low: 4, high: volumeTargetFor('general', experience).high };
  // A novice's dose is lower by design — the beginner templates prescribe ~5–8
  // weekly sets per muscle because recovery, not stimulus, is the early
  // limiter. Judging that against 10–20 made the coach add a set at every
  // workout, the metrics call every muscle "low", and the retrospective carry
  // "0 of 12 muscles in band" into a block-2 that jumped 60–70% in volume.
  if (experience === 'beginner') return BEGINNER_VOLUME_TARGET;
  if (experience === 'intermediate') return INTERMEDIATE_VOLUME_TARGET;
  return DEFAULT_VOLUME_TARGET;
}

export const BEGINNER_VOLUME_TARGET: VolumeTarget = { low: 6, high: 12 };
/**
 * A step between the two. Growth per set falls steadily past ~10 weekly sets
 * (Pelland et al. 2025) and the ACSM's 2026 target is about 10 for everyone, so
 * an intermediate isn't asked for an advanced lifter's 20. The studies don't
 * separate the levels; where the steps sit is this app's call.
 */
export const INTERMEDIATE_VOLUME_TARGET: VolumeTarget = { low: 8, high: 16 };

// ── Training snapshot ─────────────────────────────────────────────────────────

export interface TrainingSnapshot {
  /** Completed sessions, newest first */
  sessions: Session[];
  /**
   * sessionId → its *working* set logs (warm-ups excluded). This is THE input
   * to every analytical read — metrics, recommendations, progress, volume,
   * muscle sets — so warm-up sets can never skew a number. A session that is
   * all warm-ups simply has no entry here.
   */
  setsBySession: Map<number, SetLog[]>;
  /**
   * sessionId → every logged set, including warm-ups. For display only
   * (history, editing) — analytics must use setsBySession.
   */
  allSetsBySession: Map<number, SetLog[]>;
  /**
   * Workout days whose sets are easy work and stay out of muscle volume (a
   * light program beside the main one, sidePrograms.ts). Everything else still
   * reads them: they are real workouts with a history and trends of their own.
   */
  lightDays?: ReadonlySet<number>;
}

export function buildSnapshot(
  sessions: Session[], setLogs: SetLog[], lightDays?: ReadonlySet<number>,
): TrainingSnapshot {
  const completed = sessions
    .filter(s => s.completedAt != null)
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));

  const setsBySession = new Map<number, SetLog[]>();
  const allSetsBySession = new Map<number, SetLog[]>();
  for (const log of setLogs) {
    const all = allSetsBySession.get(log.sessionId);
    if (all) all.push(log);
    else allSetsBySession.set(log.sessionId, [log]);

    if (log.warmup) continue; // warm-ups are logged and displayed, never counted
    const working = setsBySession.get(log.sessionId);
    if (working) working.push(log);
    else setsBySession.set(log.sessionId, [log]);
  }
  return { sessions: completed, setsBySession, allSetsBySession, ...(lightDays?.size ? { lightDays } : {}) };
}

export async function loadTrainingSnapshot(): Promise<TrainingSnapshot> {
  const { sessions, setLogs } = await dumpIDB();
  return buildSnapshot(sessions, setLogs, lightDayIds());
}

export function sessionTimestamp(s: Session): number {
  return s.completedAt ?? s.startedAt;
}

/**
 * The Monday-anchored calendar week a session belongs to, as a timestamp.
 *
 * THE grouping key for every week-bucketed analytic (weekly volume, weekly
 * muscle sets, week-over-week deltas). Deliberately *not* `session.weekNumber`:
 * that field is stamped from the week anchor in force at logging time, and the
 * anchor is re-derived on every block activation — so stored week numbers drift
 * out of chronological order and collide across blocks. The wall-clock week a
 * workout happened in never changes.
 */
export function sessionWeekStart(s: Session): number {
  return startOfWeek(sessionTimestamp(s));
}

// ── Workout duration ──────────────────────────────────────────────────────────
// startedAt is captured when the workout is opened and completedAt is the time
// of the final logged set, so completedAt − startedAt is the session duration.
// Sessions from older builds stamped both at "Finish" (duration ≈ 0) — the
// validity window filters those out, along with left-open-overnight outliers.

const MIN_VALID_DURATION_MS = 10 * 60_000;       // anything shorter is a data artifact
const MAX_VALID_DURATION_MS = 4 * 3_600_000;     // anything longer was left running
const DURATION_SAMPLE_SESSIONS = 8;              // recent sessions per day to average

export function sessionDurationMs(s: Session): number | null {
  if (s.completedAt == null) return null;
  const d = s.completedAt - s.startedAt;
  return d >= MIN_VALID_DURATION_MS && d <= MAX_VALID_DURATION_MS ? d : null;
}

// Average workout duration per program day over the most recent valid sessions.
export function avgDurationByDay(snapshot: TrainingSnapshot): Map<number, number> {
  const byDay = new Map<number, number[]>();
  for (const s of snapshot.sessions) { // newest first
    const d = sessionDurationMs(s);
    if (d == null) continue;
    const arr = byDay.get(s.dayId) ?? [];
    if (arr.length < DURATION_SAMPLE_SESSIONS) {
      arr.push(d);
      byDay.set(s.dayId, arr);
    }
  }
  return new Map(
    [...byDay].map(([dayId, ds]) => [dayId, ds.reduce((a, b) => a + b, 0) / ds.length]),
  );
}

// ── Strength math ─────────────────────────────────────────────────────────────

// Epley one-rep-max estimate — the formula Strong/Hevy and most lifting apps use
export function epley1RM(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

/**
 * A set's tonnage. Assistance (a negative load) lifts nothing for the "total
 * lifted" numbers — it must never subtract from them.
 */
export function setTonnage(s: { weight: number; reps: number }): number {
  return Math.max(0, s.weight) * s.reps;
}

export interface E1rmPoint {
  ts: number;
  value: number;
}

// Best e1RM per exercise per session, as chronological (oldest-first) series.
export function e1rmSeries(snapshot: TrainingSnapshot): Map<string, E1rmPoint[]> {
  const series = new Map<string, E1rmPoint[]>();
  for (const session of snapshot.sessions) {
    const logs = snapshot.setsBySession.get(session.id!) ?? [];
    if (logs.length === 0) continue;
    const ts = sessionTimestamp(session);

    const bestPerExercise = new Map<string, number>();
    for (const s of logs) {
      // A drop, a rest-pause burst or partials say nothing about a 1RM
      if (!countsForStrength(s.technique)) continue;
      const e1rm = epley1RM(s.weight, s.reps);
      if (e1rm > (bestPerExercise.get(s.exerciseId) ?? 0)) {
        bestPerExercise.set(s.exerciseId, e1rm);
      }
    }
    for (const [exId, value] of bestPerExercise) {
      const arr = series.get(exId);
      if (arr) arr.push({ ts, value });
      else series.set(exId, [{ ts, value }]);
    }
  }
  for (const pts of series.values()) pts.sort((a, b) => a.ts - b.ts);
  return series;
}

// ── Muscle involvement resolution ────────────────────────────────────────────

// Lowercase, strip punctuation, collapse whitespace — for name-based matching
export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

// Build a name → master-def lookup so custom exercise IDs can still resolve
// their muscle involvement by name.
const nameToDef = new Map(EXERCISES.map(d => [normalizeName(d.name), d]));

export interface MuscleInvolvement {
  muscle: MuscleGroup;
  weight: number; // 1 for primary, SECONDARY_SET_WEIGHT for secondary
}

// Every muscle an exercise trains, with its fractional set weighting.
// Precedence: user override (getExerciseMeta) → master list → name match.
/** The classification an exercise id resolves to, with the shared precedence. */
export interface ResolvedIdentity {
  primaryMuscle: MuscleGroup | null;
  secondaryMuscles: (MuscleGroup | null)[];
  workoutType: MovementPattern | null;
  equipment: ReturnType<typeof getExerciseMeta>['equipment'];
  weightType: ReturnType<typeof getExerciseMeta>['weightType'];
}

/**
 * THE override → catalog → name-match resolver. getExerciseMeta already layers
 * the user's override over the global layer over the catalog; this adds the
 * last rung — a custom id with no classification of its own borrows the
 * catalog entry whose NAME it matches ("Incline DB Press-1782…" is an incline
 * dumbbell press). musclesForExercise, movementPatternFor and the substitution
 * engine's profileFor all read through here, so the three can never disagree.
 */
export function resolveExerciseIdentity(id: string, fallbackName?: string): ResolvedIdentity {
  const meta = getExerciseMeta(id);
  const out: ResolvedIdentity = {
    primaryMuscle: meta.primaryMuscle,
    secondaryMuscles: [meta.secondaryMuscle1, meta.secondaryMuscle2, meta.secondaryMuscle3],
    workoutType: meta.workoutType,
    equipment: meta.equipment,
    weightType: meta.weightType,
  };
  if (!out.primaryMuscle && !EXERCISE_MAP.has(id)) {
    const name = fallbackName ?? getExerciseLibrary().find(e => e.id === id)?.name;
    const def = name ? nameToDef.get(normalizeName(name)) : undefined;
    if (def) {
      out.primaryMuscle = def.primaryMuscle;
      out.secondaryMuscles = [...def.secondaryMuscles];
      out.workoutType ??= def.workoutType;
      out.equipment ??= def.equipment;
      out.weightType ??= def.weightType;
    }
  }
  return out;
}

export function musclesForExercise(id: string): MuscleInvolvement[] {
  const { primaryMuscle: primary, secondaryMuscles: secondaries } = resolveExerciseIdentity(id);

  const out: MuscleInvolvement[] = [];
  if (primary) out.push({ muscle: primary, weight: 1 });
  for (const s of secondaries) if (s) out.push({ muscle: s, weight: SECONDARY_SET_WEIGHT });
  return out;
}

export function primaryMuscleFor(id: string): MuscleGroup | null {
  return musclesForExercise(id).find(m => m.weight === 1)?.muscle ?? null;
}

/**
 * The muscles ONE SET of an exercise trains, done a particular way. The base
 * classification above, shifted by the set's grip and rep style through the
 * compiled table in data/variations.ts (close-grip bench → more triceps,
 * deficit deadlift → quads join in, wide pulldown → less biceps). The primary
 * never changes and no secondary climbs to 1, so "weight === 1" still names
 * the prime mover. With no variation this IS musclesForExercise.
 */
export function musclesForSet(id: string, variation: SetVariation | null | undefined): MuscleInvolvement[] {
  const identity = resolveExerciseIdentity(id);
  const base: MuscleInvolvement[] = [];
  if (identity.primaryMuscle) base.push({ muscle: identity.primaryMuscle, weight: 1 });
  for (const sm of identity.secondaryMuscles) if (sm) base.push({ muscle: sm, weight: SECONDARY_SET_WEIGHT });
  // An unmarked set of a one-arm-by-default lift (a bent-over dumbbell row) was
  // one arm; a two-arm set of it was not. Read the side the set actually had.
  const limb = effectiveLimb(id, variation?.limb);
  return adjustInvolvement(base, identity.workoutType, { ...variation, limb: limb ?? undefined });
}

/** A program slot's muscles, read through the variation it prescribes (if any). */
export function musclesForSlot(slot: { id: string } & SetVariation): MuscleInvolvement[] {
  return musclesForSet(slot.id, { technique: slot.technique, grip: slot.grip, limb: slot.limb });
}

// The exercise's movement pattern, same precedence as musclesForExercise:
// user override (getExerciseMeta) → master catalog → name match for custom
// library entries with no override. THE resolver for pattern-vs-growth
// analysis (progress.ts categoryProgress) and anything else that needs a
// single agreed-upon pattern for an exercise id.
export function movementPatternFor(id: string): MovementPattern | null {
  return resolveExerciseIdentity(id).workoutType;
}

// ── Muscle set accumulation ───────────────────────────────────────────────────
// THE set-counting model, shared by metrics, insights, the coach planner and
// the heatmap so every surface reports the same number: each logged set counts
// 1 toward its exercise's primary muscle and SECONDARY_SET_WEIGHT toward each
// secondary — read through the set's grip/technique (musclesForSet), and
// scaled by setCredit(): an extension row (drop / rest-pause / partials) is
// half a set, because it is the set before it carrying on, not a new one.
// Sets of an exercise with no primary muscle are "unmapped" — they surface as
// the "Other" bucket / unclassified warning instead of silently skewing a
// muscle's total.

export interface MuscleSetTotals {
  /** fractional hard sets per muscle across the included sessions */
  totals: Map<MuscleGroup, number>;
  /** whole sets belonging to exercises with no primary muscle */
  unmappedSets: number;
  unmappedExerciseIds: Set<string>;
}

export function muscleSetTotals(
  snapshot: TrainingSnapshot,
  include: (session: Session) => boolean = () => true,
): MuscleSetTotals {
  const totals = new Map<MuscleGroup, number>();
  let unmappedSets = 0;
  const unmappedExerciseIds = new Set<string>();
  // Cached per (exercise, variation) — the metadata resolve is the expensive
  // part (audit M17), and a plain set and a close-grip set of the same lift
  // resolve to different involvement.
  const involvementCache = new Map<string, MuscleInvolvement[]>();

  for (const session of snapshot.sessions) {
    if (!include(session) || snapshot.lightDays?.has(session.dayId)) continue;
    for (const log of snapshot.setsBySession.get(session.id!) ?? []) {
      const variation = { technique: log.technique, grip: log.grip, limb: log.limb };
      const key = `${log.exerciseId}|${variationKey(variation)}`;
      let involvement = involvementCache.get(key);
      if (!involvement) {
        involvement = musclesForSet(log.exerciseId, variation);
        involvementCache.set(key, involvement);
      }
      if (!involvement.some(m => m.weight === 1)) {
        unmappedSets++;
        unmappedExerciseIds.add(log.exerciseId);
        continue;
      }
      const credit = setCredit(log.technique);
      for (const { muscle, weight } of involvement) {
        totals.set(muscle, (totals.get(muscle) ?? 0) + weight * credit);
      }
    }
  }
  return { totals, unmappedSets, unmappedExerciseIds };
}

// ── Muscle-head set accumulation (Tier 3) ────────────────────────────────────
// Not wired into any UI yet — see the tiering comment in taxonomy.ts and
// headsFor() in exercises.ts. Kept here as the queryable counterpart to that
// compiled data: knowing a lifter logged 40 hamstring sets doesn't say
// whether both heads got hit. A set counts at full weight toward every head
// its exercise is catalogued against (heads name *which part* of the muscle
// a set reaches, they don't subdivide the set itself); exercises with no
// catalogued head emphasis contribute to `unspecified` instead of being
// silently dropped, mirroring how muscleSetTotals handles unmapped exercises.

export interface MuscleHeadTotals {
  /** fractional hard sets per (muscle, head), keyed `${muscle}::${head}` */
  byHead: Map<string, number>;
  /** primary-muscle sets whose exercise has no catalogued head emphasis */
  unspecified: Map<MuscleGroup, number>;
}

export function headSetTotals(
  snapshot: TrainingSnapshot,
  include: (session: Session) => boolean = () => true,
): MuscleHeadTotals {
  const byHead = new Map<string, number>();
  const unspecified = new Map<MuscleGroup, number>();
  // Resolve each exercise once, not once per set — the metadata lookup
  // behind primaryMuscleFor is the expensive part (audit M17).
  const resolved = new Map<string, { primary: MuscleGroup | null; heads: ReturnType<typeof headsFor> }>();
  const resolve = (id: string) => {
    let r = resolved.get(id);
    if (!r) {
      r = { primary: primaryMuscleFor(id), heads: headsFor(id) };
      resolved.set(id, r);
    }
    return r;
  };

  for (const session of snapshot.sessions) {
    if (!include(session) || snapshot.lightDays?.has(session.dayId)) continue;
    for (const log of snapshot.setsBySession.get(session.id!) ?? []) {
      const { primary, heads } = resolve(log.exerciseId);
      if (!primary) continue;
      const credit = setCredit(log.technique);
      if (heads.length === 0) {
        unspecified.set(primary, (unspecified.get(primary) ?? 0) + credit);
        continue;
      }
      for (const head of heads) {
        const key = `${primary}::${head}`;
        byHead.set(key, (byHead.get(key) ?? 0) + credit);
      }
    }
  }
  return { byHead, unspecified };
}

// ── A lift with a heavy day and a light day ───────────────────────────────────

const SAME_WEEK_MS = 10 * 86_400_000;
/** a day whose strength estimate is under this share of the best day's is a lighter dose */
const SAME_DOSE_SHARE = 0.95;

/**
 * Published plans train one lift at two very different doses in a week: heavy
 * triples on Monday, speed work or sets of ten on Thursday. Compared with each
 * other they read as strength lost and found again every few days. These are
 * the workout days carrying the lighter dose, so a trend can follow the heavy
 * one. Only applies when recent sets were done to a plan's exact targets
 * (`exact`); every other log is read as it always was.
 */
export function lighterDays(sessions: Array<{ ts: number; dayId: number; e1rm: number; exact: boolean }>): Set<number> {
  const latest = Math.max(...sessions.map(s => s.ts));
  const recent = sessions.filter(s => latest - s.ts < SAME_WEEK_MS).sort((a, b) => a.ts - b.ts);
  if (!recent.some(s => s.exact)) return new Set();
  const byDay = new Map(recent.map(s => [s.dayId, s.e1rm] as const)); // the day's latest session wins
  const best = Math.max(...byDay.values());
  return new Set([...byDay].filter(([, e]) => e < best * SAME_DOSE_SHARE).map(([d]) => d));
}

/** Was any set done to an exact target, the way a published plan's rules log it? */
export const hasExactTarget = (sets: Array<{ repLow?: number; repHigh?: number }>) =>
  sets.some(s => s.repLow != null && s.repLow === s.repHigh);
