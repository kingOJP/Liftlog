import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import type { Session, SetLog } from '../db/database';
import { mergePlanDocs } from '../../worker/planMerge';
import { buildSnapshot, muscleSetTotals, headSetTotals } from './analytics';
import { computeCoaching } from './insights';
import { applyExerciseMerges, saveExerciseMerges } from './merges';
import type { Goal, TrainingBlock } from './plan';
import type { PlanState } from './planDoc';
import { getPlanState, savePlanState } from './planDoc';
import { getGear, mainProgramKind, planStateHasContent, restartBlocker } from './planStore';
import type { WorkoutDay } from './program';
import { deleteExerciseFromLibrary } from './programStore';
import { assessSnapshot, snapshotPositions } from './progress';
import { computeBlockRetrospective } from './retrospective';
import { exerciseHistory, programSnapshot } from './sessionHistory';
import {
  getRunningSidePrograms, getSidePrograms, isSideDay, lightDayIds, moveSideDay, namedSideDays, newSideDay,
  removeExerciseFromSidePrograms, removeSideDay, saveSideDay, sideProgramOf, startSideProgram, updateSideProgram,
} from './sidePrograms';

const DAY = 86_400_000;
const NOW = new Date('2026-12-30T12:00:00').getTime(); // a Wednesday
const MONDAY = new Date('2026-12-28T12:00:00').getTime();

const day = (id: number, exerciseIds = ['goblet-squat']): WorkoutDay => ({
  id, label: `Day ${id}`, muscleGroups: 'Hips',
  exercises: exerciseIds.map(e => ({ id: e, name: e, sets: 3, repLow: 8, repHigh: 12 })),
});

/** `sets` sets of one lift per session: [dayId, when, exercise, weight, reps] */
type Logged = [dayId: number, at: number, exerciseId: string, weight: number, reps: number];
function log(entries: Logged[], lightDays?: Set<number>) {
  const sessions: Session[] = entries.map(([dayId, at], i) => ({
    id: i + 1, dayId, weekNumber: 1, startedAt: at - 3_600_000, completedAt: at,
  }));
  const sets: SetLog[] = entries.flatMap(([, , exerciseId, weight, reps], i) =>
    [1, 2, 3].map(n => ({ id: i * 3 + n, sessionId: i + 1, exerciseId, setNumber: n, weight, reps, order: 0 })));
  return buildSnapshot(sessions, sets, lightDays);
}

beforeEach(() => localStorage.clear());

describe('starting a program beside the main one', () => {
  it('gives its days ids no main program day or one-off workout can have', () => {
    const p = startSideProgram({ name: 'Mobility', days: [day(1), day(2)] }, NOW)!;
    expect(p.days.map(d => d.id)).toEqual([NOW, NOW + 1]);
    expect(p.days.every(d => isSideDay(d.id))).toBe(true);
    expect([1, 7, -1, -2].some(isSideDay)).toBe(false);
  });

  it('never hands out a day id twice, even after the day is removed', () => {
    const p = startSideProgram({ name: 'Mobility', days: [day(1), day(2)] }, NOW)!;
    removeSideDay(p.id, NOW + 1, NOW);
    updateSideProgram(p.id, { status: 'stopped' }, NOW);
    const other = startSideProgram({ name: 'Rehab', days: [day(1)] }, NOW)!;
    expect(other.days[0].id).toBe(NOW + 2);
    expect(newSideDay(other, NOW).id).toBe(NOW + 3);
  });

  it('leaves the journey document\'s own clock alone', () => {
    savePlanState({ version: 1, plans: [], updatedAt: 5 });
    const p = startSideProgram({ name: 'Mobility' }, NOW)!;
    updateSideProgram(p.id, { name: 'Hips' }, NOW + 1);
    expect(getPlanState().updatedAt).toBe(5);
    expect(getSidePrograms()[0]).toMatchObject({ name: 'Hips', updatedAt: NOW + 1 });
    expect(planStateHasContent(getPlanState())).toBe(true);
  });
});

describe('two programs at most, and never two of the same kind', () => {
  const main = (goal: Goal, pending?: Goal) => savePlanState({
    version: 1, updatedAt: 1,
    plans: [{ id: 'p', goal, status: 'active', origin: 'planned', createdAt: 1, blocks: [] }],
    ...(pending ? { pendingActivation: { goal: pending, createdAt: 1, block: { startDate: '2027-01-04' } as TrainingBlock } } : {}),
  });

  it('refuses a third, and takes one again once the second is stopped', () => {
    const p = startSideProgram({ name: 'Mobility' }, NOW)!;
    expect(startSideProgram({ name: 'Arms' }, NOW)).toBeNull();
    expect(getSidePrograms()).toHaveLength(1);
    updateSideProgram(p.id, { status: 'stopped' });
    expect(startSideProgram({ name: 'Arms' }, NOW)).not.toBeNull();
    expect(restartBlocker(getSidePrograms()[0])).toMatch(/Stop Arms/);
  });

  it('counts the block waiting to start as the main program', () => {
    expect(mainProgramKind()).toBe('building'); // nothing planned: a program built by hand
    main('strength');
    expect(mainProgramKind()).toBe('building');
    main('strength', 'athletic');
    expect(mainProgramKind()).toBe('supporting');
  });

  it('won\'t restart a planned program next to a main one of its kind, but never rules out one built by hand', () => {
    main('hypertrophy');
    const planned = startSideProgram({ name: 'Moves', goal: 'athletic', equipment: 'full-gym' }, NOW)!;
    expect(restartBlocker(planned)).toBeNull();
    main('athletic');
    expect(restartBlocker(planned)).toMatch(/same kind/);
    expect(restartBlocker({ ...planned, equipment: undefined })).toBeNull();
  });
});

describe('editing one', () => {
  it('adds, edits, reorders and removes days', () => {
    const p = startSideProgram({ name: 'Mobility', days: [day(1)] }, NOW)!;
    const second = { ...newSideDay(p, NOW), exercises: day(1).exercises };
    saveSideDay(p.id, second);
    saveSideDay(p.id, { ...second, label: 'Shoulders' });
    moveSideDay(p.id, second.id, -1);
    expect(getSidePrograms()[0].days.map(d => d.label)).toEqual(['Shoulders', 'Day 1']);
    removeSideDay(p.id, second.id);
    expect(getSidePrograms()[0].days.map(d => d.label)).toEqual(['Day 1']);
  });

  it('does not pass for a newer copy when nothing changed', () => {
    const p = startSideProgram({ name: 'Mobility', days: [day(1)] }, NOW)!;
    moveSideDay(p.id, p.days[0].id, 1, NOW + 5);
    removeSideDay(p.id, 1, NOW + 6);
    expect(getSidePrograms()[0].updatedAt).toBe(NOW);
  });

  it('keeps the name of every day there has been, for history', () => {
    const p = startSideProgram({ name: 'Mobility', days: [day(1)] }, NOW)!;
    removeSideDay(p.id, NOW);
    updateSideProgram(p.id, { status: 'removed' });
    expect(getRunningSidePrograms()).toEqual([]);
    expect(namedSideDays().find(d => d.id === NOW)?.label).toBe('Mobility · Day 1');
    expect(sideProgramOf(NOW)?.id).toBe(p.id);
    expect(sideProgramOf(1)).toBeNull();
  });

  it('drops an exercise the user deletes, here or on another device', () => {
    const p = startSideProgram({ name: 'Mobility', days: [day(1, ['goblet-squat', 'plank'])] }, NOW)!;
    deleteExerciseFromLibrary('plank'); // only the tombstone arrived, as after a pull
    expect(getSidePrograms()[0].days[0].exercises.map(e => e.id)).toEqual(['goblet-squat']);
    removeExerciseFromSidePrograms('goblet-squat', NOW + 5);
    expect(getPlanState().sidePrograms![0]).toMatchObject({ id: p.id, updatedAt: NOW + 5 });
    expect(getSidePrograms()[0].days[0].exercises).toEqual([]);
  });

  it('follows an admin exercise merge', async () => {
    startSideProgram({ name: 'Mobility', days: [day(1, ['my-squat-1700000000000'])] }, NOW);
    saveExerciseMerges({ 'my-squat-1700000000000': 'goblet-squat' });
    expect(await applyExerciseMerges()).toBe(true);
    expect(getSidePrograms()[0].days[0].exercises[0].id).toBe('goblet-squat');
  });
});

describe('merging two devices\' copies', () => {
  const side = (id: string, updatedAt: number, name = id) => ({
    id, name, goal: 'general' as const, days: [], status: 'active' as const, createdAt: 1, updatedAt,
  });
  const doc = (updatedAt: number, sidePrograms?: PlanState['sidePrograms']): PlanState =>
    ({ version: 1, plans: [], updatedAt, ...(sidePrograms ? { sidePrograms } : {}) });

  it('takes the newer copy of each program and keeps the ones only one side has', () => {
    const { doc: merged, changed } = mergePlanDocs(
      doc(1, [side('a', 5, 'old'), side('b', 9, 'mine')]),
      doc(1, [side('a', 6, 'new'), side('b', 8, 'theirs'), side('c', 1)]));
    expect(changed).toBe(true);
    expect(merged.sidePrograms!.map(p => [p.id, p.name])).toEqual([['a', 'new'], ['b', 'mine'], ['c', 'c']]);
  });

  it('survives a newer document from an app version that has never heard of them', () => {
    const { doc: merged } = mergePlanDocs(doc(1, [side('a', 5)]), doc(100));
    expect(merged.updatedAt).toBe(100);
    expect(merged.sidePrograms).toHaveLength(1);
  });

  it('keeps a program\'s new name whichever way the rest goes, without outranking a newer block', () => {
    const named = (updatedAt: number, title?: string, titleAt?: number, status = 'active') => ({
      ...doc(updatedAt),
      plans: [{ id: 'p', goal: 'strength', status: 'active', origin: 'planned', createdAt: 1, blocks: [{ id: 'b', name: 'Block 1', status, ...(title != null ? { title, titleAt } : {}) }] }],
    } as unknown as PlanState);
    const block = (s: PlanState) => s.plans[0].blocks[0];
    // named offline, while another device finished the block
    const a = mergePlanDocs(named(100, undefined, undefined, 'completed'), named(5, 'Winter', 50));
    expect(a.changed).toBe(true);
    expect(block(a.doc)).toMatchObject({ title: 'Winter', titleAt: 50, status: 'completed' });
    expect(a.doc.updatedAt).toBe(100);
    // and the other way round, with a name that was cleared last
    const b = mergePlanDocs(named(5, '', 60), named(100, 'Winter', 50, 'completed'));
    expect(block(b.doc)).toMatchObject({ title: '', titleAt: 60, status: 'completed' });
    expect(mergePlanDocs(b.doc, a.doc).changed).toBe(false);
  });

  it('is settled once both sides agree', () => {
    expect(mergePlanDocs(doc(1, [side('a', 5)]), doc(1, [side('a', 5)])).changed).toBe(false);
  });

  it('skips a malformed entry instead of losing the document', () => {
    const { doc: merged } = mergePlanDocs(doc(1), doc(2, [null, { id: 7 }, side('a', 5)] as unknown as PlanState['sidePrograms']));
    expect(merged.sidePrograms!.map(p => p.id)).toEqual(['a']);
  });
});

describe('keeping the two programs out of each other\'s way', () => {
  const S = NOW; // a side day's id
  const block: TrainingBlock = {
    id: 'b', name: 'Block 1', focus: 'strength', startDate: '2026-12-07',
    phases: ['accumulation', 'accumulation', 'deload'], program: [day(1, ['barbell-back-squat'])],
    intent: '', progression: '', status: 'active', activatedAt: 1,
  };

  it('leaves light work out of weekly muscle volume, and only light work', () => {
    const p = startSideProgram({ name: 'Mobility', light: true, days: [day(1)] }, S)!;
    updateSideProgram(p.id, { status: 'stopped' }, S);
    startSideProgram({ name: 'Arms', days: [day(1)] }, S);
    expect([...lightDayIds()]).toEqual([p.days[0].id]);
    const entries: Logged[] = [[1, MONDAY, 'barbell-back-squat', 200, 5], [S, MONDAY + DAY, 'goblet-squat', 30, 15]];
    expect(muscleSetTotals(log(entries), () => true).totals.get('Quads')).toBe(6);
    expect(muscleSetTotals(log(entries, lightDayIds()), () => true).totals.get('Quads')).toBe(3);
    expect(headSetTotals(log(entries, lightDayIds()), () => true).unspecified.get('Quads') ?? 0).toBeLessThanOrEqual(3);
  });

  it('does not let mobility days pass for attending the block', () => {
    const start = new Date('2026-12-07T12:00:00').getTime();
    const snap = log([
      [1, start, 'barbell-back-squat', 200, 5],
      ...[1, 2, 8, 9].map((d): Logged => [S, start + d * DAY, 'goblet-squat', 30, 15]),
    ]);
    const retro = computeBlockRetrospective(block, snap, start + 13 * DAY);
    expect(retro.sessionsCompleted).toBe(1);
    expect(retro.adherencePct).toBe(50);
    expect(retro.strength.map(s => s.exerciseId)).not.toContain('goblet-squat');
  });

  it('does not treat a side workout in the block\'s deload week as an easy one', () => {
    const at = (d: number) => MONDAY - 21 * DAY + d * DAY;
    const snap = log([0, 7, 14].map((d, i): Logged => [S, at(d), 'goblet-squat', 30 + i * 5, 12]));
    const deload = () => 'deload' as const;
    expect(assessSnapshot(snap, 'general', () => true, deload).get('goblet-squat')!.weightPRs).toBeGreaterThan(0);
    const main = log([0, 7, 14].map((d, i): Logged => [1, at(d), 'goblet-squat', 30 + i * 5, 12]));
    expect(assessSnapshot(main, 'general', () => true, deload).get('goblet-squat')!.weightPRs).toBe(0);
  });

  it('judges a lift both programs train on the main one\'s sessions', () => {
    const entries = [0, 7, 14, 21].flatMap((d, i): Logged[] => [
      [1, MONDAY - 30 * DAY + d * DAY, 'goblet-squat', 60 + i * 5, 8],
      [S, MONDAY - 28 * DAY + d * DAY, 'goblet-squat', 25, 12],
    ]);
    const both = assessSnapshot(log(entries), 'strength').get('goblet-squat')!;
    const mainOnly = assessSnapshot(log(entries.filter(e => e[0] === 1)), 'strength').get('goblet-squat')!;
    expect(both.status).toBe('progressing');
    expect(both.e1rmChangePct).toBe(mainOnly.e1rmChangePct);
  });

  it('prescribes each program from its own sessions, and a first session from the whole log', () => {
    const snap = log([
      [S, MONDAY + DAY, 'goblet-squat', 25, 15],
      [1, MONDAY, 'goblet-squat', 70, 8],
      [1, MONDAY - DAY, 'barbell-back-squat', 200, 5],
    ]);
    const side = { days: [day(S)] };
    const loads = (id: string, p: typeof side | null) =>
      exerciseHistory(programSnapshot(snap, id, p), id, 4, snapshotPositions(snap), {}).history.map(h => h.sets[0].weight);
    expect(loads('goblet-squat', null)).toEqual([70]);
    expect(loads('goblet-squat', side)).toEqual([25]);
    expect(loads('barbell-back-squat', side)).toEqual([200]);
  });

  it('gives a side program its own equipment rule, not the running block\'s', () => {
    savePlanState({
      version: 1, updatedAt: 1,
      plans: [{ id: 'p', goal: 'general', status: 'active', origin: 'planned', createdAt: 1,
        blocks: [{ ...block, templateId: 'bodyweight-full-body' }] }],
    });
    const p = startSideProgram({ name: 'Arms', days: [day(1)] }, S)!;
    expect(getGear().only).toBeTruthy();
    expect(getGear(p).only).toBeFalsy();
    // …and the equipment it was planned for, when that isn't what the main one uses
    expect(getGear({ ...p, equipment: 'minimal' }).access).toBe('minimal');
    expect(getGear().access).toBe('full-gym');
  });
});

describe('next up, with two programs in the week', () => {
  const S = NOW - 30 * DAY;
  const side = { name: 'Mobility', days: [day(S), day(S + 1)] };
  /** train whatever is up next, `n` times this week */
  function week(mainDays: number, n: number): number[] {
    const program = Array.from({ length: mainDays }, (_, i) => day(i + 1));
    const done: Logged[] = [];
    for (let i = 0; i < n; i++) {
      const snap = log([...done].reverse());
      const next = computeCoaching(program, snap, NOW, null, 'general', null, null, [], false, null, [side]).nextDay!;
      done.push([next.dayId, MONDAY + i * 3_600_000, 'goblet-squat', 50, 10]);
    }
    return done.map(d => d[0]);
  }

  it('alternates two and two', () => {
    expect(week(2, 4)).toEqual([1, S, 2, S + 1]);
  });

  it('spreads two among four', () => {
    expect(week(4, 6)).toEqual([1, S, 2, 3, S + 1, 4]);
  });

  it('names the program the day belongs to', () => {
    const coaching = computeCoaching([], log([]), NOW, null, 'general', null, null, [], false, null, [side]);
    expect(coaching.nextDay).toMatchObject({ dayId: S, label: `Mobility · Day ${S}` });
  });

  it('is unchanged without one', () => {
    const snap = log([[1, MONDAY, 'goblet-squat', 50, 10]]);
    expect(computeCoaching([day(1), day(2)], snap, NOW).nextDay?.dayId).toBe(2);
  });
});
