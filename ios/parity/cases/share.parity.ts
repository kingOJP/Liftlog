// Workout sharing codec (share.ts): the QR payload both clients must read and
// write identically — a workout shared from the PWA has to open on the iPhone
// and the other way round.
import { it } from 'vitest';
import { Fixture } from '../harness';
import { encodeWorkoutShare, decodeWorkoutShare, resolveSharedExercises, acceptSharedWorkout, SHARED_DAY_ID } from '../../../src/data/share';
import { getExerciseLibrary, getDeletedExerciseIds } from '../../../src/data/programStore';
import type { WorkoutDay } from '../../../src/data/program';

const DAYS: Record<string, WorkoutDay> = {
  plain: { id: 2, label: 'Day 2', muscleGroups: 'Back & Biceps', exercises: [
    { id: 'lat-pull-down', name: 'Lat Pull Down', sets: 3, repLow: 8, repHigh: 12 },
    { id: 'seated-cable-row', name: 'Seated Cable Row', sets: 4, repLow: 6, repHigh: 10 },
    { id: 'plank', name: 'Plank', sets: 2 },
  ] },
  unicode: { id: 5, label: 'Jour “A” — 💪', muscleGroups: 'Pecs / épaules\\dos', exercises: [
    { id: 'x', name: 'Développé couché "lourd"\n', sets: 5, repLow: 3, repHigh: 5 },
    { id: 'y', name: 'Tab\there', sets: 1, repLow: 20, repHigh: 20 },
  ] },
  custom: { id: 1, label: 'Mixed', muscleGroups: 'Everything', exercises: [
    { id: 'flat-barbell-bench-press', name: 'flat barbell bench press', sets: 3, repLow: 5, repHigh: 8 },
    { id: 'sled-1', name: 'Sled Push', sets: 4 },
    { id: 'dup', name: 'Flat Barbell Bench Press', sets: 2, repLow: 10, repHigh: 12 },
    { id: 'mine', name: 'My Special Row', sets: 3, repLow: 8, repHigh: 10 },
  ] },
};

const b64 = (s: string): string => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Hostile / malformed payloads: every one must decode the same way on both clients.
const RAW: Record<string, string> = {
  'not base64': '!!!',
  'not json': b64('{nope'),
  'wrong version': b64(JSON.stringify({ v: 2, l: 'a', g: 'b', x: [['Squat', 3, 5, 8]] })),
  'string version': b64(JSON.stringify({ v: '1', l: 'a', g: 'b', x: [['Squat', 3, 5, 8]] })),
  'no exercises': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', x: [] })),
  'too many': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', x: Array.from({ length: 31 }, () => ['Squat', 3, 5, 8]) })),
  'thirty': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', x: Array.from({ length: 30 }, (_, i) => [`Lift ${i}`, 3, 5, 8]) })),
  'blank name': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', x: [['   ', 3, 5, 8]] })),
  'bool sets': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', x: [['Squat', true, 5, 8]] })),
  'short row': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', x: [['Squat', 3, 5]] })),
  'row not array': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', x: [{ name: 'Squat' }] })),
  'clamped': b64(JSON.stringify({ v: 1, l: 'L'.repeat(100), g: 'G'.repeat(100), x: [['  ' + 'N'.repeat(100) + '  ', 99, -4, 1e9], ['Half', 2.5, 7.5, 0], ['Neg', -3, 0, 12], ['Free', 0, 0, 0]] })),
  'extra fields': b64(JSON.stringify({ v: 1, l: 'a', g: 'b', z: 9, x: [['Squat', 3, 5, 8, 'extra']] })),
  'label not string': b64(JSON.stringify({ v: 1, l: 5, g: 'b', x: [['Squat', 3, 5, 8]] })),
  'array root': b64(JSON.stringify([1, 2])),
  'null root': b64('null'),
  'padded': b64(JSON.stringify({ v: 1, l: 'ab', g: 'b', x: [['Squat', 3, 5, 8]] })) + '=',
};

const library = [
  { id: 'my-special-row-1780000000000', name: 'My special row' },
  { id: 'flat-barbell-bench-press', name: 'Flat Barbell Bench Press' },
];

it('share fixture', () => {
  const f = new Fixture('share');
  f.record('shared day id', 'sharedDayId', [], () => SHARED_DAY_ID);
  for (const [name, day] of Object.entries(DAYS)) {
    const encoded = f.record(`encode ${name}`, 'encode', [day], encodeWorkoutShare) as string;
    f.record(`decode ${name}`, 'decode', [encoded], decodeWorkoutShare);
    const storage = { liftlog_exercises: library, liftlog_library_v3: '1', liftlog_deleted_exercises: ['flat-barbell-bench-press'] };
    f.record(`resolve ${name}`, 'resolve', [encoded], (e: string) => resolveSharedExercises(decodeWorkoutShare(e)!), { storage });
    f.record(`accept ${name}`, 'accept', [encoded, 7, name === 'plain' ? null : 'Renamed'], (e: string, dayId: number, label: string | null) => ({
      day: acceptSharedWorkout(decodeWorkoutShare(e)!, dayId, label ?? undefined),
      library: getExerciseLibrary(),
      deleted: [...getDeletedExerciseIds()],
    }), { storage });
  }
  for (const [name, raw] of Object.entries(RAW)) f.record(`decode raw ${name}`, 'decode', [raw], decodeWorkoutShare);
  f.write();
});
