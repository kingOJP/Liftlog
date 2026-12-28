// planVariations.ts — where a block changes how an exercise is done.
import { it } from 'vitest';
import { Fixture } from '../harness';
import { changeNote, changeWeek, offeredVariation, planVariations } from '../../../src/data/planVariations';
import { dayForWeek } from '../../../src/data/loading';
import { EXERCISES } from '../../../src/data/exercises';
import type { SetVariation } from '../../../src/data/variations';
import type { Exercise, WorkoutDay } from '../../../src/data/program';
import type { ExperienceLevel, PhaseKind } from '../../../src/data/plan';

const A = 'accumulation', I = 'intensification', D = 'deload', P = 'peak';
const PHASES: PhaseKind[][] = [
  [], [A, A, I, D], [A, A, A, I, I, D], ['intro', A, A, A, I, D], ['intro', 'intro', A, A, A, A, I, I, I, D], [A, I, P, P], ['recovery', A, A, I, P, D],
];
const WAYS: SetVariation[] = [
  {}, { grip: 'close' }, { grip: 'wide' }, { grip: 'neutral' }, { grip: 'underhand' }, { technique: 'paused' }, { technique: 'deficit', limb: 'single-leg' },
  { technique: 'drop', grip: 'overhand', limb: 'single-arm' }, { limb: 'two-arm' },
];
const slot = (id: string, over: Partial<Exercise> = {}): Exercise => ({ id, name: EXERCISES.find(e => e.id === id)!.name, sets: 3, repLow: 8, repHigh: 12, ...over });
const day = (id: number, ...exercises: Exercise[]): WorkoutDay => ({ id, label: `Day ${id}`, muscleGroups: '', exercises });

// The whole catalog, five to a day: every pattern meets every rule
const CATALOG = Array.from({ length: Math.ceil(EXERCISES.length / 5) }, (_, i) => day(i + 1, ...EXERCISES.slice(i * 5, i * 5 + 5).map(e => slot(e.id))));
const PROGRAMS: Record<string, WorkoutDay[]> = {
  catalog: CATALOG,
  repeated: [
    day(1, slot('lat-pull-down', { main: true }), slot('seated-cable-row'), slot('leg-extension'), slot('standing-calf-raises')),
    day(2, slot('lat-pull-down'), slot('seated-cable-row'), slot('leg-extension'), slot('barbell-curl')),
    day(3, slot('lat-pull-down'), slot('seated-cable-row'), slot('chin-ups'), slot('barbell-curl')),
  ],
  authored: [
    day(1, slot('lat-pull-down', { later: { week: 4, grip: 'underhand' } }), slot('leg-press', { technique: 'paused' }), slot('lying-leg-curl', { loading: 'tier3' })),
    day(2, slot('leg-press', { later: { week: 4, limb: 'single-leg' }, main: true }), slot('leg-extension', { weeks: [1, 3] }), slot('cable-lateral-raises'), slot('plank')),
  ],
};

it('planVariations fixture', () => {
  const f = new Fixture('planVariations');
  for (const p of PHASES) f.record(`change week ${p.join(',')}`, 'changeWeek', [p], changeWeek);
  for (const e of EXERCISES) f.record(`offered ${e.id}`, 'offered', [e.id, e.name, WAYS], (id: string, name: string, ways: SetVariation[]) => ways.map(v => offeredVariation(id, name, v)));
  for (const [name, days] of Object.entries(PROGRAMS)) for (const [i, phases] of PHASES.entries()) for (const x of ['beginner', 'intermediate', 'advanced'] as ExperienceLevel[])
    f.record(`write ${name} ${i} ${x}`, 'write', [days, phases, x], (input: WorkoutDay[], p: PhaseKind[], e: ExperienceLevel) => {
      const d = structuredClone(input); // it writes onto the days it is given
      const second = planVariations(d, p, e);
      return { days: d, second, note: changeNote(d), weeks: [2, 3, 6].map(w => d.map(x => dayForWeek(x, w))) };
    });
  f.write();
});
