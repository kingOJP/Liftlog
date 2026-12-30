// experience.ts — training-age inference and the level-up nudge.
import { it } from 'vitest';
import { Fixture, DEFAULT_NOW } from '../harness';
import { inferExperience, experienceSuggestion, experienceSuggestionText, trainedFor } from '../../../src/data/experience';
import { buildSnapshot } from '../../../src/data/analytics';
import { defaultTrainingProfile } from '../../../src/data/plan';
import type { ExperienceLevel, Goal } from '../../../src/data/plan';
import type { PlanState } from '../../../src/data/planDoc';
import type { Session, SetLog } from '../../../src/db/database';

const DAY = 86_400_000;
/** A day of the functional program that runs beside the blocks; every third workout of a "beside" log is one. */
const SIDE_DAY = DEFAULT_NOW - 400 * DAY;
const history = (count: number, spanDays: number, ids: string[], beside = false) => {
  const sessions: Session[] = [], logs: SetLog[] = [];
  for (let i = 0; i < count; i++) {
    const t = DEFAULT_NOW - spanDays * DAY + (count > 1 ? (i * spanDays * DAY) / (count - 1) : 0);
    sessions.push({ id: i + 1, guid: `g${i}`, dayId: beside && i % 3 > 0 ? SIDE_DAY + (i % 3) - 1 : 1, weekNumber: 1, startedAt: t, completedAt: t + 3_600_000 });
    ids.forEach((ex, j) => logs.push({ id: i * 10 + j + 1, sessionId: i + 1, exerciseId: ex, setNumber: 1, weight: 100, reps: 8 }));
  }
  return [sessions, logs] as const;
};
const ADV = ['barbell-squat', 'romanian-deadlifts', 'barbell-bench-press', 'pull-ups', 'my-custom-1782325116469'];
const CASES: [string, number, number, string[], boolean?][] = [
  ['empty', 0, 0, []], ['one', 1, 0, ['leg-press']], ['ten weeks', 30, 70, ADV], ['intermediate', 45, 200, ['leg-press']],
  ['advanced span', 130, 560, ['leg-press']], ['mastery', 85, 380, ADV], ['two years', 200, 800, ['leg-press']], ['almost', 39, 190, ADV],
  ['beside', 90, 210, ['leg-press'], true], ['beside for years', 260, 800, ['goblet-squat'], true],
];
// Six months of a strength block, then a muscle-growth block that is still running, on top of what came before
const STATE = { version: 1, updatedAt: 0, plans: [
  { id: 'm', goal: 'general', origin: 'migrated', status: 'completed', createdAt: 0, blocks: [
    { id: 'f', name: 'Foundation', focus: 'strength', startDate: '2023-01-02', phases: [], openEnded: true, completedAt: DEFAULT_NOW - 300 * DAY, program: [], intent: '', progression: '', status: 'completed', activatedAt: 0 }] },
  { id: 's', goal: 'strength', origin: 'planned', status: 'completed', createdAt: 0, blocks: [
    { id: 's1', name: 'S', focus: 'strength', startDate: '2025-05-26', phases: Array(32).fill('accumulation'), program: [], intent: '', progression: '', status: 'completed', activatedAt: 0 }] },
  { id: 'h', goal: 'hypertrophy', origin: 'planned', status: 'active', createdAt: 0, blocks: [
    { id: 'h1', name: 'H', focus: 'hypertrophy', startDate: '2026-01-05', phases: Array(12).fill('accumulation'), program: [], intent: '', progression: '', status: 'active', activatedAt: 0 }] },
], sidePrograms: [
  { id: 'a', name: 'Movement', goal: 'athletic', equipment: 'full-gym', status: 'active', createdAt: 0, updatedAt: 0,
    days: [{ id: SIDE_DAY, label: 'Day 1', muscleGroups: '', exercises: [] }], pastDays: [{ id: SIDE_DAY + 1, label: 'Day 2' }] },
  { id: 'b', name: 'Sport', goal: 'sport-support', status: 'removed', createdAt: 0, updatedAt: 0, days: [{ id: SIDE_DAY + 9, label: 'Day 1', muscleGroups: '', exercises: [] }] },
] } as PlanState;

it('experience fixture', () => {
  const f = new Fixture('experience');
  for (const [name, count, span, ids, beside] of CASES) {
    const [s, l] = history(count, span, ids, beside);
    for (const goal of ['strength', 'hypertrophy', 'sport-support', 'athletic', 'fat-loss'] as Goal[])
      f.record(`trained for ${goal} ${name}`, 'trainedFor', [s, l, goal, STATE], (ss: Session[], ll: SetLog[], g: Goal, programs: PlanState) =>
        trainedFor(buildSnapshot(ss, ll), g, programs).sessions.map(x => x.id));
    f.record(`infer ${name}`, 'inferExperience', [s, l], (ss: Session[], ll: SetLog[]) => inferExperience(buildSnapshot(ss, ll), DEFAULT_NOW));
    for (const x of ['beginner', 'intermediate', 'advanced'] as ExperienceLevel[]) {
      for (const goals of [['strength'], ['hypertrophy', 'athletic'], ['strength', 'athletic'], ['sport-support', 'hypertrophy'], ['general'], []] as Goal[][])
        f.record(`suggest ${name} ${x} ${goals}`, 'experienceSuggestion', [s, l, x, goals, STATE], (ss: Session[], ll: SetLog[], lvl: ExperienceLevel, g: Goal[], programs: PlanState) => {
          const profile = { ...defaultTrainingProfile(), experience: lvl, experienceByGoal: { hypertrophy: 'beginner' as const } };
          const sug = experienceSuggestion(profile, buildSnapshot(ss, ll), g, programs, DEFAULT_NOW);
          return { sug, text: sug ? experienceSuggestionText(sug) : null };
        });
    }
  }
  f.record('suggest no snapshot', 'experienceSuggestion', [null, null, 'beginner', ['strength'], STATE], (_s: null, _l: null, lvl: ExperienceLevel, g: Goal[], programs: PlanState) => ({ sug: experienceSuggestion({ ...defaultTrainingProfile(), experience: lvl }, null, g, programs), text: null }));
  f.write();
});
