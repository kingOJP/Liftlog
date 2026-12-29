// The per-exercise history the prescription engine reads, built like for like.
//
// calculateRecommendation/buildSetPlan take an exercise's recent sessions as a
// list of (weight, reps) sets. Two things about set variations have to be
// settled BEFORE that list exists, and this module settles them:
//
//   1. Extension rows (drops, rest-pause bursts, partials) are never in it.
//      They were done on a muscle that had already failed; as sets they would
//      drag the working weight down (two drops at 80 outvote one set at 100)
//      and read as missed reps.
//   2. The engine compares sessions done the SAME WAY. A paused 225 × 5 is not
//      a touch-and-go 225 × 5, and a wide-grip pulldown is not a close-grip
//      one. So the history is the sessions whose sets match the variation the
//      lifter is about to do — the slot's prescribed variation, or failing
//      that, whatever they did last time (which is also what the card
//      pre-selects, so the prescription and the row agree).
//
// When nothing in the log matches (the first paused session ever), the
// engine still has to say something, so the history falls back to the plain
// sets and the caller is told (`borrowed`) so the goal line can say "expect
// fewer reps" rather than pretending the number was earned under that style.
//
// One side at a time is the borrow that needs more than a caveat: a cable
// stack moved by one arm is not the stack moved by two. So a one-sided
// variation borrows from one-sided sets first (a paused single-arm row from
// plain single-arm rows), and only then from two-sided sets with their loads
// cut to a safe starting point (`oneSidedLoad`) — flagged `shaded`. The same
// cascade runs the other way on a lift that is one arm by default (a bent-over
// dumbbell row): its first two-arm session starts from the one-arm sets, cut
// the same conservative way.

import type { Exercise, WorkoutDay } from './program';
import type { TrainingSnapshot } from './analytics';
import { epley1RM, hasExactTarget, lighterDays, sessionTimestamp } from './analytics';
import type { ExerciseSession } from './recommendations';
import { E1RM_VALID_REPS } from './recommendations';
import type { Session, SetLog } from '../db/database';
import type { WeightType } from './taxonomy';
import { dayIdsOf, isSideDay } from './sidePrograms';
import type { SideProgram } from './sidePrograms';
import type { SetVariation } from './variations';
import { hasVariation, isExtension, isLimb, oneSidedLoad, sameVariation, styleOf, variationKey } from './variations';

/** Every way these programs prescribe an exercise, on any day or in any week. */
function plannedStyles(id: string, programs: WorkoutDay[][]): Set<string> {
  const slots = programs.flat().flatMap(d => d.exercises).filter(e => e.id === id);
  return new Set(slots.flatMap(e => [e, e.later]).filter(v => hasVariation(v)).map(v => variationKey(styleOf(v!))));
}

/**
 * The way the lifter is expected to do this exercise today.
 *
 * `programs` are the ones they have been following: the live program and every
 * block's. A plan that rows with a wide grip on Thursday, or from week 4, has
 * not taught them a habit, so a plain slot never picks up another slot's way.
 */
export function expectedVariation(
  ex: Pick<Exercise, 'id' | 'technique' | 'grip' | 'limb'>, snapshot: TrainingSnapshot | null, programs: WorkoutDay[][] = [],
): SetVariation {
  // A prescribed variation on the slot wins outright.
  if (ex.technique != null || ex.grip != null || ex.limb != null) {
    return styleOf({ technique: ex.technique, grip: ex.grip, limb: ex.limb });
  }
  if (!snapshot) return {};
  // Otherwise, the way the last session was done — the dominant style of its
  // numbered sets. A one-off experiment is one tap to clear on the card.
  const planned = plannedStyles(ex.id, programs);
  for (const session of snapshot.sessions) { // newest first
    const sets = (snapshot.setsBySession.get(session.id!) ?? [])
      .filter(s => s.exerciseId === ex.id && !isExtension(s.technique));
    if (sets.length === 0) continue;
    const way = dominantVariation(sets);
    if (planned.has(variationKey(way))) continue;
    return way;
  }
  return {};
}

function dominantVariation(sets: SetLog[]): SetVariation {
  const counts = new Map<string, { n: number; v: SetVariation }>();
  for (const s of sets) {
    const v = styleOf(s);
    const k = variationKey(v);
    const entry = counts.get(k);
    if (entry) entry.n += 1;
    else counts.set(k, { n: 1, v });
  }
  let best: { n: number; v: SetVariation } | null = null;
  for (const entry of counts.values()) if (!best || entry.n > best.n) best = entry;
  return best?.v ?? {};
}

/**
 * The log as one program sees it. A goblet squat for sets of 15 on a mobility
 * day and one for sets of 6 on a strength day are different jobs, so each is
 * prescribed from its own program's sessions: `side` is the side program the
 * workout belongs to, null for the main program and one-off workouts. A lift
 * this program has never trained is read from the whole log, so its first
 * session still starts from what the lifter can do.
 */
export function programSnapshot(
  snapshot: TrainingSnapshot, exerciseId: string, side: Pick<SideProgram, 'days' | 'pastDays'> | null,
): TrainingSnapshot {
  const days = side ? dayIdsOf(side) : null;
  const own = snapshot.sessions.filter(s => (days ? days.has(s.dayId) : !isSideDay(s.dayId)));
  if (own.length === snapshot.sessions.length) return snapshot;
  const trained = own.some(s => (snapshot.setsBySession.get(s.id!) ?? []).some(l => l.exerciseId === exerciseId));
  return trained ? { ...snapshot, sessions: own } : snapshot;
}

export interface ExerciseHistory {
  /** newest first, at most `depth` sessions */
  history: ExerciseSession[];
  /** true when no session matched the variation and plain sets were used instead */
  borrowed: boolean;
  /** true when the borrowed sets were two-sided and their loads were cut for a one-sided start */
  shaded: boolean;
}

/**
 * The exercise's recent sessions as the engine wants them: numbered sets only,
 * filtered to the given variation, newest first, capped at `depth`.
 * `positions` is snapshotPositions(snapshot) — the exercise's slot within each
 * workout, for the engine's freshness read.
 */
export function exerciseHistory(
  snapshot: TrainingSnapshot,
  exerciseId: string,
  depth: number,
  positions: Map<number, Map<string, number>>,
  variation: SetVariation,
  /** the exercise's implement — decides how a two-sided load is cut for a one-sided start */
  weightType: WeightType | null = null,
  /** sessions that trained this lift at another dose (loading.otherDose) */
  skip: (s: Session) => boolean = lightSessions(snapshot, exerciseId),
): ExerciseHistory {
  const matched = collect(snapshot, exerciseId, depth, positions, skip, s => sameVariation(s, variation));
  if (matched.length > 0 || !hasVariation(variation)) return { history: matched, borrowed: false, shaded: false };
  const limb = variation.limb;
  if (limb) {
    // One side at a time: sets done one-sided another way come first — the
    // load is already the one-sided load, only the style differs.
    const sameSide = collect(snapshot, exerciseId, depth, positions, skip, s => s.limb === limb);
    if (sameSide.length > 0) return { history: sameSide, borrowed: true, shaded: false };
    // Then sets done the exercise's usual way (both sides, or one arm for a
    // one-arm-by-default lift), cut to a safe starting load.
    const twoSided = collect(snapshot, exerciseId, depth, positions, skip, s => !isLimb(s.limb),
      w => oneSidedLoad(w, weightType));
    return { history: twoSided, borrowed: twoSided.length > 0, shaded: twoSided.length > 0 };
  }
  // First time this way: borrow the plain sets so the lifter gets a number.
  // (With nothing to borrow either, it is simply a first session.) A
  // one-sided load read as a two-sided one is lighter, never heavier, so
  // borrowing it unchanged is the safe direction.
  const plain = collect(snapshot, exerciseId, depth, positions, skip, () => true);
  return { history: plain, borrowed: plain.length > 0, shaded: false };
}

/**
 * The light days of a published plan that trains the lift twice (speed work, or
 * sets of ten behind the heavy triples): not what the next heavy session should
 * be read from.
 */
function lightSessions(snapshot: TrainingSnapshot, exerciseId: string): (s: Session) => boolean {
  const rows = snapshot.sessions.flatMap(s => {
    const sets = (snapshot.setsBySession.get(s.id!) ?? []).filter(l => l.exerciseId === exerciseId && !isExtension(l.technique));
    return sets.length === 0 ? [] : [{
      ts: sessionTimestamp(s), dayId: s.dayId, exact: hasExactTarget(sets),
      e1rm: Math.max(...sets.map(l => (l.reps <= E1RM_VALID_REPS ? epley1RM(l.weight, l.reps) : 0))),
    }];
  });
  const light = rows.length > 0 ? lighterDays(rows) : new Set<number>();
  return s => light.has(s.dayId);
}

function collect(
  snapshot: TrainingSnapshot,
  exerciseId: string,
  depth: number,
  positions: Map<number, Map<string, number>>,
  skip: (s: Session) => boolean,
  keep: (s: SetLog) => boolean,
  load: (weight: number) => number = w => w,
): ExerciseSession[] {
  const history: ExerciseSession[] = [];
  for (const session of snapshot.sessions) { // newest first
    if (skip(session)) continue;
    const exSets = (snapshot.setsBySession.get(session.id!) ?? [])
      .filter(s => s.exerciseId === exerciseId && !isExtension(s.technique) && keep(s))
      .sort((a, b) => a.setNumber - b.setNumber)
      .map(s => ({
        weight: load(s.weight), reps: s.reps,
        ...(s.repLow != null && s.repHigh != null ? { repLow: s.repLow, repHigh: s.repHigh } : {}),
      }));
    if (exSets.length > 0) {
      history.push({
        completedAt: sessionTimestamp(session),
        sets: exSets,
        position: positions.get(session.id!)?.get(exerciseId) ?? null,
      });
    }
    if (history.length >= depth) break;
  }
  return history;
}
