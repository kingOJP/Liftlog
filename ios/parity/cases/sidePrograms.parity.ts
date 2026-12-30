// sidePrograms.ts: programs beside the main one, and what the engines do with their days.
import { it } from 'vitest';
import { Fixture, DEFAULT_NOW } from '../harness';
import {
  getSidePrograms, getRunningSidePrograms, isSideDay, lightDayIds, mapSideProgramDays, moveSideDay, namedSideDays, newSideDay,
  removeSideDay, saveSideDay, sideProgramKind, sideProgramOf, startSideProgram, updateSideProgram,
} from '../../../src/data/sidePrograms';
import type { NewSideProgram, SideProgram } from '../../../src/data/sidePrograms';
import { flattenMerges, mergeProgramIds } from '../../../src/data/merges';
import { getFollowedPrograms, getGear, mainProgramKind, planStateHasContent, renameActiveBlock, restartBlocker } from '../../../src/data/planStore';
import { getPlanState } from '../../../src/data/planDoc';
import type { PlanState } from '../../../src/data/planDoc';
import { buildSnapshot, headSetTotals, muscleSetTotals } from '../../../src/data/analytics';
import { computeCoaching } from '../../../src/data/insights';
import { assessSnapshot } from '../../../src/data/progress';
import { computeBlockRetrospective } from '../../../src/data/retrospective';
import { programSnapshot } from '../../../src/data/sessionHistory';
import { GOALS, blockTitle, phaseResolverFor, programKind } from '../../../src/data/plan';
import type { Goal, TrainingBlock } from '../../../src/data/plan';
import type { WorkoutDay } from '../../../src/data/program';
import type { Session, SetLog } from '../../../src/db/database';

const DAY = 86_400_000;
const T = DEFAULT_NOW - 40 * DAY;
const ex = (id: string, sets = 3) => ({ id, name: id, sets, repLow: 8, repHigh: 12 });
const day = (id: number, label: string, ...ids: string[]): WorkoutDay => ({ id, label, muscleGroups: 'Hips', exercises: ids.map(i => ex(i)) });

const MOBILITY: SideProgram = {
  id: 'side-a', name: 'Mobility', goal: 'general', light: true, status: 'active', createdAt: T, updatedAt: T,
  days: [day(T, 'Day 1', 'goblet-squat', 'face-pulls-d2', 'gone-1782000000000'), day(T + 1, 'Day 2', 'dead-bug')],
  pastDays: [{ id: T + 2, label: 'Old day' }],
};
const REHAB: SideProgram = {
  id: 'side-b', name: 'Rehab', goal: 'hypertrophy', status: 'stopped', templateId: 'bodyweight-full-body', createdAt: T + 9, updatedAt: T + 9,
  days: [day(T + 3, 'Day 1', 'romanian-deadlifts')],
};
/** One the quiz planned: it knows its own equipment, and so its kind. */
const PLANNED: SideProgram = {
  id: 'side-c', name: 'Moves', goal: 'athletic', status: 'stopped', equipment: 'dumbbells-only', createdAt: T + 10, updatedAt: T + 10,
  days: [day(T + 4, 'Day 1', 'goblet-squat')],
};
const MAIN = [day(1, 'Day 1', 'barbell-back-squat', 'flat-barbell-bench-press'), day(2, 'Day 2', 'romanian-deadlifts', 'lat-pull-down')];
const BLOCK: TrainingBlock = {
  id: 'b', name: 'B', focus: 'hypertrophy', startDate: '2026-02-09', program: MAIN, intent: '', progression: '', status: 'active', activatedAt: 1,
  phases: ['accumulation', 'accumulation', 'accumulation', 'accumulation', 'deload', 'deload'],
};
const STATE: PlanState = {
  version: 1, updatedAt: 5, sidePrograms: [MOBILITY, REHAB],
  plans: [{ id: 'p', goal: 'hypertrophy', origin: 'planned', status: 'active', createdAt: 1, blocks: [BLOCK] }],
};
/** Nothing running beside the main program, so there is room for one. */
const room = { liftlog_plan: { ...STATE, sidePrograms: [{ ...MOBILITY, status: 'stopped' }, REHAB, PLANNED] } };
const storage = { liftlog_plan: STATE, liftlog_deleted_exercises: ['gone-1782000000000'] };

/** Five weeks of the block, with side days in between that train some of the same lifts at other loads. */
const SESSIONS: Session[] = [];
const LOGS: SetLog[] = [];
function workout(dayId: number, at: number, ...lifts: [id: string, weight: number, reps: number][]) {
  const id = SESSIONS.length + 1;
  SESSIONS.push({ id, guid: `g${id}`, dayId, weekNumber: 1, startedAt: at - 3_000_000, completedAt: at });
  lifts.forEach(([exerciseId, weight, reps], order) => [1, 2, 3].forEach(setNumber =>
    LOGS.push({ id: LOGS.length + 1, sessionId: id, exerciseId, setNumber, weight, reps, order })));
}
for (let w = 0; w < 6; w++) {
  const monday = DEFAULT_NOW - (37 - w * 7) * DAY;
  workout(1, monday, ['barbell-back-squat', 200 + w * 5, 8], ['flat-barbell-bench-press', 150, 8]);
  workout(T, monday + DAY, ['goblet-squat', 40, 10 + w], ['barbell-back-squat', 95, 12]);
  if (w < 2) workout(2, monday + 1.5 * DAY, ['romanian-deadlifts', 185, 8], ['lat-pull-down', 120, 10 + w]);
  workout(T + 3, monday + 1.8 * DAY, ['romanian-deadlifts', 65 + w * 5, 12]);
}
const NOWS = [DEFAULT_NOW, DEFAULT_NOW - 1.4 * DAY, DEFAULT_NOW - 8 * DAY, DEFAULT_NOW + 6 * DAY];

it('sidePrograms fixture', () => {
  const f = new Fixture('sidePrograms');
  for (const id of [1, 7, -1, -2, 999_999_999_999, 1_000_000_000_000, T]) f.record(`side day ${id}`, 'isSideDay', [id], isSideDay);

  for (const [name, s] of Object.entries({ stored: storage, none: {} })) {
    f.record(`all ${name}`, 'getSidePrograms', [], getSidePrograms, { storage: s });
    f.record(`running ${name}`, 'getRunningSidePrograms', [], getRunningSidePrograms, { storage: s });
    f.record(`named ${name}`, 'namedSideDays', [], () => namedSideDays(), { storage: s });
    f.record(`light ${name}`, 'lightDayIds', [], () => [...lightDayIds()].sort(), { storage: s });
    f.record(`followed ${name}`, 'getFollowedPrograms', [MAIN], getFollowedPrograms, { storage: s });
    f.record(`content ${name}`, 'content', [], () => planStateHasContent({ ...getPlanState(), plans: [] }), { storage: s });
    for (const id of [1, T, T + 2, T + 3, T + 99]) f.record(`of ${id} ${name}`, 'sideProgramOf', [id], (d: number) => sideProgramOf(d)?.id ?? null, { storage: s });
  }
  for (const side of [null, MOBILITY, REHAB, PLANNED]) f.record(`gear ${side?.id}`, 'getGear', [side], getGear, { storage });

  // Writing: only the program touched is stamped, and a day id is never handed out twice
  const inputs: NewSideProgram[] = [{ name: ' Mobility ', days: MAIN, light: true, templateId: 'x' }, { name: '  ', goal: 'strength', equipment: 'minimal' }];
  for (const input of inputs) for (const now of [DEFAULT_NOW, T]) for (const [name, s] of Object.entries({ room, full: storage }))
    f.record(`start ${input.name} ${now} ${name}`, 'startSideProgram', [input, now], (i: NewSideProgram, n: number) => {
      const started = startSideProgram(i, n) != null;
      return { started, state: { ...getPlanState(), sidePrograms: getPlanState().sidePrograms!.map((p, k) => ({ ...p, id: k })) } };
    }, { storage: s });
  // Two at most, never two of a kind
  for (const { id } of GOALS) f.record(`kind ${id}`, 'programKind', [id], programKind);
  for (const p of [MOBILITY, REHAB, PLANNED]) f.record(`side kind ${p.id}`, 'sideProgramKind', [p], sideProgramKind);
  const mains: [string, Goal | null, Goal | null][] = [
    ['none', null, null], ['lifting', 'hypertrophy', null], ['moving', 'athletic', null], ['queued', 'strength', 'sport-support'], ['only queued', null, 'fat-loss'],
  ];
  for (const [name, goal, next] of mains) for (const running of [[], [MOBILITY]]) {
    const s = { liftlog_plan: {
      version: 1, updatedAt: 1, sidePrograms: running,
      plans: goal ? [{ ...STATE.plans[0], goal }] : [],
      ...(next ? { pendingActivation: { goal: next, createdAt: 1, block: { ...BLOCK, status: 'pending' } } } : {}),
    } };
    f.record(`main kind ${name} ${running.length}`, 'mainProgramKind', [], mainProgramKind, { storage: s });
    for (const p of [MOBILITY, REHAB, PLANNED]) f.record(`restart ${p.id} ${name} ${running.length}`, 'restartBlocker', [p], restartBlocker, { storage: s });
  }
  // The main program's own name
  for (const title of ['Winter', '  ', '']) for (const [name, s] of Object.entries({ room, none: {} }))
    f.record(`rename "${title}" ${name}`, 'renameActiveBlock', [title], (t: string) => {
      renameActiveBlock(t);
      return { state: getPlanState(), shown: getPlanState().plans.flatMap(p => p.blocks).map(blockTitle) };
    }, { storage: s });
  type Patch = Parameters<typeof updateSideProgram>[1];
  const patches: [string, Patch][] = [
    ['side-a', { status: 'stopped' }], ['side-a', { status: 'removed' }], ['side-b', { status: 'active' }],
    ['side-a', { name: 'Hips' }], ['side-a', { light: false }], ['side-b', { light: true }], ['nope', { name: 'x' }],
  ];
  for (const [id, patch] of patches)
    f.record(`update ${id} ${JSON.stringify(patch)}`, 'update', [id, patch], (i: string, p: Patch) => { updateSideProgram(i, p); return getPlanState(); }, { storage });
  // Editing a program's days
  for (const now of [DEFAULT_NOW, T]) f.record(`new day ${now}`, 'newDay', [MOBILITY, now], newSideDay, { storage });
  for (const [id, d] of [['side-a', day(T, 'Hips', 'dead-bug')], ['side-a', day(T + 50, 'Day 3', 'face-pulls')], ['side-b', day(T + 51, 'Day 2')], ['nope', day(T + 52, 'x')]] as const)
    f.record(`save day ${id} ${d.id}`, 'saveDay', [id, d], (i: string, x: WorkoutDay) => { saveSideDay(i, x); return getPlanState(); }, { storage });
  for (const [dayId, dir] of [[T, 1], [T, -1], [T + 1, -1], [T + 1, 1], [T + 99, 1]] as [number, -1 | 1][])
    f.record(`move day ${dayId} ${dir}`, 'moveDay', ['side-a', dayId, dir], (i: string, d: number, by: -1 | 1) => { moveSideDay(i, d, by); return getPlanState(); }, { storage });
  for (const [id, dayId] of [['side-a', T], ['side-b', T + 3], ['side-a', T + 99]] as [string, number][])
    f.record(`remove day ${id} ${dayId}`, 'removeDay', [id, dayId], (i: string, d: number) => { removeSideDay(i, d); return getPlanState(); }, { storage });
  for (const map of [{ 'goblet-squat': 'barbell-back-squat' }, { nope: 'goblet-squat' }] as Record<string, string>[])
    f.record(`merge ${Object.keys(map)[0]}`, 'mapDays', [map], (m: Record<string, string>) => {
      const changed = mapSideProgramDays(days => mergeProgramIds(days, flattenMerges(m), id => `name ${id}`));
      return { changed, state: getPlanState() };
    }, { storage });

  // The engines
  const light = [T, T + 1, T + 2];
  for (const days of [[], light]) f.record(`volume ${days.length}`, 'volume', [SESSIONS, LOGS, days], (s: Session[], l: SetLog[], d: number[]) => {
    const snap = buildSnapshot(s, l, new Set(d));
    const m = muscleSetTotals(snap), h = headSetTotals(snap);
    return { muscles: Object.fromEntries(m.totals), heads: Object.fromEntries(h.byHead), unspecified: Object.fromEntries(h.unspecified) };
  });
  f.record('progress', 'progress', [SESSIONS, LOGS, STATE.plans], (s: Session[], l: SetLog[], p: PlanState['plans']) =>
    Object.fromEntries(assessSnapshot(buildSnapshot(s, l), 'hypertrophy', () => true, phaseResolverFor(p))));
  f.record('retro', 'retro', [BLOCK, SESSIONS, LOGS, light], (b: TrainingBlock, s: Session[], l: SetLog[], d: number[]) =>
    computeBlockRetrospective(b, buildSnapshot(s, l, new Set(d)), DEFAULT_NOW));
  for (const side of [null, MOBILITY, REHAB]) for (const id of ['barbell-back-squat', 'romanian-deadlifts', 'dead-bug'])
    f.record(`log of ${side?.id} ${id}`, 'programSnapshot', [SESSIONS, LOGS, id, side], (s: Session[], l: SetLog[], e: string, p: SideProgram | null) =>
      programSnapshot(buildSnapshot(s, l), e, p).sessions.map(x => x.id));
  for (const now of NOWS) for (const [program, side] of [[MAIN, [MOBILITY]], [MAIN, [MOBILITY, REHAB]], [[], [REHAB]], [MAIN, []]] as [WorkoutDay[], SideProgram[]][])
    f.record(`coaching ${now} ${program.length} ${side.length}`, 'coaching', [program, SESSIONS, LOGS, side, now],
      (p: WorkoutDay[], s: Session[], l: SetLog[], sp: SideProgram[], n: number) => {
        const past = s.filter(x => x.completedAt! <= n);
        const r = computeCoaching(p, buildSnapshot(past, l), n, null, 'hypertrophy', null, null, [], false, null, sp);
        return { nextDay: r.nextDay, highlights: r.highlights, opportunities: r.opportunities };
      });
  f.record('coaching nothing logged', 'coaching', [[], [], [], [MOBILITY], DEFAULT_NOW],
    (p: WorkoutDay[], s: Session[], l: SetLog[], sp: SideProgram[], n: number) => {
      const r = computeCoaching(p, buildSnapshot(s, l), n, null, 'hypertrophy', null, null, [], false, null, sp);
      return { nextDay: r.nextDay, highlights: r.highlights, opportunities: r.opportunities };
    });
  f.write();
});
