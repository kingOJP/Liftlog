import { describe, it, expect } from 'vitest';
import {
  adjustInvolvement, setCredit, countsForStrength, isExtension, styleOf, sameVariation,
  variationHowTo, variationLabel, variationKey, gripOptionsFor, techniqueOptionsFor, extensionOptionsFor,
  EXTENSION_SET_CREDIT, SET_TECHNIQUES, GRIPS, TECHNIQUE_INFO, GRIP_INFO,
  limbOptionsFor, oneSidedLoad, hasVariation, variationName, effectiveLimb, defaultLimbFor,
} from './variations';
import type { Involvement } from './variations';

const bench: Involvement[] = [
  { muscle: 'Chest', weight: 1 }, { muscle: 'Delts', weight: 0.5 }, { muscle: 'Triceps', weight: 0.5 },
];
const deadlift: Involvement[] = [
  { muscle: 'Glutes', weight: 1 }, { muscle: 'Hamstrings', weight: 0.5 },
  { muscle: 'Lower Back', weight: 0.5 }, { muscle: 'Traps', weight: 0.5 },
];
const pulldown: Involvement[] = [
  { muscle: 'Lats', weight: 1 }, { muscle: 'Upper Back', weight: 0.5 }, { muscle: 'Biceps', weight: 0.5 },
];

describe('muscle emphasis shifts', () => {
  it('a close grip makes a press more of a triceps exercise without changing what it is', () => {
    const out = adjustInvolvement(bench, 'Horizontal Press', { grip: 'close' });
    expect(out.find(m => m.muscle === 'Chest')?.weight).toBe(1);
    expect(out.find(m => m.muscle === 'Triceps')?.weight).toBe(0.75);
    expect(out.find(m => m.muscle === 'Delts')?.weight).toBe(0.5);
  });

  it('a wide grip takes the biceps out of a pulldown', () => {
    const out = adjustInvolvement(pulldown, 'Pull Down', { grip: 'wide' });
    expect(out.find(m => m.muscle === 'Biceps')?.weight).toBe(0.25);
    expect(out.find(m => m.muscle === 'Lats')?.weight).toBe(1);
  });

  it('a deficit deadlift brings the quads in and asks more of the lower back', () => {
    const out = adjustInvolvement(deadlift, 'Hip Hinge', { technique: 'deficit' });
    expect(out.find(m => m.muscle === 'Quads')?.weight).toBe(0.5);
    expect(out.find(m => m.muscle === 'Lower Back')?.weight).toBe(0.75);
  });

  it('never promotes a secondary to primary — weight 1 stays the unique prime-mover marker', () => {
    const out = adjustInvolvement(
      [{ muscle: 'Chest', weight: 1 }, { muscle: 'Triceps', weight: 0.75 }],
      'Horizontal Press', { grip: 'close' },
    );
    expect(out.filter(m => m.weight === 1).map(m => m.muscle)).toEqual(['Chest']);
    expect(out.find(m => m.muscle === 'Triceps')?.weight).toBe(0.75);
  });

  it('never touches the primary even when the table names it', () => {
    // A triceps-primary exercise filed as a horizontal press (user override):
    // the close-grip triceps bump must not stack on the prime mover.
    const out = adjustInvolvement([{ muscle: 'Triceps', weight: 1 }], 'Horizontal Press', { grip: 'close' });
    expect(out).toEqual([{ muscle: 'Triceps', weight: 1 }]);
  });

  it('drops a muscle whose weight falls to zero', () => {
    const out = adjustInvolvement(
      [{ muscle: 'Chest', weight: 1 }, { muscle: 'Triceps', weight: 0.25 }],
      'Horizontal Press', { grip: 'wide' },
    );
    expect(out.some(m => m.muscle === 'Triceps')).toBe(false);
  });

  it('is the identity for a plain set, an irrelevant grip, or an unknown pattern', () => {
    expect(adjustInvolvement(bench, 'Horizontal Press', {})).toBe(bench);
    expect(adjustInvolvement(bench, 'Horizontal Press', null)).toBe(bench);
    expect(adjustInvolvement(bench, 'Squat', { grip: 'close' })).toBe(bench);
    expect(adjustInvolvement(bench, null, { grip: 'close' })).toBe(bench);
    // paused reps are harder, not different muscles
    expect(adjustInvolvement(bench, 'Horizontal Press', { technique: 'paused' })).toBe(bench);
  });

  it('does not mutate the base involvement', () => {
    const copy = bench.map(m => ({ ...m }));
    adjustInvolvement(bench, 'Horizontal Press', { grip: 'close' });
    expect(bench).toEqual(copy);
  });
});

describe('set credit and strength eligibility', () => {
  it('counts an extension row as half a set and everything else as one', () => {
    expect(setCredit('drop')).toBe(EXTENSION_SET_CREDIT);
    expect(setCredit('rest-pause')).toBe(0.5);
    expect(setCredit('partials')).toBe(0.5);
    expect(setCredit('paused')).toBe(1);
    expect(setCredit(undefined)).toBe(1);
    expect(setCredit('something-newer')).toBe(1); // an unknown tag is a plain set, never a discount
  });

  it('keeps drops, rest-pause bursts and partials out of e1RM but reads paused and tempo sets', () => {
    expect(countsForStrength('drop')).toBe(false);
    expect(countsForStrength('partials')).toBe(false);
    expect(countsForStrength('paused')).toBe(true);
    expect(countsForStrength('tempo')).toBe(true);
    expect(countsForStrength(undefined)).toBe(true);
  });

  it('classifies every technique as a rep style or an extension', () => {
    for (const t of SET_TECHNIQUES) {
      expect(typeof isExtension(t)).toBe('boolean');
      expect(TECHNIQUE_INFO[t].label.length).toBeGreaterThan(0);
    }
    for (const g of GRIPS) expect(GRIP_INFO[g].short.length).toBeGreaterThan(0);
  });
});

describe('style comparison', () => {
  it('compares rep style and grip, ignoring extensions and unknown values', () => {
    expect(sameVariation({ technique: 'paused', grip: 'close' }, { technique: 'paused', grip: 'close' })).toBe(true);
    expect(sameVariation({ technique: 'paused' }, {})).toBe(false);
    expect(sameVariation({ grip: 'wide' }, { grip: 'close' })).toBe(false);
    // an extension is not a style — a drop row of a plain set is a plain-set style
    expect(sameVariation({ technique: 'drop' }, {})).toBe(true);
    expect(styleOf({ technique: 'something-newer', grip: 'odd' })).toEqual({});
    expect(variationKey({})).toBe('');
    expect(variationKey({ technique: 'paused', grip: 'close' })).toBe('paused|close');
  });

  it('labels a set the way a lifter would say it', () => {
    expect(variationLabel({ technique: 'paused', grip: 'close' })).toBe('paused · close grip');
    expect(variationLabel({ grip: 'underhand' })).toBe('underhand');
    expect(variationLabel({})).toBeNull();
  });
});

describe('which options a movement offers', () => {
  it('offers grips only where the implement lets the hands move', () => {
    // A bar can be narrowed or widened; a dumbbell has no width at all.
    expect(gripOptionsFor('Horizontal Press', 'Barbell', 'Bench')).toEqual(['close', 'wide']);
    expect(gripOptionsFor('Horizontal Press', 'Dumbbell', 'Bench')).toEqual([]);
    expect(gripOptionsFor('Horizontal Press', 'Machine', 'Smith Machine')).toEqual(['close', 'wide']);
    expect(gripOptionsFor('Curl', 'Dumbbell', 'Bench')).toEqual([]);
    expect(gripOptionsFor('Curl', 'EZ Bar', 'None')).toEqual(['close', 'wide']);
    // Overhead press: width on a barbell, handle orientation on a machine.
    expect(gripOptionsFor('Vertical Press', 'Barbell', 'Squat Rack')).toEqual(['close', 'wide']);
    expect(gripOptionsFor('Vertical Press', 'Machine', 'Machine')).toEqual(['neutral', 'overhand']);
    expect(gripOptionsFor('Vertical Press', 'Dumbbell', 'Bench')).toEqual([]);
    // A straight bar can't be held neutral; handles can.
    expect(gripOptionsFor('Row', 'Barbell', 'None')).toEqual(['close', 'wide', 'underhand']);
    expect(gripOptionsFor('Row', 'Machine', 'Cable Machine')).toEqual(['close', 'wide', 'neutral', 'underhand']);
    expect(gripOptionsFor('Pull Down', 'Machine', 'Cable Machine')).toEqual(['close', 'wide', 'neutral', 'underhand']);
    // Underhand on the bar is Chin Ups, its own exercise.
    expect(gripOptionsFor('Pull Up', 'Bodyweight', 'Pull Up Bar')).toEqual(['close', 'wide', 'neutral']);
    expect(gripOptionsFor('Squat', 'Barbell', 'Squat Rack')).toEqual([]);
    expect(gripOptionsFor(null, 'Barbell', null)).toEqual([]);
  });

  it('corrects the implement rule where an exercise breaks it', () => {
    expect(gripOptionsFor('Row', 'Barbell', 'Machine', 't-bar-row')).toEqual(['close', 'wide', 'neutral']);
    expect(gripOptionsFor('Vertical Press', 'Barbell', 'None', 'landmine-press')).toEqual([]);
    expect(gripOptionsFor('Hip Hinge', 'Barbell', 'None', 'trap-bar-deadlift')).toEqual([]);
    expect(gripOptionsFor('Tricep Extension', 'Machine', 'Cable Machine', 'tricep-cable-pushdown')).toEqual(['underhand']);
    expect(gripOptionsFor('Tricep Extension', 'Machine', 'Cable Machine', 'cable-kick-backs')).toEqual([]);
    expect(gripOptionsFor('Row', 'Barbell', 'None', 'single-arm-landmine-row')).toEqual([]);
  });

  it('offers deficit only where a block changes the lift, and nothing for timed holds', () => {
    expect(techniqueOptionsFor('Hip Hinge')).toContain('deficit');
    expect(techniqueOptionsFor('Curl')).toEqual(['paused', 'tempo']);
    expect(techniqueOptionsFor('Plank', 'seconds')).toEqual([]);
    expect(extensionOptionsFor('seconds')).toEqual([]);
    expect(extensionOptionsFor()).toEqual(['drop', 'rest-pause', 'partials']);
  });
});

describe('one side at a time (limb)', () => {
  it('is its own dimension — a set can be paused AND single-arm — and keeps every older key unchanged', () => {
    expect(variationKey({ limb: 'single-arm' })).toBe('||single-arm');
    expect(variationKey({ technique: 'paused', limb: 'single-arm' })).toBe('paused||single-arm');
    // keys written before the limb existed are byte-identical, so stored style keys still match
    expect(variationKey({ technique: 'paused' })).toBe('paused|');
    expect(variationKey({ grip: 'close' })).toBe('|close');
    expect(sameVariation({ limb: 'single-arm' }, {})).toBe(false);
    expect(sameVariation({ technique: 'drop', limb: 'single-arm' }, { limb: 'single-arm' })).toBe(true);
    expect(styleOf({ limb: 'one-handed' })).toEqual({});
    expect(hasVariation({ limb: 'single-leg' })).toBe(true);
  });

  it('labels the set by its limb', () => {
    expect(variationLabel({ limb: 'single-arm' })).toBe('single arm');
    expect(variationLabel({ technique: 'paused', grip: 'neutral', limb: 'single-arm' })).toBe('paused · neutral grip · single arm');
  });

  it('is offered on dumbbell, cable and machine work, never on a barbell or an exercise already named one-sided', () => {
    expect(limbOptionsFor('Row', 'Dumbbell')).toEqual(['single-arm']);
    expect(limbOptionsFor('Pull Down', 'Machine')).toEqual(['single-arm']);
    expect(limbOptionsFor('Leg Extension', 'Machine')).toEqual(['single-leg']);
    expect(limbOptionsFor('Row', 'Barbell')).toEqual([]);
    expect(limbOptionsFor('Curl', 'EZ Bar')).toEqual([]);
    expect(limbOptionsFor('Squat', 'Dumbbell')).toEqual([]);
    expect(limbOptionsFor('Row', 'Dumbbell', 'Some One Arm Dumbbell Row')).toEqual([]);
    expect(limbOptionsFor('Curl', 'Dumbbell', 'Concentration Curl', 'concentration-curl')).toEqual([]);
    expect(limbOptionsFor(null, 'Dumbbell')).toEqual([]);
    expect(limbOptionsFor('Row', 'Dumbbell', 'Renegade Row', 'renegade-row')).toEqual([]);
  });

  it('is offered on the swing and the hip bridges, but not on other hinges', () => {
    expect(limbOptionsFor('Hip Hinge', 'Kettlebell', 'Kettlebell Swing', 'kettlebell-swing')).toEqual(['single-arm']);
    expect(limbOptionsFor('Hip Thrust', 'Bodyweight', 'Glute Bridge', 'glute-bridge')).toEqual(['single-leg']);
    expect(limbOptionsFor('Hip Hinge', 'Dumbbell', 'Dumbbell Romanian Deadlift', 'dumbbell-rdl')).toEqual([]);
  });

  it('brings the obliques in on a single-arm press or row, and leaves the prime mover alone', () => {
    const press = adjustInvolvement(bench, 'Horizontal Press', { limb: 'single-arm' });
    expect(press).toContainEqual({ muscle: 'Obliques', weight: 0.25 });
    expect(press.find(m => m.weight === 1)?.muscle).toBe('Chest');
    expect(adjustInvolvement(pulldown, 'Pull Down', { limb: 'single-arm' })).toEqual(pulldown);
  });

  it('cuts a two-sided load to a safe one-sided start: ×0.9 per dumbbell, ×0.5 for a shared stack', () => {
    expect(oneSidedLoad(50, 'Dumbbell')).toBe(45);
    expect(oneSidedLoad(12, 'Dumbbell')).toBe(10);
    expect(oneSidedLoad(5, 'Dumbbell')).toBe(5);
    expect(oneSidedLoad(150, 'Machine')).toBe(75);
    expect(oneSidedLoad(95, 'Machine')).toBe(47.5);
    expect(oneSidedLoad(95, null)).toBe(47.5);
    expect(oneSidedLoad(0, 'Machine')).toBe(0);
  });
});

describe('one-arm-by-default lifts', () => {
  it('offers two arms, not one, on a lift that is normally done one arm at a time', () => {
    expect(defaultLimbFor('bent-over-db-row')).toBe('single-arm');
    expect(limbOptionsFor('Row', 'Dumbbell', 'Bent Over Dumbbell Rows', 'bent-over-db-row')).toEqual(['two-arm']);
    expect(limbOptionsFor('Vertical Press', 'Kettlebell', 'Kettlebell Overhead Press', 'kettlebell-single-arm-press')).toEqual(['two-arm']);
    expect(defaultLimbFor('seated-cable-row')).toBeNull();
  });

  it('reads an unmarked set through the exercise default', () => {
    expect(effectiveLimb('bent-over-db-row', undefined)).toBe('single-arm');
    expect(effectiveLimb('bent-over-db-row', 'two-arm')).toBeNull();
    expect(effectiveLimb('seated-cable-row', undefined)).toBeNull();
    expect(effectiveLimb('seated-cable-row', 'single-arm')).toBe('single-arm');
  });

  it('keeps two-arm sets apart from the one-arm default', () => {
    expect(variationKey({ limb: 'two-arm' })).toBe('||two-arm');
    expect(sameVariation({ limb: 'two-arm' }, {})).toBe(false);
  });
});

describe('the name of a varied slot', () => {
  it('reads side, grip, exercise, then the rep style after a dash', () => {
    expect(variationName('Lat Pull Down', { limb: 'single-arm', grip: 'close', technique: 'paused' }))
      .toBe('Single Arm Close Grip Lat Pull Down - Paused');
    expect(variationName('Lat Pull Down', { grip: 'wide' })).toBe('Wide Grip Lat Pull Down');
    expect(variationName('Romanian Deadlifts', { technique: 'tempo' })).toBe('Romanian Deadlifts - Tempo');
    expect(variationName('Bent Over Dumbbell Rows', { limb: 'two-arm' })).toBe('Two Arm Bent Over Dumbbell Rows');
  });

  it('leaves a plain slot and an extension alone', () => {
    expect(variationName('Lat Pull Down', {})).toBe('Lat Pull Down');
    expect(variationName('Lat Pull Down', null)).toBe('Lat Pull Down');
    expect(variationName('Lat Pull Down', { technique: 'drop' })).toBe('Lat Pull Down');
  });
});

describe('variationHowTo', () => {
  it('says what to do for a rep style and for one side, and leaves a grip to its name', () => {
    expect(variationHowTo({ technique: 'tempo', limb: 'single-arm' }))
      .toBe('Tempo: a slow, controlled lowering (3–4 s down) — more time under tension per rep. Do one side, then the other: the weight and reps are for each side.');
    expect(variationHowTo({ grip: 'close' })).toBeNull();
    expect(variationHowTo({ limb: 'two-arm' })).toBeNull();
    expect(variationHowTo(null)).toBeNull();
  });
});
