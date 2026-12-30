// Coaching insights — the concise dashboard the Coach surfaces.
//
// Instead of a stream of notifications, computeCoaching() produces:
//   - highlights:     up to 3 positive trends worth reinforcing (PRs, climbing
//                     lifts, rising volume, consistency)
//   - opportunities:  up to 3 diagnostic insights with the biggest expected
//                     payoff (strength declines, plateaus, recovery risk,
//                     structural program gaps)
//   - plan:           the adaptive programming plan (coach.ts). Under-trained
//                     muscles are no longer "notified" — the planner
//                     redistributes volume across future workouts instead, and
//                     the plan's changes carry their own plain-language reasons.

import type { Session } from '../db/database';
import type { MuscleGroup } from './taxonomy';
import type { Goal, PhaseKind, PhaseResolver, ExperienceLevel, CoachDecision } from './plan';
import { addWeeks, startOfWeek, weekStartLabel, dayInPhase } from './program';
import type { WorkoutDay } from './program';
import type { TrainingSnapshot } from './analytics';
import {
  setTonnage,
  SETS_TARGET_LOW,
  SETS_TARGET_HIGH,
  muscleSetTotals,
  primaryMuscleFor,
  sessionTimestamp,
  sessionWeekStart,
  volumeTargetFor,
} from './analytics';
import type { VolumeTarget } from './analytics';
import { assessSnapshot, MIN_TREND_SESSIONS } from './progress';
import type { ExerciseProgress } from './progress';
import type { Gear } from './gear';
import { computeProgramPlan } from './coach';
import type { ProgramPlan } from './coach';
import { sideDayLabel } from './sidePrograms';
import type { SideProgram } from './sidePrograms';

// Re-exported for existing consumers (MetricsView renders the target range)
export { SETS_TARGET_LOW, SETS_TARGET_HIGH };

// ── Tunables ──────────────────────────────────────────────────────────────────
const MAX_HIGHLIGHTS = 3;
const MAX_OPPORTUNITIES = 3;
const PR_RECENT_DAYS = 10;     // a PR is only a highlight while it's fresh
const VOLUME_UP_PCT = 5;       // week-over-week volume gain worth celebrating
const DAY_MS = 86_400_000;

// ── Types ─────────────────────────────────────────────────────────────────────

export type VolumeStatus = 'low' | 'optimal' | 'high';

export interface MuscleVolume {
  muscle: MuscleGroup;
  sets: number;           // fractional weekly sets (rounded to 0.5)
  status: VolumeStatus;
  inProgram: boolean;     // is this muscle a primary target of the current program?
}

export type InsightKind =
  | 'pr' | 'trend-up' | 'volume-up' | 'consistency'          // highlights
  | 'trend-down' | 'plateau' | 'volume-high' | 'program-gap'; // opportunities

export interface Insight {
  kind: InsightKind;
  priority: number;       // higher = surface first
  title: string;
  detail: string;
  /** the lift this insight is about, when it is about one — lets the UI open
   *  that lift's history from the row */
  exerciseId?: string;
  exerciseName?: string;
}

export interface NextDay {
  dayId: number;
  label: string;
  muscleGroups: string;
  lastTrained: number | null;   // ms timestamp, null if never
}

export interface Coaching {
  hasData: boolean;
  weekLabel: string;
  nextDay: NextDay | null;
  muscleVolume: MuscleVolume[];
  /** multi-signal per-exercise assessment (progress.ts), most-trained first */
  progress: ExerciseProgress[];
  highlights: Insight[];
  opportunities: Insight[];
  plan: ProgramPlan;
}

function volumeStatus(sets: number, band: VolumeTarget): VolumeStatus {
  if (sets < band.low) return 'low';
  if (sets > band.high) return 'high';
  return 'optimal';
}

// ── Main ─────────────────────────────────────────────────────────────────────

export function computeCoaching(
  program: WorkoutDay[],
  snapshot: TrainingSnapshot,
  now = Date.now(),
  phase: PhaseKind | null = null,
  goal: Goal = 'general',
  /** which planned phase governed each past session (planStore.getPhaseResolver) */
  phaseOf: PhaseResolver | null = null,
  /** the athlete's level — a beginner is judged against the beginner band */
  experience: ExperienceLevel | null = null,
  /** the user's answers to this block's coach adjustments */
  decisions: CoachDecision[] = [],
  /** a published plan's own rules are running this week (loading.rulesInForce) */
  rulesRun = false,
  /** what they can train with (planStore.getGear) */
  gear: Gear | null = null,
  /** programs running beside the main one: they share "Next up" and the insights, never the set planner */
  side: Array<Pick<SideProgram, 'name' | 'days'>> = [],
  /** their best level at any lifting goal (planStore.getLiftingExperience) */
  lifting?: ExperienceLevel,
): Coaching {
  const { sessions, setsBySession } = snapshot;
  const plan = computeProgramPlan(program, snapshot, now, phase, goal, phaseOf, experience, decisions, rulesRun, gear, lifting);
  const currentWeekStart = startOfWeek(now);
  // The weekly set band is a property of the goal and the athlete, not a
  // constant: a sport-support athlete measured against a hypertrophy dose
  // reads as permanently under-trained, and so does a beginner on a
  // beginner template.
  const band = volumeTargetFor(goal, experience);
  // Only the days this phase actually schedules can be "next up"
  const scheduled = program.filter(d => dayInPhase(d, phase));
  const nextDay = nextUp(
    [scheduled, ...side.map(p => p.days.map(d => ({ ...d, label: sideDayLabel(p, d.label) })))], sessions, currentWeekStart);

  const empty: Coaching = {
    hasData: false,
    weekLabel: '',
    nextDay,
    muscleVolume: [],
    progress: [],
    highlights: [],
    opportunities: [],
    plan,
  };
  if (sessions.length === 0 || setsBySession.size === 0) return empty;

  // Which week are we coaching? The current calendar week, else the latest with
  // data. Calendar weeks, not stored weekNumbers — see sessionWeekStart.
  const weeksWithData = [...new Set(sessions.map(sessionWeekStart))].sort((a, b) => b - a);
  const coachWeek = weeksWithData.includes(currentWeekStart) ? currentWeekStart : (weeksWithData[0] ?? currentWeekStart);
  const weekLabel = coachWeek === currentWeekStart ? 'This week' : `Week of ${weekStartLabel(coachWeek)}`;

  // ── Fractional set volume per muscle for the coaching week ──
  const volumeMap = muscleSetTotals(snapshot, s => sessionWeekStart(s) === coachWeek).totals;

  // Muscles the program directly targets
  const programMuscles = new Set<MuscleGroup>();
  for (const day of program) {
    for (const ex of day.exercises) {
      const m = primaryMuscleFor(ex.id);
      if (m) programMuscles.add(m);
    }
  }

  const muscleVolume: MuscleVolume[] = [...new Set([...volumeMap.keys(), ...programMuscles])]
    .map(muscle => {
      const sets = Math.round((volumeMap.get(muscle) ?? 0) * 2) / 2;
      return { muscle, sets, status: volumeStatus(sets, band), inProgram: programMuscles.has(muscle) };
    })
    .sort((a, b) => b.sets - a.sets);

  // ── Per-exercise progress: the multi-signal assessment (progress.ts) ──
  // e1RM trend + volume-load trend + weight/rep PRs, blended with
  // goal-dependent weights, with exercise-order freshness discounting.
  const assessments = assessSnapshot(snapshot, goal, () => true, phaseOf);
  const progress = [...assessments.values()]
    .sort((a, b) => b.totalSessions - a.totalSessions || a.name.localeCompare(b.name));

  const programExerciseIds = new Set(
    [...program, ...side.flatMap(p => p.days)].flatMap(d => d.exercises.map(e => e.id)));

  // ── Highlights: the strongest recent improvements ──
  const highlights: Insight[] = [];

  // Fresh personal records — weight PRs and rep PRs both count.
  for (const p of progress) {
    if (!programExerciseIds.has(p.exerciseId)) continue;
    const freshPRs = p.recentPRs.filter(pr => now - pr.ts <= PR_RECENT_DAYS * DAY_MS);
    if (freshPRs.length === 0) continue;
    highlights.push({
      kind: 'pr',
      priority: 100 + freshPRs.length,
      title: `New ${p.name} PR`,
      detail: `${freshPRs[0].label}${freshPRs.length > 1 ? ` — plus ${freshPRs.length - 1} more` : ''}. That's the progression working.`,
      exerciseId: p.exerciseId,
      exerciseName: p.name,
    });
  }

  // Progressing lifts — the composite says it's moving, the evidence says why
  for (const p of progress) {
    if (p.status !== 'progressing' || !programExerciseIds.has(p.exerciseId)) continue;
    highlights.push({
      kind: 'trend-up',
      priority: 80 + p.score * 20,
      title: `${p.name} is climbing`,
      detail: `${capitalize(p.evidence.slice(0, 2).join('; '))} — keep riding this progression.`,
      exerciseId: p.exerciseId,
      exerciseName: p.name,
    });
  }

  // Week-over-week volume gain
  const weekVolume = new Map<number, number>();
  for (const session of sessions) {
    let v = 0;
    for (const s of setsBySession.get(session.id!) ?? []) v += setTonnage(s);
    const w = sessionWeekStart(session);
    weekVolume.set(w, (weekVolume.get(w) ?? 0) + v);
  }
  const thisWeekVol = weekVolume.get(coachWeek) ?? 0;
  const lastWeekVol = weekVolume.get(addWeeks(coachWeek, -1)) ?? 0;
  if (lastWeekVol > 0 && thisWeekVol > lastWeekVol * (1 + VOLUME_UP_PCT / 100)) {
    const pct = Math.round(((thisWeekVol - lastWeekVol) / lastWeekVol) * 100);
    highlights.push({
      kind: 'volume-up',
      priority: 60,
      title: 'Training volume is rising',
      detail: `${weekLabel}'s total volume is up ${pct}% on last week — progressive overload in action.`,
    });
  }

  // Consistency: sessions in the trailing 7 days (never a highlight on an
  // empty program — "0 workouts in the last 7 days" is not praise)
  const recentCount = sessions.filter(s => now - sessionTimestamp(s) <= 7 * DAY_MS).length;
  if (recentCount > 0 && recentCount >= Math.min(program.length, 3)) {
    highlights.push({
      kind: 'consistency',
      priority: 50,
      title: `${recentCount} workouts in the last 7 days`,
      detail: 'Showing up is the biggest driver of long-term progress — this streak is doing more than any single set.',
    });
  }

  // ── Opportunities: the changes with the biggest expected payoff ──
  const opportunities: Insight[] = [];

  for (const p of progress) {
    if (!programExerciseIds.has(p.exerciseId) || p.totalSessions < MIN_TREND_SESSIONS) continue;
    if (p.status === 'declining') {
      opportunities.push({
        kind: 'trend-down',
        priority: 90 + Math.abs(p.score) * 20,
        title: `${p.name} is trending down`,
        detail: `${capitalize(p.evidence.slice(0, 2).join('; '))}. Prioritize recovery — sleep and food — and hold volume at target rather than pushing load.`,
        exerciseId: p.exerciseId,
        exerciseName: p.name,
      });
    } else if (p.status === 'stalled') {
      opportunities.push({
        kind: 'plateau',
        priority: 70,
        title: `${p.name} has stalled`,
        detail: `No weight or rep PRs and ${p.evidence.slice(0, 2).join(', ')} across your last ${p.sessions} sessions. If it doesn't move next session, the coach will recommend a deload — that's the plan working, not a setback.`,
        exerciseId: p.exerciseId,
        exerciseName: p.name,
      });
    }
  }

  for (const mv of muscleVolume) {
    if (mv.status === 'high' && mv.inProgram) {
      opportunities.push({
        kind: 'volume-high',
        priority: 60 + (mv.sets - band.high),
        title: `${mv.muscle} volume is running hot`,
        detail: `${formatSets(mv.sets)} weekly sets — past the ${band.high}-set ceiling, extra sets mostly cost recovery. The coach will trim volume here if it persists.`,
      });
    }
  }

  // Structural gaps the planner couldn't fix by redistributing sets
  for (const suggestion of plan.suggestions) {
    opportunities.push({
      kind: 'program-gap',
      priority: 65,
      title: 'Program gap',
      detail: suggestion,
    });
  }

  highlights.sort((a, b) => b.priority - a.priority);
  opportunities.sort((a, b) => b.priority - a.priority);

  return {
    hasData: true,
    weekLabel,
    nextDay,
    muscleVolume,
    progress,
    highlights: highlights.slice(0, MAX_HIGHLIGHTS),
    opportunities: opportunities.slice(0, MAX_OPPORTUNITIES),
    plan,
  };
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0].toUpperCase() + s.slice(1) : s;
}

// With programs side by side, the one furthest behind on its week goes next, and
// the main one on a tie. Two strength and two mobility days alternate; four and
// two come out strength, mobility, strength, strength, mobility, strength.
function nextUp(programs: WorkoutDay[][], completed: Session[], weekStart: number): NextDay | null {
  const doneThisWeek = new Set(completed.filter(s => sessionWeekStart(s) === weekStart).map(s => s.dayId));
  let next: WorkoutDay[] | null = null;
  let least = Infinity;
  for (const days of programs) {
    if (days.length === 0) continue;
    const share = days.filter(d => doneThisWeek.has(d.id)).length / days.length;
    if (share < least) { least = share; next = days; }
  }
  return next && nextDayFromProgram(next, completed);
}

// Suggest the next day in program order: the one after the most recently
// trained program day, wrapping around. Chronological cycling ("did Day 2 →
// next up is Day 3") beats ranking by time-since-trained, which could jump
// ahead to a later day just because its last session — maybe in a previous
// block — was older than the days actually up next.
function nextDayFromProgram(
  program: WorkoutDay[],
  completed: { dayId: number; completedAt?: number }[],
): NextDay | null {
  if (program.length === 0) return null;
  const lastByDay = new Map<number, number>();
  for (const s of completed) {
    const ts = s.completedAt ?? 0;
    if (ts > (lastByDay.get(s.dayId) ?? 0)) lastByDay.set(s.dayId, ts);
  }

  // Most recently trained day that still exists in the program (one-off
  // shared workouts and days removed by a re-plan don't advance the cycle)
  let latestIdx = -1;
  let latestTs = 0;
  program.forEach((d, i) => {
    const ts = lastByDay.get(d.id) ?? 0;
    if (ts > latestTs) { latestTs = ts; latestIdx = i; }
  });

  const day = latestIdx >= 0 ? program[(latestIdx + 1) % program.length] : program[0];
  return {
    dayId: day.id,
    label: day.label,
    muscleGroups: day.muscleGroups,
    lastTrained: lastByDay.get(day.id) ?? null,
  };
}

function formatSets(sets: number): string {
  return Number.isInteger(sets) ? `${sets}` : sets.toFixed(1);
}
