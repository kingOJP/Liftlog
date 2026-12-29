import { beforeEach, describe, expect, it } from 'vitest';
import { fitsGear } from './gear';
import type { Gear } from './gear';
import { EXERCISES, EXERCISE_MAP } from './exercises';
import { suggestReplacements } from './substitution';
import { computeProgramPlan, MIN_SESSIONS_TO_ADAPT } from './coach';
import { buildSnapshot } from './analytics';
import { activateProposal, getGear, saveTrainingProfile } from './planStore';
import { buildPlanProposal } from './planner';
import { defaultTrainingProfile } from './plan';
import type { WorkoutDay } from './program';
import type { Session, SetLog } from '../db/database';

beforeEach(() => localStorage.clear());

const NOW = new Date('2026-07-01T12:00:00').getTime();
const DAY = 86_400_000;
const fits = (gear: Gear) => EXERCISES.filter(e => fitsGear(e, gear));
const day = (...ids: string[]): WorkoutDay => ({
  id: 1, label: 'Day 1', muscleGroups: '',
  exercises: ids.map(id => ({ id, name: EXERCISE_MAP.get(id)!.name, sets: 3, repLow: 8, repHigh: 12 })),
});

describe('fitsGear', () => {
  it('limits nothing in a full gym, or when nobody said', () => {
    expect(fits({})).toEqual(EXERCISES);
    expect(fits({ access: 'full-gym' })).toEqual(EXERCISES);
    expect(fitsGear(EXERCISE_MAP.get('leg-press')!, null)).toBe(true);
  });

  it('lets minimal equipment have the odd dumbbell, but not on a bodyweight plan', () => {
    expect(fits({ access: 'minimal' }).some(e => e.weightType === 'Dumbbell')).toBe(true);
    for (const access of ['minimal', 'full-gym'] as const) {
      expect(new Set(fits({ access, only: 'bodyweight' }).map(e => e.weightType))).toEqual(new Set(['Bodyweight', 'Resistance Band']));
    }
  });

  it('leaves a bodyweight athlete something to row', () => {
    expect(fits({ access: 'minimal', only: 'bodyweight' }).filter(e => e.workoutType === 'Row').map(e => e.id)).toContain('inverted-row');
  });

  it('keeps a dumbbell plan off the racks and machines around it', () => {
    for (const e of fits({ access: 'full-gym', only: 'dumbbells' })) {
      expect(['Dumbbell', 'Bodyweight'], e.id).toContain(e.weightType);
      expect(['Bench', 'None'], e.id).toContain(e.equipment);
    }
  });

  it('keeps a kettlebell plan to kettlebells, and to the dumbbells that can replace them', () => {
    const inGym = fits({ access: 'full-gym', only: 'kettlebells' });
    expect(new Set(inGym.map(e => e.weightType))).toEqual(new Set(['Kettlebell', 'Dumbbell', 'Bodyweight', 'Resistance Band']));
    for (const e of inGym) expect(['Squat Rack', 'Machine', 'Cable Machine', 'Smith Machine'], e.id).not.toContain(e.equipment);
    // Someone who said they only have dumbbells still gets no kettlebells
    expect(fits({ access: 'dumbbells-only', only: 'kettlebells' }).map(e => e.weightType)).not.toContain('Kettlebell');
  });

  it('does not assume an unclassified exercise needs nothing', () => {
    expect(fitsGear({ weightType: null, equipment: null }, { only: 'bodyweight' })).toBe(false);
    expect(fitsGear({ weightType: null, equipment: null }, { access: 'minimal' })).toBe(true);
  });
});

describe('the coach stays inside it', () => {
  it('replaces a bodyweight row with something a bodyweight athlete can do', () => {
    const d = day('inverted-row', 'push-ups');
    const picks = (gear?: Gear) => suggestReplacements(d.exercises[0], d, null, 20, NOW, 'general', { gear }).map(s => s.exercise);
    expect(picks().some(p => p.weightType === 'Dumbbell')).toBe(true);
    for (const p of picks({ access: 'minimal', only: 'bodyweight' })) expect(['Bodyweight', 'Resistance Band']).toContain(p.weightType);
  });

  it('never tells someone at home to add a machine', () => {
    // Every slot is already at its most sets, so the only answer left is another exercise
    const d = day('inverted-row', 'push-ups');
    for (const e of d.exercises) e.sets = 5;
    const sessions: Session[] = []; const logs: SetLog[] = [];
    for (let i = 0; i < MIN_SESSIONS_TO_ADAPT; i++) {
      const at = NOW - i * 3 * DAY;
      sessions.push({ id: i + 1, dayId: 1, weekNumber: 1, startedAt: at - 3_600_000, completedAt: at });
      d.exercises.forEach((e, n) => logs.push({ id: i * 10 + n, sessionId: i + 1, exerciseId: e.id, setNumber: 1, weight: 0, reps: 10 }));
    }
    const added = (gear: Gear | null) => computeProgramPlan([d], buildSnapshot(sessions, logs), NOW, null, 'general', null, 'intermediate', [], false, gear)
      .suggestions.map(s => EXERCISES.find(e => s.includes(`adding ${e.name} to`))!);
    expect(added(null).some(e => e.weightType && !['Bodyweight', 'Resistance Band'].includes(e.weightType))).toBe(true);
    const home: Gear = { access: 'minimal', only: 'bodyweight' };
    expect(added(home).length).toBeGreaterThan(0);
    for (const e of added(home)) expect(fitsGear(e, home), e.id).toBe(true);
  });

  it('reads the equipment from the profile and the limit from the running plan', () => {
    expect(getGear()).toEqual({ access: 'full-gym' });
    saveTrainingProfile({ ...defaultTrainingProfile(), equipment: 'minimal' });
    expect(getGear()).toEqual({ access: 'minimal' });
    activateProposal(buildPlanProposal({
      goal: 'hypertrophy', daysPerWeek: 3, weeks: 8, includeDeload: true, openWithRecovery: false, startDate: '2026-06-29',
      notes: '', experience: 'beginner', equipmentAccess: 'minimal', templateId: 'bodyweight-full-body',
    }, [], null, null), null, NOW);
    expect(getGear()).toEqual({ access: 'minimal', only: 'bodyweight' });
  });
});
