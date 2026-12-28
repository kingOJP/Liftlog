import { describe, it, expect, beforeEach } from 'vitest';
import { changeNote, changeWeek, offeredVariation, planVariations } from './planVariations';
import { buildPlanProposal } from './planner';
import type { PlannerInput } from './planner';
import { PLAN_TEMPLATES, planTemplate } from './planTemplates';
import type { PlanTemplateId } from './planTemplates';
import { variationOptionsFor } from './variationOptions';
import { hasVariation, sameVariation, styleOf } from './variations';
import { dayForWeek } from './loading';
import { laterLabel, slotDisplayName } from './program';
import type { Exercise, WorkoutDay } from './program';
import type { ExperienceLevel, PhaseKind } from './plan';
import { EXERCISE_MAP } from './exercises';

beforeEach(() => localStorage.clear());

const A = 'accumulation', I = 'intensification', D = 'deload';
const SIX: PhaseKind[] = [A, A, A, I, I, D];

const ex = (id: string, over: Partial<Exercise> = {}): Exercise =>
  ({ id, name: EXERCISE_MAP.get(id)!.name, sets: 3, repLow: 8, repHigh: 12, ...over });
const day = (id: number, ...exercises: Exercise[]): WorkoutDay =>
  ({ id, label: `Day ${id}`, muscleGroups: '', exercises });
const changesOf = (d: WorkoutDay) => d.exercises.filter(e => e.later).map(e => [e.id, styleOf(e.later!)]);

const plan = (over: Partial<PlannerInput>) => buildPlanProposal({
  goal: 'hypertrophy', daysPerWeek: 4, weeks: 8, includeDeload: true, openWithRecovery: false, startDate: '2026-03-02', notes: '',
  experience: 'intermediate', equipmentAccess: 'full-gym', priorityMuscles: [], injuries: '', ...over,
}, [], null, null);

/** One block from every plan and level, and the coach's own layouts. */
const LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];
const BLOCKS: Array<[string, Partial<PlannerInput>]> = [
  ...PLAN_TEMPLATES.flatMap(t => LEVELS.filter(x => t.levels[x]).map(experience => [`${t.id} ${experience}`, {
    templateId: t.id, experience, barbell: true, equipmentAccess: t.equipment[0],
    goal: Object.keys(t.goals)[0] as PlannerInput['goal'],
    daysPerWeek: Number(Object.keys((experience === 'beginner' ? t.beginnerLayouts : null) ?? t.layouts)[0]),
    ...(t.focusMuscle ? { priorityMuscles: [t.focusMuscle] } : {}),
  }] as [string, Partial<PlannerInput>])),
  ...LEVELS.flatMap(experience => ([3, 4, 5] as const).map(daysPerWeek => [`coach ${experience} ${daysPerWeek}`, { experience, daysPerWeek }] as [string, Partial<PlannerInput>])),
];

describe('changeWeek — when the change comes', () => {
  it('is the second half of the hard weeks, whatever easy week the block opens with', () => {
    expect(changeWeek(SIX)).toBe(4);
    expect(changeWeek(['intro', A, A, A, I, D])).toBe(4);
    expect(changeWeek([A, A, A, A, I, I, I, D])).toBe(5);
  });

  it('never leaves a version too short to progress in, or lands on the peak week', () => {
    expect(changeWeek([A, A, I, D])).toBeNull();
    expect(changeWeek([])).toBeNull();
    expect(changeWeek([A, I, 'peak', 'peak'])).toBeNull();
  });
});

describe('planVariations', () => {
  it('gives the second day of a lift another grip, and leaves the first alone', () => {
    const days = [day(1, ex('lat-pull-down'), ex('seated-cable-row')), day(2, ex('lat-pull-down'), ex('seated-cable-row'))];
    const second = planVariations(days, [A, A], 'intermediate');
    expect(days[0].exercises.map(e => e.grip)).toEqual([undefined, undefined]);
    expect(days[1].exercises.map(e => e.grip)).toEqual(['close', 'wide']);
    expect(second).toEqual([
      { dayId: 2, exerciseId: 'lat-pull-down', firstDayId: 1 }, { dayId: 2, exerciseId: 'seated-cable-row', firstDayId: 1 },
    ]);
  });

  it('gives a workout one lift one side at a time and one done another way', () => {
    const days = [day(1, ex('barbell-back-squat', { main: true }), ex('leg-extension'), ex('lying-leg-curl'), ex('standing-calf-raises'))];
    planVariations(days, SIX, 'intermediate');
    expect(changesOf(days[0])).toEqual([['leg-extension', { limb: 'single-leg' }], ['standing-calf-raises', { technique: 'paused' }]]);
  });

  it('gives a new lifter one change a workout and no second grip', () => {
    const days = [day(1, ex('lat-pull-down'), ex('leg-extension')), day(2, ex('lat-pull-down'))];
    planVariations(days, SIX, 'beginner');
    expect(changesOf(days[0])).toEqual([['leg-extension', { limb: 'single-leg' }]]);
    expect(days[1].exercises[0].grip).toBeUndefined();
  });

  it('keeps a pair of dumbbells a pair: one side at a time is for a load both sides share', () => {
    const days = [day(1, ex('dumbbell-lateral-raises'))];
    planVariations(days, SIX, 'advanced');
    expect(days[0].exercises[0].later?.limb).toBeUndefined();
  });

  it('changes a lift the same way on every day it is trained plain', () => {
    const days = [day(1, ex('leg-extension')), day(2, ex('leg-extension'))];
    planVariations(days, SIX, 'intermediate');
    expect(changesOf(days[1])).toEqual(changesOf(days[0]));
    expect(changesOf(days[0])).toHaveLength(1);
  });

  it('leaves alone main lifts, lifts with the plan\'s own loading, and ones already done some way', () => {
    const days = [day(1,
      ex('leg-extension', { main: true }), ex('lying-leg-curl', { loading: 'tier3' }), ex('leg-press', { technique: 'paused' }),
      ex('standing-calf-raises', { weeks: [1, 3] }))];
    const before = JSON.stringify(days);
    planVariations(days, SIX, 'advanced');
    expect(JSON.stringify(days)).toBe(before);
  });
});

describe('every plan, as built', () => {
  it.each(BLOCKS)('%s changes only its smaller exercises, once, to something they can do', (_, over) => {
    const p = plan(over);
    const beginner = over.experience === 'beginner';
    const slots = (over.templateId ? Object.values(planTemplate(over.templateId)!.layouts).flat().flatMap(d => d.slots) : []);
    const authored = new Set(slots.filter(s => s.later).flatMap(s => s.preferIds!));
    for (const d of p.days) {
      const changing = d.exercises.filter(e => e.later);
      expect(changing.filter(e => !authored.has(e.id)).length).toBeLessThanOrEqual(beginner ? 1 : 2);
      expect(changing.filter(e => e.later!.limb).length).toBeLessThanOrEqual(1);
      for (const e of d.exercises) {
        const o = variationOptionsFor(e.id, e.name);
        for (const v of [styleOf(e), styleOf(e.later ?? {})]) expect(offeredVariation(e.id, e.name, v), e.id).toEqual(v);
        if (e.main && !authored.has(e.id)) expect(e.later, e.id).toBeUndefined();
        if (e.loading) expect(e.later, e.id).toBeUndefined();
        if (e.later) {
          expect(sameVariation(e, e.later), e.id).toBe(false);
          expect(e.later.week, e.id).toBe(changeWeek(p.phases));
          expect(o.techniques.length + o.grips.length + o.limbs.length).toBeGreaterThan(0);
        }
      }
    }
    // Said once, on the timeline the athlete reviews
    expect(p.phaseNotes.filter(n => n.startsWith('From week'))).toEqual([changeNote(p.days)].filter(Boolean));
  });

  it('leaves a sport block exactly as its templates have it', () => {
    const p = plan({
      goal: 'sport-support', daysPerWeek: 2,
      sport: { sport: 'running', event: 'run-half', proximity: 'far', load: 'moderate', weakLink: 'even', niggles: [] },
    });
    expect(p.days.flatMap(d => d.exercises).filter(e => e.later || hasVariation(e))).toEqual([]);
  });

  it('keeps every change out of a block too short for one', () => {
    expect(plan({ weeks: 4 }).days.flatMap(d => d.exercises).some(e => e.later)).toBe(false);
  });

  it('explains a second-day grip and leaves the authored plans their own', () => {
    const ppl = plan({ templateId: 'push-pull-legs', daysPerWeek: 6 });
    const pull = ppl.days[3];
    expect(pull.exercises.map(slotDisplayName)).toContain('Close Grip Lat Pull Down');
    expect(ppl.decisions.find(d => d.dayId === pull.id && d.exerciseId === 'lat-pull-down')?.reason).toMatch(/same exercise as Day 1 with another grip/);
    // Nippard's pulldown: his two grips, half a block each
    const lean = plan({ templateId: 'minimalist-upper-lower', experience: 'beginner' });
    const pulldown = lean.days[0].exercises.find(e => e.id === 'lat-pull-down')!;
    expect(laterLabel(pulldown)).toBe(`From week ${changeWeek(lean.phases)}: Underhand Grip Lat Pull Down`);
    expect(lean.phaseNotes.find(n => n.startsWith('From week'))).toMatch(/Everything else stays the same/);
  });

  it('gives back the close-grip bench the published plans were written with', () => {
    const names = (templateId: PlanTemplateId, daysPerWeek: number, equipmentAccess: PlannerInput['equipmentAccess'] = 'full-gym') =>
      plan({ templateId, daysPerWeek, equipmentAccess, experience: 'advanced', goal: 'strength' }).days.flatMap(d => d.exercises.map(slotDisplayName));
    expect(names('five-day-hybrid', 5)).toContain('Close Grip Flat Barbell Bench Press');
    expect(names('powerlifting-base', 4)).toContain('Close Grip Smith Machine Bench Press');
    expect(names('advanced-power-size', 5)).toContain('Close Grip Lat Pull Down');
  });
});

describe('dayForWeek with a planned change', () => {
  const d = day(1, ex('leg-extension', { technique: 'paused', later: { week: 4, limb: 'single-leg' } }), ex('barbell-back-squat'));

  it('switches the whole way of doing it from that week on, and only then', () => {
    expect(dayForWeek(d, 2)).toBe(d);
    const after = dayForWeek(d, 3).exercises[0];
    expect(slotDisplayName(after)).toBe('Single Leg Leg Extension');
    expect(dayForWeek(dayForWeek(d, 3), 3).exercises).toEqual(dayForWeek(d, 3).exercises);
    expect(d.exercises[0].technique).toBe('paused');
  });
});
