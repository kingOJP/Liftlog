import { it } from 'vitest';
import { Fixture } from '../harness';
import {
  TECHNIQUE_INFO, GRIP_INFO, SET_TECHNIQUES, GRIPS, isExtension, isRepStyle, styleOf, variationKey, sameVariation,
  hasVariation, variationHowTo, variationLabel, setCredit, countsForStrength, gripOptionsFor, techniqueOptionsFor,
  extensionOptionsFor, adjustInvolvement, LIMB_INFO, LIMBS, limbOptionsFor, oneSidedLoad,
  variationName, effectiveLimb, defaultLimbFor,
} from '../../../src/data/variations';
import type { SetVariation, Involvement } from '../../../src/data/variations';
import { MOVEMENT_PATTERNS, WEIGHT_TYPES, EQUIPMENT_OPTIONS } from '../../../src/data/taxonomy';
import type { Equipment, MovementPattern, WeightType } from '../../../src/data/taxonomy';

const VARIATIONS: (SetVariation | null)[] = [null, {}];
for (const t of [undefined, ...SET_TECHNIQUES]) for (const g of [undefined, ...GRIPS]) {
  if (t || g) VARIATIONS.push({ ...(t ? { technique: t } : {}), ...(g ? { grip: g } : {}) });
}
// One side at a time, crossed with a representative spread of the other two dimensions
const LIMB_VARIATIONS: SetVariation[] = [];
for (const l of LIMBS) for (const t of [undefined, 'paused', 'drop'] as const) for (const g of [undefined, 'close'] as const) {
  LIMB_VARIATIONS.push({ ...(t ? { technique: t } : {}), ...(g ? { grip: g } : {}), limb: l });
}

it('variations fixture', () => {
  const f = new Fixture('variations');
  f.record('info tables', 'info', [], () => ({ technique: TECHNIQUE_INFO, grip: GRIP_INFO }));
  for (const t of [null, 'bogus', ...SET_TECHNIQUES]) {
    f.record(`technique ${t}`, 'technique', [t], (x: string | null) => ({
      isExtension: isExtension(x as never), isRepStyle: isRepStyle(x as never), setCredit: setCredit(x), countsForStrength: countsForStrength(x),
    }));
  }
  for (const v of VARIATIONS) {
    f.record(`variation ${JSON.stringify(v)}`, 'variation', [v], (x: SetVariation | null) => ({
      key: variationKey(x), style: styleOf(x ?? {}), has: hasVariation(x), label: variationLabel(x), howTo: variationHowTo(x),
    }));
  }
  f.record('limb info', 'limbInfo', [], () => LIMB_INFO);
  for (const v of LIMB_VARIATIONS) {
    f.record(`variation ${JSON.stringify(v)}`, 'variation', [v], (x: SetVariation | null) => ({
      key: variationKey(x), style: styleOf(x ?? {}), has: hasVariation(x), label: variationLabel(x), howTo: variationHowTo(x),
    }));
  }
  f.record('styleOf strips unknown limb', 'styleOfRaw', [{ technique: 'paused', limb: 'one-handed' }], styleOf);
  f.record('styleOf raw limb', 'styleOfRaw', [{ grip: 'neutral', limb: 'single-leg' }], styleOf);
  for (const [a, b] of [[{ limb: 'single-arm' }, {}], [{ limb: 'single-arm', technique: 'drop' }, { limb: 'single-arm' }],
    [{ limb: 'single-arm' }, { limb: 'single-leg' }]] as [SetVariation, SetVariation][]) {
    f.record(`same ${JSON.stringify([a, b])}`, 'sameVariation', [a, b], sameVariation);
  }
  for (const p of [null, ...MOVEMENT_PATTERNS] as (MovementPattern | null)[]) {
    for (const w of [null, ...WEIGHT_TYPES] as (WeightType | null)[]) {
      f.record(`limb options ${p} ${w}`, 'limbOptions', [p, w, null], limbOptionsFor);
    }
  }
  for (const id of ['bent-over-db-row', 'kettlebell-single-arm-press', 'kettlebell-single-arm-row', 'concentration-curl', 'seated-cable-row', null]) {
    f.record(`limb options id ${id}`, 'limbOptions', ['Row', 'Dumbbell', 'Some Row', id], limbOptionsFor);
    f.record(`default limb ${id}`, 'defaultLimb', [id], defaultLimbFor);
    for (const l of [null, 'bogus', ...LIMBS]) f.record(`effective limb ${id} ${l}`, 'effectiveLimb', [id, l], effectiveLimb);
  }
  for (const v of [null, {}, ...VARIATIONS.slice(2, 40), ...LIMB_VARIATIONS] as (SetVariation | null)[]) {
    f.record(`name ${JSON.stringify(v)}`, 'variationName', ['Lat Pull Down', v], variationName);
  }
  for (const name of ['Bent Over One Arm Dumbbell Row', 'Kettlebell Single-Arm Row', 'Single Leg Press', 'UNILATERAL row', 'One-leg curl', 'Dumbbell Row', 'Singles']) {
    f.record(`limb options named ${name}`, 'limbOptions', ['Row', 'Dumbbell', name], limbOptionsFor);
  }
  for (const w of [0, -5, 2.5, 5, 9, 12, 45, 50, 95, 120, 125, 150, 333]) {
    for (const wt of [null, ...WEIGHT_TYPES] as (WeightType | null)[]) {
      f.record(`oneSided ${w} ${wt}`, 'oneSidedLoad', [w, wt], oneSidedLoad);
    }
  }
  f.record('styleOf strips unknowns', 'styleOfRaw', [{ technique: 'drop', grip: 'sideways' }], styleOf);
  f.record('styleOf raw paused/mixed', 'styleOfRaw', [{ technique: 'paused', grip: 'mixed' }], styleOf);
  const pairs: [SetVariation | null, SetVariation | null][] = [
    [null, {}], [{ technique: 'drop' }, null], [{ technique: 'paused' }, { technique: 'paused', grip: 'wide' }],
    [{ grip: 'close' }, { grip: 'close', technique: 'rest-pause' }], [{ technique: 'tempo' }, { technique: 'paused' }],
  ];
  for (const [a, b] of pairs) f.record(`same ${JSON.stringify([a, b])}`, 'sameVariation', [a, b], sameVariation);
  for (const p of [null, ...MOVEMENT_PATTERNS] as (MovementPattern | null)[]) {
    f.record(`options ${p}`, 'options', [p], (x: MovementPattern | null) => ({
      techniques: techniqueOptionsFor(x), timedTechniques: techniqueOptionsFor(x, 'seconds'),
    }));
    for (const w of [null, ...WEIGHT_TYPES] as (WeightType | null)[]) {
      for (const e of [null, ...EQUIPMENT_OPTIONS] as (Equipment | null)[]) {
        f.record(`grips ${p} ${w} ${e}`, 'gripOptions', [p, w, e, null], gripOptionsFor);
      }
    }
  }
  for (const id of ['t-bar-row', 'landmine-press', 'trap-bar-deadlift', 'good-mornings', 'tricep-cable-pushdown', 'cable-pushdown', 'barbell-rows']) {
    f.record(`grips id ${id}`, 'gripOptions', ['Row', 'Barbell', 'None', id], gripOptionsFor);
  }
  f.record('extension options', 'extensionOptions', [], () => [extensionOptionsFor(), extensionOptionsFor('seconds')]);
  const bases: [MovementPattern, Involvement[]][] = [
    ['Horizontal Press', [{ muscle: 'Chest', weight: 1 }, { muscle: 'Triceps', weight: 0.5 }, { muscle: 'Delts', weight: 0.5 }]],
    ['Row', [{ muscle: 'Upper Back', weight: 1 }, { muscle: 'Lats', weight: 0.5 }, { muscle: 'Biceps', weight: 0.5 }]],
    ['Pull Down', [{ muscle: 'Lats', weight: 1 }, { muscle: 'Biceps', weight: 0.25 }]],
    ['Hip Hinge', [{ muscle: 'Hamstrings', weight: 1 }, { muscle: 'Glutes', weight: 0.5 }, { muscle: 'Lower Back', weight: 0.5 }]],
    ['Curl', [{ muscle: 'Biceps', weight: 1 }]],
    ['Shrug', [{ muscle: 'Traps', weight: 1 }]],
    ['Lunge', [{ muscle: 'Quads', weight: 1 }, { muscle: 'Glutes', weight: 0.75 }]],
    ['Squat', [{ muscle: 'Quads', weight: 1 }]],
  ];
  for (const [p, base] of bases) for (const v of [...VARIATIONS, ...LIMB_VARIATIONS]) {
    f.record(`adjust ${p} ${JSON.stringify(v)}`, 'adjustInvolvement', [base, p, v], adjustInvolvement);
  }
  f.record('adjust no pattern', 'adjustInvolvement', [bases[0][1], null, { grip: 'close' }], adjustInvolvement);
  f.write();
});
