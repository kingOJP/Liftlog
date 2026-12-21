// Exercise search + the quick-workout day (search.ts, quickWorkout.ts).
import { it } from 'vitest';
import { Fixture } from '../harness';
import { matchesExerciseQuery, filterExercises } from '../../../src/data/search';
import { QUICK_DAY_ID, isQuickWorkout, buildQuickWorkoutDay } from '../../../src/data/quickWorkout';
import { EXERCISES } from '../../../src/data/exercises';
import type { Exercise } from '../../../src/data/program';

const NAMES = ['Incline Dumbbell Press', 'Seated Cable Row', 'Flat Barbell Bench Press', 'Chin-Ups', 'Übung Élan', ''];
const QUERIES = ['', '   ', 'press', 'PRESS', 'dumbbell inc', 'row cable', 'cable  row ', 'bench x', 'chin-', 'übung', 'élan ÜB', '\tpress\n'];

it('search fixture', () => {
  const f = new Fixture('search');
  for (const n of NAMES) for (const q of QUERIES) {
    f.record(`matches ${JSON.stringify(n)} ${JSON.stringify(q)}`, 'matches', [n, q], matchesExerciseQuery);
  }
  const catalog = EXERCISES.map(e => ({ id: e.id, name: e.name }));
  for (const q of ['bench', 'press dumbbell', 'curl', 'plank side', 'zzz', 'kettlebell', 'leg', 'row', '']) {
    f.record(`filter ${JSON.stringify(q)}`, 'filter', [catalog, q], (list: Array<{ id: string; name: string }>, query: string) => filterExercises(list, query).map(e => e.id));
  }
  const picked: Exercise[] = [
    { id: 'leg-press', name: 'Leg Press', sets: 3, repLow: 8, repHigh: 12 },
    { id: 'plank', name: 'Plank', sets: 2 },
  ];
  f.record('quick day', 'quickDay', [picked], buildQuickWorkoutDay);
  f.record('quick day empty', 'quickDay', [[]], buildQuickWorkoutDay);
  for (const id of [QUICK_DAY_ID, -1, 0, 1, 2]) f.record(`isQuick ${id}`, 'isQuick', [id], isQuickWorkout);
  f.write();
});
