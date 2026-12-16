// Admin exercise merges — the pure half (merges.ts). The store-applying half
// (applyExerciseMerges) is covered by SyncClientTests on the Swift side.
import { it } from 'vitest';
import { Fixture } from '../harness';
import { resolveMergedId, flattenMerges, mergeProgramIds, mergeLibraryIds, getExerciseMerges, saveExerciseMerges } from '../../../src/data/merges';
import type { MergeMap } from '../../../src/data/merges';
import { getExerciseName } from '../../../src/data/programStore';
import type { LibraryExercise, WorkoutDay } from '../../../src/data/program';

const MAPS: Record<string, MergeMap> = {
  empty: {},
  direct: { 'incline-db-press-1782000000000': 'incline-dumbbell-press' },
  chain: { a: 'b', b: 'c', 'leg-press-1790000000000': 'leg-press' },
  cycle: { p: 'q', q: 'p', x: 'x', 'my-row-1790000000001': 'seated-cable-row' },
  custom: { 'sled-1790000000002': 'prowler-1790000000003' },
};

const PROGRAM: WorkoutDay[] = [
  { id: 1, label: 'Push', muscleGroups: 'Chest', exercises: [
    { id: 'incline-db-press-1782000000000', name: 'Incline DB Press', sets: 3, repLow: 8, repHigh: 12, main: true },
    { id: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', sets: 4, repLow: 6, repHigh: 10 },
    { id: 'cable-fly', name: 'Cable Fly', sets: 3 },
    { id: 'cable-fly', name: 'Cable Fly', sets: 2 },
  ] },
  { id: 2, label: 'Legs', muscleGroups: 'Legs', phases: ['accumulation'], exercises: [
    { id: 'leg-press-1790000000000', name: 'My Leg Press', sets: 3, repLow: 10, repHigh: 15, rangeSource: 'user', grip: 'wide' },
    { id: 'a', name: 'A', sets: 2 },
    { id: 'sled-1790000000002', name: 'Sled', sets: 2 },
  ] },
  { id: 3, label: 'Empty', muscleGroups: '', exercises: [] },
];

const LIBRARY: LibraryExercise[] = [
  { id: 'incline-db-press-1782000000000', name: 'Incline DB Press', updatedAt: 5 },
  { id: 'cable-fly', name: 'Cable Fly' },
  { id: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', archived: true },
  { id: 'leg-press-1790000000000', name: 'My Leg Press' },
  { id: 'a', name: 'A' }, { id: 'b', name: 'B' },
  { id: 'sled-1790000000002', name: 'Sled', updatedAt: 9 },
  { id: 'my-row-1790000000001', name: 'My Row' },
];

it('merges fixture', () => {
  const f = new Fixture('merges');
  const storage = { liftlog_exercises: LIBRARY, liftlog_library_v3: '1' };
  for (const [name, map] of Object.entries(MAPS)) {
    for (const id of ['a', 'b', 'c', 'p', 'x', 'nope', 'leg-press-1790000000000', 'incline-db-press-1782000000000']) {
      f.record(`resolve ${name} ${id}`, 'resolve', [id, map], resolveMergedId);
    }
    f.record(`flatten ${name}`, 'flatten', [map], flattenMerges);
    f.record(`program ${name}`, 'program', [PROGRAM, map], (p: WorkoutDay[], m: MergeMap) => mergeProgramIds(p, flattenMerges(m), getExerciseName), { storage });
    f.record(`library ${name}`, 'library', [LIBRARY, map], (l: LibraryExercise[], m: MergeMap) => mergeLibraryIds(l, flattenMerges(m), getExerciseName), { storage });
    f.record(`save ${name}`, 'save', [map], (m: MergeMap) => {
      const first = saveExerciseMerges(m);
      const second = saveExerciseMerges(m);
      return { first, second, stored: getExerciseMerges() };
    });
  }
  f.record('stored corrupt', 'stored', [], () => getExerciseMerges(), { storage: { liftlog_exercise_merges: '{not json' } });
  f.record('stored none', 'stored', [], () => getExerciseMerges());
  f.write();
});
