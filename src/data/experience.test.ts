import { describe, it, expect, beforeEach } from 'vitest';
import { buildSnapshot } from './analytics';
import type { Session, SetLog } from '../db/database';
import { difficultyFor, prerequisitesFor } from './exercises';
import { inferExperience, experienceSuggestion, experienceSuggestionText, trainedFor } from './experience';
import { defaultTrainingProfile } from './plan';
import type { Goal, TrainingBlock, TrainingPlan, TrainingProfile } from './plan';
import type { SideProgram } from './sidePrograms';

beforeEach(() => localStorage.clear());

const DAY = 86_400_000;
const NOW = new Date('2026-07-01T12:00:00').getTime();

// Build a snapshot of `n` sessions, `weeksBack` spread, each logging the given
// exercise ids with real load.
function history(entries: { exerciseId: string; sessions: number }[], weeksBack: number, dayId = 1): ReturnType<typeof buildSnapshot> {
  const sessions: Session[] = [];
  const setLogs: SetLog[] = [];
  const total = Math.max(...entries.map(e => e.sessions));
  let sid = 1, lid = 1;
  for (let i = 0; i < total; i++) {
    // spread sessions evenly across the window, oldest first
    const completedAt = NOW - weeksBack * 7 * DAY + Math.round((i / Math.max(1, total - 1)) * weeksBack * 7 * DAY);
    const id = sid++;
    sessions.push({ id, dayId, weekNumber: 1, startedAt: completedAt - 3_600_000, completedAt });
    for (const e of entries) {
      if (i < e.sessions) {
        for (let s = 1; s <= 3; s++) setLogs.push({ id: lid++, sessionId: id, exerciseId: e.exerciseId, setNumber: s, weight: 135, reps: 8, order: 0 });
      }
    }
  }
  return buildSnapshot(sessions, setLogs);
}

function profile(overrides: Partial<TrainingProfile> = {}): TrainingProfile {
  return { ...defaultTrainingProfile(), ...overrides };
}

describe('difficulty catalog', () => {
  it('tags machines/cables as beginner and skill-heavy barbell lifts as advanced', () => {
    expect(difficultyFor('leg-press')).toBe('beginner');
    expect(difficultyFor('lat-pull-down')).toBe('beginner');
    expect(difficultyFor('conventional-deadlift')).toBe('advanced');
    expect(difficultyFor('barbell-back-squat')).toBe('advanced');
    // unlisted compound defaults to intermediate
    expect(difficultyFor('incline-dumbbell-press')).toBe('intermediate');
  });

  it('exposes prerequisites for advanced lifts and resolves timestamped ids', () => {
    expect(prerequisitesFor('conventional-deadlift')).toContain('romanian-deadlifts');
    expect(difficultyFor('barbell-back-squat-1782325116469')).toBe('advanced');
  });
});

describe('inferExperience', () => {
  it('returns beginner with no history', () => {
    expect(inferExperience(buildSnapshot([], []), NOW).level).toBe('beginner');
  });

  it('stays beginner for a handful of light machine sessions', () => {
    const snap = history([{ exerciseId: 'leg-press', sessions: 5 }], 3);
    expect(inferExperience(snap, NOW).level).toBe('beginner');
  });

  it('stays beginner through a first quarter, whatever the lifts are tagged', () => {
    // Ten weeks of hip thrusts and dumbbell pressing used to read as
    // intermediate ("consistently training compound lifts"). Training age
    // gates it now: a newcomer is a newcomer for about six months.
    const snap = history([
      { exerciseId: 'dumbbell-bench-press', sessions: 14 },
      { exerciseId: 'hip-thrusts', sessions: 14 },
    ], 10);
    expect(inferExperience(snap, NOW).level).toBe('beginner');
  });

  it('reaches intermediate after about six months of consistent training', () => {
    const snap = history([{ exerciseId: 'dumbbell-bench-press', sessions: 44 }], 28);
    expect(inferExperience(snap, NOW).level).toBe('intermediate');
  });

  it('does not call a ten-week squatter and deadlifter advanced', () => {
    const snap = history([
      { exerciseId: 'conventional-deadlift', sessions: 12 },
      { exerciseId: 'barbell-back-squat', sessions: 12 },
      { exerciseId: 'dumbbell-bench-press', sessions: 12 },
    ], 10);
    expect(inferExperience(snap, NOW).level).toBe('beginner');
  });

  it('reaches advanced after a year-plus of consistently handling advanced lifts', () => {
    const snap = history([
      { exerciseId: 'conventional-deadlift', sessions: 100 },
      { exerciseId: 'barbell-back-squat', sessions: 100 },
      { exerciseId: 'good-mornings', sessions: 100 },
    ], 80);
    const inf = inferExperience(snap, NOW);
    expect(inf.masteredAdvanced).toBeGreaterThanOrEqual(3);
    expect(inf.level).toBe('advanced');
  });

  it('counts only catalog-classified lifts as evidence (a custom exercise is not a compound lift)', () => {
    const snap = history([{ exerciseId: 'my-weird-band-thing-1782000000000', sessions: 40 }], 28);
    const inf = inferExperience(snap, NOW);
    expect(inf.masteredAdvanced).toBe(0);
  });
});

// A plan whose one block covers `weeksBack` weeks ago to now
function planFor(goal: Goal, weeksBack: number, block: Partial<TrainingBlock> = {}): TrainingPlan {
  const start = new Date(NOW - weeksBack * 7 * DAY);
  const startDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  return {
    id: goal, goal, origin: 'planned', status: 'active', createdAt: 0,
    blocks: [{
      id: `${goal}-1`, name: goal, focus: goal, startDate, phases: Array(weeksBack + 1).fill('accumulation'),
      program: [], intent: '', progression: '', status: 'active', activatedAt: 0, ...block,
    }],
  };
}

// A program that runs beside the main one, with one day
const SIDE_DAY = 1_780_000_000_000;
function sideFor(goal: Goal, patch: Partial<SideProgram> = {}): SideProgram {
  return {
    id: `side-${goal}`, name: goal, goal, equipment: 'full-gym', status: 'active', createdAt: 0, updatedAt: 0,
    days: [{ id: SIDE_DAY, label: 'Day 1', muscleGroups: '', exercises: [] }], ...patch,
  };
}

describe('the level-up nudge', () => {
  const sixMonths = history([{ exerciseId: 'dumbbell-bench-press', sessions: 44 }], 28);

  it('offers the next level once the training done for this goal has earned it', () => {
    const s = experienceSuggestion(profile(), sixMonths, ['hypertrophy'], { plans: [planFor('hypertrophy', 28)] }, NOW);
    expect(s?.goal).toBe('hypertrophy');
    expect(s?.from).toBe('beginner');
    expect(s?.to).toBe('intermediate');
  });

  it('stays quiet when the answer for this goal already matches the log', () => {
    const p = profile({ experienceByGoal: { hypertrophy: 'intermediate' } });
    expect(experienceSuggestion(p, sixMonths, ['hypertrophy'], { plans: [planFor('hypertrophy', 28)] }, NOW)).toBeNull();
  });

  it('never argues with a strength answer using muscle-building sessions', () => {
    const p = profile({ experienceByGoal: { hypertrophy: 'intermediate', strength: 'beginner' } });
    expect(experienceSuggestion(p, sixMonths, ['strength'], { plans: [planFor('hypertrophy', 28)] }, NOW)).toBeNull();
  });

  it('has nothing to suggest without a goal or a log', () => {
    expect(experienceSuggestion(profile(), sixMonths, [], { plans: [] }, NOW)).toBeNull();
    expect(experienceSuggestion(profile(), null, ['strength'], { plans: [] }, NOW)).toBeNull();
  });

  it('raises the second program’s level from its own workouts, and leaves the main goal out of it', () => {
    const p = profile({ experienceByGoal: { strength: 'advanced', athletic: 'beginner' } });
    const programs = { plans: [planFor('strength', 28)], sidePrograms: [sideFor('athletic')] };
    const beside = history([{ exerciseId: 'goblet-squat', sessions: 44 }], 28, SIDE_DAY);
    const s = experienceSuggestion(p, beside, ['strength', 'athletic'], programs, NOW);
    expect(s).toMatchObject({ goal: 'athletic', from: 'beginner', to: 'intermediate' });
    expect(experienceSuggestionText(s!)).toContain('Update your level for Functional Strength from Beginner to Intermediate?');
  });
});

describe('trainedFor', () => {
  const log = history([{ exerciseId: 'leg-press', sessions: 20 }], 10);

  it('counts every session where any lifting answers the question', () => {
    expect(trainedFor(log, 'general', { plans: [] }).sessions).toHaveLength(20);
    expect(trainedFor(log, 'fat-loss', { plans: [planFor('strength', 10)] }).sessions).toHaveLength(20);
  });

  it('counts only the sessions inside that goal’s own blocks', () => {
    const programs = { plans: [planFor('strength', 10), planFor('hypertrophy', 4)] };
    const strength = trainedFor(log, 'strength', programs).sessions.length;
    const muscle = trainedFor(log, 'hypertrophy', programs).sessions.length;
    expect(strength).toBeGreaterThan(0);
    expect(muscle).toBeGreaterThan(0);
    expect(strength + muscle).toBe(20);
    expect(trainedFor(log, 'sport-support', programs).sessions).toHaveLength(0);
    expect(trainedFor(log, 'athletic', programs).sessions).toHaveLength(0);
  });

  it('ignores a block that only wraps the training from before the first plan', () => {
    expect(trainedFor(log, 'strength', { plans: [planFor('strength', 10, { openEnded: true, phases: [] })] }).sessions).toHaveLength(0);
  });

  it('counts a workout from a second program for its own goal, never for the block it was logged during', () => {
    const beside = history([{ exerciseId: 'goblet-squat', sessions: 20 }], 10, SIDE_DAY);
    const programs = { plans: [planFor('strength', 10)], sidePrograms: [sideFor('athletic')] };
    expect(trainedFor(beside, 'strength', programs).sessions).toHaveLength(0);
    expect(trainedFor(beside, 'athletic', programs).sessions).toHaveLength(20);
    // Still true once it is stopped and the day itself is gone
    const gone = sideFor('athletic', { status: 'removed', days: [], pastDays: [{ id: SIDE_DAY, label: 'Day 1' }] });
    expect(trainedFor(beside, 'athletic', { ...programs, sidePrograms: [gone] }).sessions).toHaveLength(20);
  });
});
