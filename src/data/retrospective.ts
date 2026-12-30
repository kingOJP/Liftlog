// Block retrospectives — "what did this block actually buy you?"
//
// computeBlockRetrospective() reviews a training block the way a coach would
// at the end of a mesocycle: adherence, strength movement per lift, weekly
// volume per muscle, and a short written summary. Its `carryover` section is
// the machine-readable half — the next planner run consumes it, which is how
// every completed block makes the next one better.
//
// Pure function of (block, TrainingSnapshot); stored on the block at
// completion so the review is stable even as history keeps growing.

import type { MuscleGroup } from './taxonomy';
import type { TrainingSnapshot } from './analytics';
import { dayInPhase } from './program';
import type { VolumeTarget } from './analytics';
import {
  muscleSetTotals,
  sessionDurationMs,
  sessionTimestamp,
  volumeTargetFor,
} from './analytics';
import { getExerciseName } from './programStore';
import { isSideDay } from './sidePrograms';
import { primaryMuscleFor } from './analytics';
import { assessExercise, exercisePointSeries, MIN_TREND_SESSIONS } from './progress';
import type { ExercisePoint } from './progress';
import type { BlockRetrospective, ExerciseOutcome, MuscleOutcome, TrainingBlock } from './plan';
import { blockAnchor, blockEndTs, blockPhaseResolver } from './plan';

const WEEK_MS = 7 * 86_400_000;
const MIN_SESSIONS_FOR_TREND = MIN_TREND_SESSIONS;

/** The way most of these sessions were done; the latest of two that tie. */
function mostTrainedStyle(points: ExercisePoint[]): string {
  const counts = new Map<string, number>();
  for (const p of points) counts.set(p.style ?? '', (counts.get(p.style ?? '') ?? 0) + 1);
  const most = Math.max(...counts.values());
  return [...points].reverse().map(p => p.style ?? '').find(s => counts.get(s) === most)!;
}

export function computeBlockRetrospective(
  block: TrainingBlock,
  snapshot: TrainingSnapshot,
  now = Date.now(),
): BlockRetrospective {
  // The block records the goal it was designed for, so the volume verdict is
  // judged against that goal's band rather than a global hypertrophy default —
  // otherwise a sport-support block always reports every muscle as under-fed
  // and hands the next planner run a bogus "add volume" carryover.
  const band = volumeTargetFor(block.focus, block.experience);
  const from = blockAnchor(block).getTime();
  const scheduledEnd = blockEndTs(block);
  const to = Math.min(now, scheduledEnd ?? now);

  const include = (s: TrainingSnapshot['sessions'][number]) => {
    const ts = sessionTimestamp(s);
    return ts >= from && ts <= to;
  };
  // The block is judged on its own workouts. A program running beside it has
  // its own days, so counting them would call every block perfectly attended.
  // Muscle volume below still takes both: the body did all of it.
  const ofBlock = (s: TrainingSnapshot['sessions'][number]) => include(s) && !isSideDay(s.dayId);
  const inWindow = snapshot.sessions.filter(ofBlock);

  // Weeks actually elapsed (capped at the block's scheduled length)
  const weeks = Math.max(1 / 7, Math.min((to - from) / WEEK_MS, block.openEnded ? Infinity : block.phases.length));

  // Sessions the block actually scheduled: per elapsed week, the days gated
  // INTO that week's phase. A sport-support block programs three sessions in
  // its build weeks and one through the taper — counting program.length ×
  // weeks told an athlete who attended every scheduled session that adherence
  // was the limiter.
  const elapsedWeeks = block.openEnded ? 0 : Math.min(block.phases.length, Math.ceil(weeks - 1e-9));
  let sessionsPlanned: number | null = null;
  if (!block.openEnded) {
    sessionsPlanned = 0;
    for (let w = 0; w < elapsedWeeks; w++) {
      const phase = block.phases[w];
      sessionsPlanned += block.program.filter(d => dayInPhase(d, phase)).length;
    }
  }
  const adherencePct = sessionsPlanned == null || sessionsPlanned === 0
    ? null
    : Math.min(100, Math.round((inWindow.length / sessionsPlanned) * 100));

  const durations = inWindow.map(sessionDurationMs).filter((d): d is number => d != null);
  const avgSessionMinutes = durations.length > 0
    ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length / 60_000)
    : null;

  // ── Strength & progress: the multi-signal assessment across the block ──
  // Each lift is judged by the block's own goal (block.focus): e1RM trend,
  // volume-load trend, and PR events — not e1RM alone. The whole block is the
  // window (first vs last session inside it), with exercise-order freshness
  // discounting applied to the endpoints.
  // The block's own phases say which of its weeks were planned easy weeks:
  // the deload it ends on, the intro or recovery week it opened with. Those
  // sessions are lighter by prescription and are kept out of the endpoints —
  // judging first-session-to-deload-session reported every block that ended
  // as designed as "strength flat to down" and flagged most of it for
  // rotation.
  const phaseOf = blockPhaseResolver(block);
  const strength: ExerciseOutcome[] = [];
  let blockPRs = 0;
  for (const [exerciseId, points] of exercisePointSeries(snapshot, ofBlock, phaseOf)) {
    if (points.length < 2) continue;
    const hard = points.filter(p => !p.easy);
    // One way of doing the lift at a time: the one the block trained most. A
    // plan can move a lift to one arm halfway, and 80 lbs with both next to 45
    // with one says nothing about strength.
    const style = mostTrainedStyle(hard.length > 0 ? hard : points);
    const sameStyle = points.filter(p => (p.style ?? '') === style);
    const assessment = assessExercise(exerciseId, sameStyle, block.focus, undefined, Infinity);
    const judged = (hard.length > 0 ? hard : points).filter(p => (p.style ?? '') === style);
    const first = judged[0];
    const end = judged[judged.length - 1];
    const prCount = points.reduce((n, p) => n + (p.weightPR ? 1 : 0) + (p.repPR ? 1 : 0), 0);
    blockPRs += prCount;
    strength.push({
      exerciseId,
      name: getExerciseName(exerciseId),
      startE1rm: Math.round(first.bestE1rm),
      endE1rm: Math.round(end.bestE1rm),
      changePct: assessment.e1rmChangePct ?? assessment.volumeChangePct ?? 0,
      sessions: points.length,
      status: assessment.status,
      volumeChangePct: assessment.volumeChangePct,
      prCount,
    });
  }
  strength.sort((a, b) => b.changePct - a.changePct);

  // ── Volume: weekly hard-set rate per muscle across the block ──
  const totals = muscleSetTotals(snapshot, include).totals;
  const muscles: MuscleOutcome[] = [...totals]
    .map(([muscle, sets]) => {
      const weeklySets = Math.round((sets / weeks) * 2) / 2;
      const status: MuscleOutcome['status'] =
        weeklySets < band.low ? 'low' : weeklySets > band.high ? 'high' : 'optimal';
      return { muscle, weeklySets, status };
    })
    .sort((a, b) => b.weeklySets - a.weeklySets);

  // ── Carryover signals for the next planning cycle ──
  // Verdicts come from the multi-signal status: progressing lifts earned their
  // spot; stalled/declining ones are rotation candidates. Steady lifts (small
  // gains, recent PRs) are neither — no reason to reward or rotate them.
  const trended = strength.filter(s => s.sessions >= MIN_SESSIONS_FOR_TREND);
  const keepExerciseIds = trended.filter(s => s.status === 'progressing').map(s => s.exerciseId);
  const reviewExerciseIds = trended
    .filter(s => s.status === 'stalled' || s.status === 'declining')
    .map(s => s.exerciseId);

  // Under-target only counts for muscles the block actually programmed —
  // an untrained muscle isn't a lagging one, it's out of scope.
  const programMuscles = new Set<MuscleGroup>();
  for (const day of block.program) {
    for (const ex of day.exercises) {
      const m = primaryMuscleFor(ex.id);
      if (m) programMuscles.add(m);
    }
  }
  const underMuscles = muscles
    .filter(m => m.status === 'low' && programMuscles.has(m.muscle))
    .map(m => m.muscle);
  const overMuscles = muscles.filter(m => m.status === 'high').map(m => m.muscle);

  const summary = buildSummary({
    band,
    block, sessions: inWindow.length, sessionsPlanned, adherencePct,
    strength: trended, muscles, underMuscles, keepCount: keepExerciseIds.length,
    reviewNames: trended
      .filter(s => s.status === 'stalled' || s.status === 'declining')
      .map(s => s.name),
    blockPRs,
    addsVolume: block.focus !== 'sport-support',
  });

  return {
    blockId: block.id,
    from,
    to,
    sessionsCompleted: inWindow.length,
    sessionsPlanned,
    adherencePct,
    avgSessionMinutes,
    strength,
    muscles,
    summary,
    carryover: { keepExerciseIds, reviewExerciseIds, underMuscles, overMuscles },
  };
}

function buildSummary(args: {
  block: TrainingBlock;
  sessions: number;
  sessionsPlanned: number | null;
  adherencePct: number | null;
  strength: ExerciseOutcome[];
  muscles: MuscleOutcome[];
  underMuscles: MuscleGroup[];
  keepCount: number;
  reviewNames: string[];
  blockPRs: number;
  band: VolumeTarget;
  /** whether the next planner run may add sets (never on sport-support) */
  addsVolume: boolean;
}): string[] {
  const { sessions, sessionsPlanned, adherencePct, strength, muscles, underMuscles, reviewNames, blockPRs, band, addsVolume } = args;
  const out: string[] = [];

  if (sessions === 0) {
    out.push('No workouts were logged during this block, so there\'s nothing to evaluate — the next plan starts from your earlier history.');
    return out;
  }

  // Adherence
  if (adherencePct == null) {
    out.push(`You logged ${sessions} workout${sessions === 1 ? '' : 's'} across this block.`);
  } else if (adherencePct >= 90) {
    out.push(`Adherence was excellent — ${sessions} of ${sessionsPlanned} planned sessions. Consistency like this is doing more for you than any programming tweak could.`);
  } else if (adherencePct >= 70) {
    out.push(`Adherence was solid — ${sessions} of ${sessionsPlanned} planned sessions. A few misses don't dent a block; keep the streak going.`);
  } else {
    out.push(`Adherence was the limiter — ${sessions} of ${sessionsPlanned} planned sessions. Before changing the program, it's worth asking whether the schedule fits your life; the best plan is the one that happens.`);
  }

  // Strength & PRs — the multi-signal read, not just e1RM
  if (strength.length > 0) {
    const avg = strength.reduce((s, x) => s + x.changePct, 0) / strength.length;
    const best = strength[0];
    const decliners = strength.filter(s => s.status === 'declining');
    const prLine = blockPRs > 0 ? ` You set ${blockPRs} PR${blockPRs === 1 ? '' : 's'} (weight and rep records) along the way.` : '';
    const progressing = strength.filter(s => s.status === 'progressing').length;
    const signed = `${avg >= 0 ? '+' : ''}${avg.toFixed(1)}%`;
    // The sentence has to agree with its own number: "inched forward" next to
    // a minus sign, or "flat to down" next to 98 PRs, reads as a broken coach.
    if (avg >= 3) {
      out.push(`Strength moved the right way: estimated 1RMs averaged ${signed} across ${strength.length} tracked lifts, led by ${best.name} at +${best.changePct.toFixed(1)}%.${prLine}`);
    } else if (avg > 0) {
      out.push(`Strength inched forward — ${signed} on average across ${strength.length} tracked lifts, with ${progressing} of them progressing.${prLine} Slow blocks happen; volume quality and sleep are the usual levers.`);
    } else if (avg > -3) {
      out.push(progressing > strength.length / 2
        ? `Strength held: ${progressing} of ${strength.length} tracked lifts progressed on reps or volume while estimated 1RMs stayed level (${signed} on average).${prLine}`
        : `Strength held level (${signed} average across ${strength.length} lifts).${prLine} Holding through a block is a base to build on, not a setback.`);
    } else {
      out.push(`Strength moved back (${signed} average across ${strength.length} lifts) — a sign of accumulated fatigue or life stress. The next block opens easier on purpose.`);
    }
    if (decliners.length > 0 && avg >= 3) {
      out.push(`Not everything cooperated: ${decliners.map(d => d.name).slice(0, 3).join(', ')} lost ground and ${decliners.length === 1 ? 'is' : 'are'} flagged for rotation.`);
    }
  }

  // Volume
  const optimal = muscles.filter(m => m.status === 'optimal').length;
  if (muscles.length > 0) {
    let volumeLine = `${optimal} of ${muscles.length} trained muscles landed in the ${band.low}–${band.high} weekly-set band.`;
    if (underMuscles.length > 0) {
      volumeLine += addsVolume
        ? ` ${underMuscles.slice(0, 3).join(', ')} came in under target — the next block adds a set there.`
        : ` ${underMuscles.slice(0, 3).join(', ')} came in under target, which is fine on a sport-support dose — the sport has the prior claim on that recovery.`;
    }
    out.push(volumeLine);
  }

  // Rotation
  if (reviewNames.length > 0) {
    out.push(`Up for rotation next block: ${reviewNames.slice(0, 3).join(', ')} — stalled lifts respond to a movement change better than to stubbornness.`);
  }

  return out;
}
