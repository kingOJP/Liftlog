// Experience inference: what the log says about an athlete's level.
//
// The wizard asks for a level every time a plan is made, about the goal being
// planned (EXPERIENCE_QUESTIONS), and every engine trains the athlete at that
// answer (experienceFor). The log only drives the Journey's "level up" nudge and
// a hint on the question itself: it never changes the level until the athlete
// accepts, and never suggests a lower one.
//
// Being advanced at one style of lifting doesn't make somebody advanced at
// another, so only the training done for a goal counts toward its level.
//
// Pure functions of a TrainingSnapshot, like every other engine in data/.

import type { TrainingSnapshot } from './analytics';
import { sessionTimestamp } from './analytics';
import { exercisePointSeries } from './progress';
import { difficultyFor, hasCatalogDifficulty } from './exercises';
import { DIFFICULTY_RANK } from './exercises';
import type { ExperienceLevel, Goal, TrainingProfile } from './plan';
import { blockResolverFor, experienceFor, experienceLabel, goalLabel } from './plan';
import type { PlanState } from './planDoc';
import { dayIdsOf, isSideDay } from './sidePrograms';

const WEEK_MS = 7 * 86_400_000;

// A lift counts as "consistently trained" once it has this many sessions —
// enough that the athlete clearly owns the movement, not just tried it once.
const CONSISTENT_SESSIONS = 3;

export interface ExperienceInference {
  level: ExperienceLevel;
  sessions: number;
  weeks: number;
  /** advanced-tier lifts trained in >= CONSISTENT_SESSIONS sessions */
  masteredAdvanced: number;
  rationale: string;
}

// Goals whose question is about lifting of any kind, so the whole log answers it.
const ANY_LIFTING: Goal[] = ['fat-loss', 'general'];

/** The programs a goal has been trained in: its blocks, and any that ran beside them. */
export type TrainedPrograms = Pick<PlanState, 'plans' | 'sidePrograms'>;

/**
 * The part of the log that speaks to a goal: the sessions done in that goal's
 * own programs. A workout from a program beside the main one counts for that
 * program's goal and never for the block it was logged during. Training from
 * before the first plan was never tied to a goal, so it only counts where any
 * lifting does.
 */
export function trainedFor(snapshot: TrainingSnapshot, goal: Goal, programs: TrainedPrograms): TrainingSnapshot {
  if (ANY_LIFTING.includes(goal)) return snapshot;
  const blockOf = blockResolverFor(programs.plans);
  const sideDays = new Set((programs.sidePrograms ?? []).filter(p => p.goal === goal).flatMap(p => [...dayIdsOf(p)]));
  return {
    ...snapshot,
    sessions: snapshot.sessions.filter(s => {
      if (isSideDay(s.dayId)) return sideDays.has(s.dayId);
      const block = blockOf(sessionTimestamp(s));
      return block != null && !block.openEnded && block.focus === goal;
    }),
  };
}

export function inferExperience(snapshot: TrainingSnapshot, now = Date.now()): ExperienceInference {
  const sessions = snapshot.sessions.length;
  if (sessions === 0) {
    return { level: 'beginner', sessions: 0, weeks: 0, masteredAdvanced: 0, rationale: 'No training logged yet.' };
  }

  const timestamps = snapshot.sessions.map(sessionTimestamp);
  const weeks = Math.max(1, Math.round((now - Math.min(...timestamps)) / WEEK_MS));

  // Per-exercise session counts → consistency by difficulty tier. Only ids the
  // catalog has classified count: a custom exercise defaults to intermediate
  // for selection, but that default is not evidence about the athlete.
  let masteredAdvanced = 0;
  for (const [id, points] of exercisePointSeries(snapshot)) {
    if (points.length < CONSISTENT_SESSIONS || !hasCatalogDifficulty(id)) continue;
    if (DIFFICULTY_RANK[difficultyFor(id)] >= DIFFICULTY_RANK.advanced) masteredAdvanced++;
  }

  // Training AGE is the gate, with session counts as the consistency check.
  // "Intermediate" means roughly six months of consistent training and
  // "advanced" a year and a half — anyone who squats and deadlifts for ten
  // weeks is not advanced, and a true newcomer is not intermediate in week 4
  // because hip thrusts carry an intermediate tag.
  let level: ExperienceLevel = 'beginner';
  let rationale = 'Still building a base — early days.';

  if (weeks >= INTERMEDIATE_WEEKS && sessions >= INTERMEDIATE_SESSIONS) {
    level = 'intermediate';
    rationale = `You've trained consistently for ${Math.round(weeks / 4.33)} months across ${sessions} sessions — that's intermediate territory.`;
  }

  if (
    (weeks >= ADVANCED_WEEKS && sessions >= ADVANCED_SESSIONS) ||
    (masteredAdvanced >= 3 && weeks >= ADVANCED_MASTERY_WEEKS && sessions >= ADVANCED_MASTERY_SESSIONS)
  ) {
    level = 'advanced';
    rationale = masteredAdvanced >= 3
      ? `You've been consistently handling ${masteredAdvanced} advanced lifts across ${Math.round(weeks / 4.33)} months and ${sessions} sessions — an advanced training history.`
      : `${Math.round(weeks / 52)} year${weeks >= 104 ? 's' : ''} of training and ${sessions} logged sessions — an advanced base.`;
  }

  return { level, sessions, weeks, masteredAdvanced, rationale };
}

// Gates for the inference. Months, not sessions, are what the literature keys
// progression rate to; the session counts stop a sparse year from counting.
export const INTERMEDIATE_WEEKS = 26;
export const INTERMEDIATE_SESSIONS = 40;
export const ADVANCED_WEEKS = 78;
export const ADVANCED_SESSIONS = 120;
const ADVANCED_MASTERY_WEEKS = 52;
const ADVANCED_MASTERY_SESSIONS = 80;

export interface ExperienceSuggestion {
  goal: Goal;
  from: ExperienceLevel;
  to: ExperienceLevel;
  rationale: string;
}

/**
 * A prompt to raise the level for a goal being trained, when the training done
 * for it has clearly outgrown the answer. Null when the answers already match
 * (or exceed) what the history shows, or when no goal is being trained. The
 * first of `goals` that has one wins (planStore.getTrainedGoals: main program first).
 */
export function experienceSuggestion(
  profile: TrainingProfile,
  snapshot: TrainingSnapshot | null,
  goals: Goal[],
  programs: TrainedPrograms,
  now = Date.now(),
): ExperienceSuggestion | null {
  if (!snapshot) return null;
  for (const goal of goals) {
    const from = experienceFor(profile, goal);
    const inference = inferExperience(trainedFor(snapshot, goal, programs), now);
    if (DIFFICULTY_RANK[inference.level] > DIFFICULTY_RANK[from]) {
      return { goal, from, to: inference.level, rationale: inference.rationale };
    }
  }
  return null;
}

export function experienceSuggestionText(s: ExperienceSuggestion): string {
  return `${s.rationale} Update your level for ${goalLabel(s.goal)} from ${experienceLabel(s.from)} to ${experienceLabel(s.to)}?`;
}
