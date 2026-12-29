// Multi-signal progress assessment — THE definition of "making progress".
//
// e1RM alone is a raw-strength proxy: blind to volume progress, blind to rep
// PRs (the step-forward events of double progression), and blind to context —
// benching 4th instead of 1st tanks your numbers without you getting weaker.
// This module assesses each exercise the way a coach reviews a training log:
//
//   - e1RM trend        (best Epley estimate per session)
//   - volume-load trend (tonnage = Σ weight × reps; total reps for bodyweight)
//   - PR events         (weight PRs and rep PRs, detected against all-time bests)
//   - exercise order    (sessions trained much later in the workout than usual
//                        are excluded as trend endpoints — fatigue, not weakness)
//
// The signals are blended with goal-dependent weights: chasing strength makes
// e1RM dominant; hypertrophy and fat loss lean on volume (and in a deficit,
// merely *holding* strength is scored as a win). Every consumer of "trend" —
// insights, the deload trigger, retrospectives, the planner, substitution —
// reads from here, so the whole app agrees on what progress means.
//
// Pure functions of a TrainingSnapshot, like every other engine in data/.

import type { Session, SetLog } from '../db/database';
import { fmtWeight } from './units';
import type { TrainingSnapshot } from './analytics';
import { epley1RM, hasExactTarget, lighterDays, sessionTimestamp, setTonnage, movementPatternFor } from './analytics';
import { isExtension, styleOf, variationKey, variationLabel } from './variations';
import { getExerciseName } from './programStore';
import { isSideDay } from './sidePrograms';
import type { Goal, PhaseResolver } from './plan';
import { isEasyPhase } from './plan';
import type { MovementCategory } from './taxonomy';
import { patternCategoryFor } from './taxonomy';
import {
  ASSIST_LB_PER_REP,
  compositeScore, pctChange, deadband, PROGRESS_SCORE, DECLINE_SCORE, STALL_SCORE,
} from './progression';

// The load–rep trade-off the prescription engine sizes increments with (~1 rep
// per 3% of load). Used here to compare volume ACROSS load changes: raw
// tonnage falls after every successful increase (3×10 at 145 → 3×8 at 150 is
// −17% tonnage for a stronger lifter), so volume is read as "reps at a fixed
// reference load" instead, where a heavier set is worth the reps it would
// have been at the reference.
const PCT_LOAD_PER_REP = 3;
// 1RM prediction equations are fitted on sets of ~1–10 reps and drift badly
// past this. Above it the estimate is noise — enough that a one-rep shuffle
// on 3×16–20 calf raises reads as an 11% strength loss — so the TREND only
// consults estimates from sets inside the valid range (the same rule the
// prescription engine applies).
const E1RM_VALID_REPS = 12;

// ── Tunables ──────────────────────────────────────────────────────────────────

export const TREND_WINDOW_SESSIONS = 4;  // sessions the trend is judged over
export const MIN_TREND_SESSIONS = 3;     // fewer than this → "building a baseline"
const POSITION_SHIFT_SLOTS = 2;          // this many slots later than usual = not fresh
// Signal weights, full-marks bars and score bands live in progression.ts —
// the recommendation engine decides what goes on the bar from the same numbers,
// so the two can never drift into disagreeing about the same lift.

export type ProgressStatus = 'progressing' | 'steady' | 'stalled' | 'declining';

export const STATUS_INFO: Record<ProgressStatus, { label: string }> = {
  progressing: { label: 'Progressing' },
  steady:      { label: 'Steady' },
  stalled:     { label: 'Stalled' },
  declining:   { label: 'Declining' },
};

// ── Per-session, per-exercise datapoints ──────────────────────────────────────

export interface ExercisePoint {
  ts: number;
  sessionId: number;
  bestE1rm: number;       // 0 when everything was logged at 0 lbs
  /** best estimate from sets of ≤ E1RM_VALID_REPS reps only; 0 when none qualify */
  validE1rm: number;
  tonnage: number;        // Σ weight × reps
  totalReps: number;
  maxWeight: number;
  /** the session's working weight (most-used, tie → heaviest) */
  workingWeight: number;
  /** the working sets themselves, for load-normalized volume */
  sets: Array<{ weight: number; reps: number }>;
  /** 0-based slot of this exercise within the workout, null when unknown */
  position: number | null;
  weightPR: boolean;      // beat the all-time heaviest load
  repPR: boolean;         // beat the all-time best reps at a weight lifted before
  prLabels: string[];     // human-readable PR descriptions for this session
  /**
   * Logged in a planned easy week (deload / recovery / intro). Deliberately
   * lighter by prescription, so never a trend endpoint and neutral for PR and
   * stall logic — otherwise every block that ends in its deload reads as a
   * block of declining lifts and the retrospective rotates a program that
   * climbed all the way to its last hard week.
   */
  easy: boolean;
  /**
   * The session's dominant rep style + grip (variationKey; "" for plain
   * straight sets). Trends are read like-for-like: a block that moves from
   * touch-and-go to paused bench is not a lift getting weaker, and coming back
   * is not a PR. Extension rows (drops, rest-pause, partials) are not in the
   * point at all — a drop set tacked on one week and skipped the next would
   * otherwise swing the volume signal for reasons that are not progress.
   */
  style: string;
  /** the workout it was logged in, and whether to a plan's exact targets — see lighterDays */
  dayId: number;
  exact: boolean;
}

// Position of each exercise within a session: explicit `order` when the logs
// carry it (new builds), else derived from set-log insertion order (ids), which
// preserves the order sets were logged in for historical sessions.
export function sessionExercisePositions(logs: SetLog[]): Map<string, number> {
  const firstSeen = new Map<string, number>();
  for (const log of logs) {
    const key = log.exerciseId;
    const rank = log.order ?? (log.id != null ? log.id + 1_000_000 : Number.MAX_SAFE_INTEGER);
    const prev = firstSeen.get(key);
    if (prev == null || rank < prev) firstSeen.set(key, rank);
  }
  const ordered = [...firstSeen.entries()].sort((a, b) => a[1] - b[1]);
  return new Map(ordered.map(([id], i) => [id, i]));
}

/** sessionId → (exerciseId → 0-based position within that workout) */
export function snapshotPositions(snapshot: TrainingSnapshot): Map<number, Map<string, number>> {
  const out = new Map<number, Map<string, number>>();
  for (const [sessionId, logs] of snapshot.setsBySession) {
    out.set(sessionId, sessionExercisePositions(logs));
  }
  return out;
}

// Chronological (oldest-first) datapoint series per exercise, with PR events
// detected against running all-time bests.
export function exercisePointSeries(
  snapshot: TrainingSnapshot,
  include: (s: Session) => boolean = () => true,
  phaseOf: PhaseResolver | null = null,
): Map<string, ExercisePoint[]> {
  const positions = snapshotPositions(snapshot);

  // Oldest-first so PR detection scans forward through time
  const chronological = [...snapshot.sessions]
    .sort((a, b) => sessionTimestamp(a) - sessionTimestamp(b));

  const series = new Map<string, ExercisePoint[]>();
  const bestWeight = new Map<string, number>();                 // all-time heaviest
  const bestRepsAtWeight = new Map<string, Map<number, number>>(); // weight → best reps

  for (const session of chronological) {
    if (!include(session)) continue;
    const logs = snapshot.setsBySession.get(session.id!) ?? [];
    if (logs.length === 0) continue;
    const ts = sessionTimestamp(session);
    const posMap = positions.get(session.id!);
    // The block's easy weeks are its own: a program beside it doesn't deload with it.
    const easy = !isSideDay(session.dayId) && isEasyPhase(phaseOf?.(ts) ?? null);

    const byExercise = new Map<string, SetLog[]>();
    for (const log of logs) {
      if (isExtension(log.technique)) continue; // more set, not a new one — see ExercisePoint.style
      const arr = byExercise.get(log.exerciseId);
      if (arr) arr.push(log);
      else byExercise.set(log.exerciseId, [log]);
    }

    for (const [exerciseId, sets] of byExercise) {
      const style = dominantStyle(sets);
      // PR bests are tracked per (exercise, style): a paused 225 is not the
      // same record as a touch-and-go 225, in either direction.
      const prKey = `${exerciseId}|${style}`;
      let bestE1rm = 0, validE1rm = 0, tonnage = 0, totalReps = 0, maxWeight = -Infinity;
      const weightCounts = new Map<number, number>();
      for (const s of sets) {
        bestE1rm = Math.max(bestE1rm, epley1RM(s.weight, s.reps));
        if (s.reps <= E1RM_VALID_REPS) validE1rm = Math.max(validE1rm, epley1RM(s.weight, s.reps));
        tonnage += setTonnage(s);
        totalReps += s.reps;
        maxWeight = Math.max(maxWeight, s.weight);
        weightCounts.set(s.weight, (weightCounts.get(s.weight) ?? 0) + 1);
      }
      let workingWeight = sets[0].weight;
      let workingCount = 0;
      for (const [w, c] of weightCounts) {
        if (c > workingCount || (c === workingCount && w > workingWeight)) { workingWeight = w; workingCount = c; }
      }

      const prLabels: string[] = [];
      const prevBestWeight = bestWeight.get(prKey);
      // A planned easy week can't set a PR — the load is lighter by design,
      // and "PR" there would only ever mean the lifter ignored the plan.
      const weightPR = !easy && prevBestWeight != null && maxWeight > prevBestWeight;
      if (weightPR) {
        prLabels.push(maxWeight > 0 ? `Weight PR — ${fmtWeight(maxWeight)}`
          : maxWeight === 0 ? 'First unassisted set'
          : `Least help yet — ${fmtWeight(maxWeight)}`);
      }
      bestWeight.set(prKey, Math.max(prevBestWeight ?? -Infinity, maxWeight));

      // Rep PR: more reps than ever before at a weight you've lifted BEFORE
      // THIS SESSION. The session's bests are computed first and compared to
      // the pre-session map, then the map is updated — comparing set by set
      // while updating made set 2 beating set 1 a "PR", including on the very
      // first session at a never-lifted weight.
      let repPR = false;
      const repMap = bestRepsAtWeight.get(prKey) ?? new Map<number, number>();
      const sessionBest = new Map<number, number>();
      for (const s of sets) sessionBest.set(s.weight, Math.max(sessionBest.get(s.weight) ?? 0, s.reps));
      for (const [weight, reps] of sessionBest) {
        const prev = repMap.get(weight);
        if (!easy && prev != null && reps > prev) {
          repPR = true;
          prLabels.push(weight !== 0
            ? `Rep PR — ${reps} × ${fmtWeight(weight)}`
            : `Rep PR — ${reps} bodyweight reps`);
        }
        repMap.set(weight, Math.max(prev ?? 0, reps));
      }
      bestRepsAtWeight.set(prKey, repMap);

      const point: ExercisePoint = {
        ts,
        sessionId: session.id!,
        bestE1rm,
        validE1rm,
        tonnage,
        totalReps,
        maxWeight,
        workingWeight,
        sets: sets.map(s => ({ weight: s.weight, reps: s.reps })),
        position: posMap?.get(exerciseId) ?? null,
        weightPR,
        repPR,
        prLabels: [...new Set(prLabels)].slice(0, 2),
        easy,
        style,
        dayId: session.dayId,
        exact: hasExactTarget(sets),
      };
      const arr = series.get(exerciseId);
      if (arr) arr.push(point);
      else series.set(exerciseId, [point]);
    }
  }
  return series;
}

// ── Assessment ────────────────────────────────────────────────────────────────

export interface ExerciseProgress {
  exerciseId: string;
  name: string;
  status: ProgressStatus;
  /** −1 … +1 composite of the goal-weighted signals */
  score: number;
  /** sessions inside the trend window */
  sessions: number;
  totalSessions: number;
  lastTs: number;
  e1rmChangePct: number | null;    // null for pure-bodyweight work
  volumeChangePct: number | null;  // tonnage (total reps for bodyweight)
  weightPRs: number;               // PR events inside the window
  repPRs: number;
  /** latest session was trained ≥2 slots later than usual — excluded from trend endpoints */
  positionShifted: boolean;
  /** human-readable signal breakdown, most important first */
  evidence: string[];
  /** PR events inside the window, newest first (for the PR timeline) */
  recentPRs: { ts: number; label: string }[];
}

/**
 * A session's volume as reps at `ref` lbs: each set's reps shifted by what its
 * load difference is worth (~1 rep per PCT_LOAD_PER_REP % of load). This is
 * what makes volume comparable across a load increase.
 */
function normalizedReps(point: ExercisePoint, ref: number): number {
  // Assisted work: each step of help removed is worth reps, by the pound
  // rather than by a percentage (a percentage of assistance means nothing).
  if (ref < 0) {
    return point.sets.reduce((sum, s) => sum + Math.max(0, s.reps + (s.weight - ref) / ASSIST_LB_PER_REP), 0);
  }
  if (ref === 0) return point.totalReps;
  return point.sets.reduce((sum, s) => {
    const pct = ((s.weight - ref) / ref) * 100;
    return sum + Math.max(0, s.reps + pct / PCT_LOAD_PER_REP);
  }, 0);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const pct = pctChange;

/** The variation most of a session's sets were done with (ties → first seen). */
function dominantStyle(sets: Array<{ technique?: string; grip?: string; limb?: string }>): string {
  const counts = new Map<string, number>();
  for (const s of sets) {
    const k = variationKey(styleOf(s));
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let best = ''; let bestCount = -1;
  for (const [k, c] of counts) if (c > bestCount) { best = k; bestCount = c; }
  return best;
}

/** "paused · close grip" from a style key, for evidence strings. */
function styleLabel(style: string): string {
  const [technique, grip, limb] = style.split('|');
  return variationLabel(styleOf({ technique, grip, limb })) ?? 'straight sets';
}

/** How long the main program can go without a lift before the program beside it speaks for the lift. */
const SAME_LIFT_MS = 21 * 86_400_000;

/**
 * A lift trained in the main program and in one beside it is two jobs at two
 * doses. Side by side they read as strength lost and found twice a week, so the
 * lift is judged on the main program's while that still trains it.
 */
function oneProgram(points: ExercisePoint[]): ExercisePoint[] {
  const main = points.filter(p => !isSideDay(p.dayId));
  if (main.length === 0 || main.length === points.length) return points;
  const current = points[points.length - 1].ts - main[main.length - 1].ts < SAME_LIFT_MS;
  return current ? main : points.filter(p => isSideDay(p.dayId));
}

export function assessExercise(
  exerciseId: string,
  loggedPoints: ExercisePoint[],
  goal: Goal,
  name = getExerciseName(exerciseId),
  windowSize = TREND_WINDOW_SESSIONS, // Infinity → judge the whole series (block retros)
): ExerciseProgress {
  const allPoints = oneProgram(loggedPoints);
  // A plan that trains the lift heavy one day and light another is judged on the
  // heavy day; next to each other they read as a lift falling and recovering.
  const light = lighterDays(allPoints.map(p => ({ ts: p.ts, dayId: p.dayId, e1rm: p.validE1rm, exact: p.exact })));
  const points = light.size > 0 ? allPoints.filter(p => !light.has(p.dayId)) : allPoints;
  const window = Number.isFinite(windowSize) ? points.slice(-windowSize) : [...points];

  // Planned easy weeks are never trend endpoints: a deload at 90% is the plan
  // working, not strength leaving. When every session in the window was easy
  // (a recovery week opening a block), there is no hard evidence either way
  // and the window is used as-is rather than inventing a verdict from nothing.
  const hardWindow = window.filter(p => !p.easy);
  const hardOrAll = hardWindow.length > 0 ? hardWindow : window;
  // Like for like: only sessions done the way the latest one was done are
  // compared. Switching to paused reps (or a new grip) restarts the trend
  // rather than reading as a decline — and switching back is not a PR.
  const latestStyle = hardOrAll[hardOrAll.length - 1]?.style ?? '';
  const likeForLike = hardOrAll.filter(p => (p.style ?? '') === latestStyle);
  const styleChanged = likeForLike.length < hardOrAll.length;
  const judged = likeForLike.length > 0 ? likeForLike : hardOrAll;
  const lastHard = judged[judged.length - 1];

  // Freshness context: was the latest session trained much later in the
  // workout than this exercise usually is? If so its lower numbers are
  // expected — drop it from the trend endpoints instead of reading weakness.
  const typicalPos = median(points.slice(0, -1).map(p => p.position).filter((p): p is number => p != null));
  const positionShifted =
    lastHard?.position != null && typicalPos != null &&
    lastHard.position >= typicalPos + POSITION_SHIFT_SLOTS;

  const trendWindow = positionShifted && judged.length > 1 ? judged.slice(0, -1) : judged;
  const first = trendWindow[0];
  const end = trendWindow[trendWindow.length - 1];

  // Bodyweight-at-0 work has no meaningful e1RM or tonnage — total reps is the
  // volume signal, and rep PRs carry the progression story.
  // Both signals pass through the same dead band the prescription engine
  // applies before scoring, so a 1–2% wobble is "no change" on the review
  // screen as well as on the bar. Loaded volume is load-normalized (see
  // normalizedReps) so a successful increase cannot read as lost volume.
  const bodyweight = points.every(p => p.maxWeight === 0);
  const e1rmChangePct = bodyweight || !first || !end || first.validE1rm <= 0 || end.validE1rm <= 0
    ? null
    : deadband(pct(first.validE1rm, end.validE1rm));
  const volumeChangePct = !first || !end ? null
    : bodyweight
      ? deadband(pct(first.totalReps, end.totalReps))
      : deadband(pct(normalizedReps(first, first.workingWeight), normalizedReps(end, first.workingWeight)));

  const weightPRs = judged.filter(p => p.weightPR).length;
  const repPRs = judged.filter(p => p.repPR).length;
  const recentPRs = judged
    .flatMap(p => p.prLabels.map(label => ({ ts: p.ts, label })))
    .sort((a, b) => b.ts - a.ts);

  // ── Composite score ──
  // The same function the prescription engine scores a plateau with. This
  // review reads a TREND for display, so it judges against the standard
  // intermediate bars rather than scaling them by training age — the athlete's
  // level belongs to the decision, not to the description.
  const score = compositeScore(
    { e1rmChangePct, volumeChangePct, prEvents: weightPRs + repPRs },
    goal,
  );

  // ── Status ──
  let status: ProgressStatus;
  if (points.length < MIN_TREND_SESSIONS || judged.length < MIN_TREND_SESSIONS) {
    status = 'steady'; // still building a baseline — no verdict yet
  } else if (score >= PROGRESS_SCORE) {
    status = 'progressing';
  } else if (score <= DECLINE_SCORE && weightPRs + repPRs === 0) {
    // A PR inside the window is something that got better; "declining" next to
    // a fresh rep record reads as a broken coach. Symmetric with the stall rule.
    status = 'declining';
  } else if (weightPRs + repPRs > 0 || score > STALL_SCORE) {
    status = 'steady';
  } else {
    status = 'stalled';
  }

  // ── Evidence ──
  const evidence: string[] = [];
  const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
  if (weightPRs + repPRs > 0) {
    evidence.push(recentPRs[0].label + (weightPRs + repPRs > 1 ? ` (+${weightPRs + repPRs - 1} more PR${weightPRs + repPRs > 2 ? 's' : ''})` : ''));
  }
  if (e1rmChangePct != null) {
    evidence.push(`est. 1RM ${fmt(e1rmChangePct)} over ${trendWindow.length} sessions`);
  }
  if (volumeChangePct != null) {
    evidence.push(`${bodyweight ? 'total reps' : (first?.workingWeight ?? 0) < 0 ? 'work done' : 'volume load'} ${fmt(volumeChangePct)}`);
  }
  if (goal === 'fat-loss' && e1rmChangePct != null && Math.abs(e1rmChangePct) <= 2 && e1rmChangePct > -2) {
    evidence.push('holding strength in a deficit — that\'s a win');
  }
  if (positionShifted) {
    evidence.push(`trained later in the workout than usual last time — that session isn't counted against you`);
  }
  if (hardWindow.length > 0 && hardWindow.length < window.length) {
    evidence.push('planned easy-week sessions are left out of the trend');
  }
  if (styleChanged) {
    evidence.push(judged.length < MIN_TREND_SESSIONS
      ? `switched to ${styleLabel(latestStyle)} — the trend restarts from there, no verdict yet`
      : `judged on ${styleLabel(latestStyle)} sessions only — a technique change resets the comparison`);
  }
  if (points.length < MIN_TREND_SESSIONS) {
    evidence.push('still building a baseline — log a few more sessions for a verdict');
  } else if (judged.length < MIN_TREND_SESSIONS && !styleChanged) {
    evidence.push('only a couple of hard sessions since the easy week — no verdict yet');
  }

  return {
    exerciseId,
    name,
    status,
    score: Math.round(score * 100) / 100,
    sessions: window.length,
    totalSessions: allPoints.length,
    lastTs: allPoints[allPoints.length - 1]?.ts ?? 0,
    e1rmChangePct: e1rmChangePct == null ? null : Math.round(e1rmChangePct * 10) / 10,
    volumeChangePct: volumeChangePct == null ? null : Math.round(volumeChangePct * 10) / 10,
    weightPRs,
    repPRs,
    positionShifted,
    evidence,
    recentPRs,
  };
}

/**
 * Assess every exercise in the snapshot (≥2 sessions of data). The single
 * source of truth for progressing/stalled/declining across the app.
 */
export function assessSnapshot(
  snapshot: TrainingSnapshot,
  goal: Goal,
  include: (s: Session) => boolean = () => true,
  phaseOf: PhaseResolver | null = null,
): Map<string, ExerciseProgress> {
  const out = new Map<string, ExerciseProgress>();
  for (const [exerciseId, points] of exercisePointSeries(snapshot, include, phaseOf)) {
    if (points.length < 2) continue;
    out.set(exerciseId, assessExercise(exerciseId, points, goal));
  }
  return out;
}

/** Convenience sets for engines that only need direction (planner, substitution). */
export function progressDirections(assessments: Map<string, ExerciseProgress>): {
  up: Set<string>; down: Set<string>; stalled: Set<string>;
} {
  const up = new Set<string>(), down = new Set<string>(), stalled = new Set<string>();
  for (const [id, a] of assessments) {
    if (a.status === 'progressing') up.add(id);
    else if (a.status === 'declining') down.add(id);
    else if (a.status === 'stalled') stalled.add(id);
  }
  return { up, down, stalled };
}

export interface CategoryProgress {
  category: MovementCategory;
  exerciseCount: number;
  progressing: number;
  steady: number;
  stalled: number;
  declining: number;
}

/**
 * Per-exercise progress (assessSnapshot), rolled up by movement category
 * (taxonomy.ts MovementCategory) rather than by muscle. A single exercise's
 * trend restates itself; "is my Push pattern trending up while Pull stalls"
 * is a signal only a handful of coarse buckets can show — the reason
 * MovementCategory exists as a layer above the fine-grained movement
 * pattern. Not surfaced in the UI yet; kept for future pattern-vs-growth
 * insights, the same scope as analytics.ts headSetTotals.
 */
export function categoryProgress(snapshot: TrainingSnapshot, goal: Goal): CategoryProgress[] {
  const byCategory = new Map<MovementCategory, CategoryProgress>();
  for (const [exerciseId, progress] of assessSnapshot(snapshot, goal)) {
    const pattern = movementPatternFor(exerciseId);
    if (!pattern) continue;
    const category = patternCategoryFor(pattern);
    let bucket = byCategory.get(category);
    if (!bucket) {
      bucket = { category, exerciseCount: 0, progressing: 0, steady: 0, stalled: 0, declining: 0 };
      byCategory.set(category, bucket);
    }
    bucket.exerciseCount++;
    bucket[progress.status]++;
  }
  return [...byCategory.values()];
}
