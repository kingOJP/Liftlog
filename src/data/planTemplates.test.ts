import { describe, it, expect, beforeEach } from 'vitest';
import { BEGINNER_MAX_DAYS, PLAN_TEMPLATES, matchTemplates, planChoices, planTemplate, templateLayout } from './planTemplates';
import type { PlanTemplate, TemplateQuery } from './planTemplates';
import { buildPlanProposal, projectWeeklySets } from './planner';
import type { PlannerInput } from './planner';
import { HIGH_VOLUME_BUFFER } from './coach';
import { volumeTargetFor } from './analytics';
import { EXERCISE_MAP, difficultyFor, unitFor } from './exercises';
import type { EquipmentAccess, ExperienceLevel, Goal } from './plan';

beforeEach(() => localStorage.clear());

const LEVELS: ExperienceLevel[] = ['beginner', 'intermediate', 'advanced'];

const inputFor = (t: PlanTemplate, days: number, experience: ExperienceLevel, equipmentAccess: EquipmentAccess): PlannerInput => ({
  goal: Object.keys(t.goals)[0] as Goal,
  daysPerWeek: days, weeks: 8, includeDeload: true, openWithRecovery: false, startDate: '2026-03-02', notes: '',
  experience, equipmentAccess, templateId: t.id,
  ...(t.barbell && experience === 'beginner' ? { barbell: true } : {}),
  ...(t.focusMuscle ? { priorityMuscles: [t.focusMuscle] } : {}),
});

/** Every combination of answers a plan can be matched to. */
const COMBOS = PLAN_TEMPLATES.flatMap(t => LEVELS.filter(x => t.levels[x]).flatMap(x =>
  [2, 3, 4, 5, 6].filter(d => templateLayout(t, d, x)).flatMap(d => t.equipment.map(e => ({ t, x, d, e })))));
const label = (c: (typeof COMBOS)[number]) => `${c.t.id} ${c.d}d ${c.x} ${c.e}`;
const slotsOf = (t: PlanTemplate) =>
  [...Object.values(t.layouts), ...Object.values(t.beginnerLayouts ?? {})].flat().flatMap(d => d.slots);

describe('plan data', () => {
  it('names only catalog exercises that train the slot', () => {
    for (const t of PLAN_TEMPLATES) for (const s of slotsOf(t)) for (const id of s.preferIds!) {
      expect(EXERCISE_MAP.get(id), `${t.id}: ${id}`).toBeDefined();
    }
  });

  it('lists its days in the order of its own layout key', () => {
    for (const t of PLAN_TEMPLATES) for (const [days, layout] of Object.entries({ ...t.layouts, ...t.beginnerLayouts })) {
      expect(layout.length, `${t.id} ${days}`).toBe(Number(days));
    }
  });
});

describe('a block built from each plan', () => {
  it.each(COMBOS.map(c => [label(c), c] as const))('%s holds together', (_, { t, x, d, e }) => {
    const p = buildPlanProposal(inputFor(t, d, x, e), [], null, null);
    expect(p.splitName).toBe(t.name);
    expect(p.days).toHaveLength(Math.min(d, x === 'beginner' ? BEGINNER_MAX_DAYS : 6));

    // Nothing the athlete would have to fix by hand: no empty slot, no muscle
    // over the ceiling, no session longer than promised.
    expect(p.warnings.filter(w => !w.startsWith('You picked'))).toEqual([]);

    const ceiling = volumeTargetFor(p.input.goal, x).high + HIGH_VOLUME_BUFFER;
    for (const [muscle, sets] of projectWeeklySets(p.days)) {
      if (!t.asWritten) expect(sets, muscle).toBeLessThanOrEqual(ceiling);
    }

    for (const day of p.days) {
      const ids = day.exercises.map(ex => ex.id);
      expect(new Set(ids).size, `${day.label} repeats an exercise`).toBe(ids.length);
      for (const ex of day.exercises) {
        const def = EXERCISE_MAP.get(ex.id)!;
        if (x === 'beginner') {
          if (!t.barbell) expect(difficultyFor(ex.id), ex.id).toBe('beginner');
          if (!t.barbell) expect(def.weightType, ex.id).not.toBe('Barbell');
          expect(ex.repLow!, ex.id).toBeGreaterThanOrEqual(5);
        }
        // A plank's 60 is seconds; nobody is asked for 60 reps of a fallback
        if (unitFor(ex.id) !== 'seconds') expect(ex.repHigh!, ex.id).toBeLessThanOrEqual(30);
      }
    }
  });

  it('says when a lift is the original and what it stands in for when it is not', () => {
    const p = buildPlanProposal(inputFor(planTemplate('power-size')!, 4, 'intermediate', 'full-gym'), [], null, null);
    const reasons = new Map(p.decisions.map(x => [x.exerciseId, x.reason]));
    expect(reasons.get('flat-barbell-bench-press')).toBe('Straight from PHUL.');
    expect(reasons.get('hack-squat')).toMatch(/^Takes the place of Front Squat in PHUL/);
  });

  it('keeps slow negatives in short sets even where the plan asks for fifteens', () => {
    const p = buildPlanProposal(inputFor(planTemplate('lean-strong')!, 2, 'beginner', 'minimal'), [], null, null);
    const negatives = p.days.flatMap(d => d.exercises).find(e => e.id === 'negative-pull-ups')!;
    expect(negatives).toMatchObject({ repLow: 5, repHigh: 8 });
  });

  it('falls back to its own split when the plan is not written for those days', () => {
    const p = buildPlanProposal(inputFor(planTemplate('power-size')!, 6, 'advanced', 'full-gym'), [], null, null);
    expect(p.splitName).toBe('Push / Pull / Legs ×2');
  });

  it('still guarantees the lift the block is designed around', () => {
    const p = buildPlanProposal(
      { ...inputFor(planTemplate('classic-upper-lower')!, 4, 'intermediate', 'full-gym'), focusExerciseIds: ['conventional-deadlift'] }, [], null, null);
    expect(p.days.flatMap(d => d.exercises).find(e => e.id === 'conventional-deadlift')?.main).toBe(true);
  });
});

describe('plans that bring their own loading', () => {
  const build = (id: PlanTemplate['id'], days: number, extra: Partial<PlannerInput> = {}) => {
    const t = planTemplate(id)!;
    return buildPlanProposal({ ...inputFor(t, days, Object.keys(t.levels)[0] as ExperienceLevel, 'full-gym'), ...extra }, [], null, null);
  };
  const loadings = (p: ReturnType<typeof build>) => p.days.flatMap(d => d.exercises).flatMap(e => e.loading ?? []);

  it('puts every rule on the lift the author wrote it for', () => {
    for (const t of PLAN_TEMPLATES) for (const days of Object.keys(t.layouts).map(Number)) {
      const p = build(t.id, days);
      expect(loadings(p), `${t.id} ${days}`).toEqual(t.layouts[days]!.flatMap(d => d.slots).flatMap(s => s.loading ?? []));
    }
  });

  it('gives the lift to the coach when another one has to fill the slot', () => {
    const p = build('barbell-basics', 3, { injuryAreas: ['knee'] });
    const squats = p.days.flatMap(d => d.exercises).filter(e => e.id === 'barbell-back-squat');
    expect(squats).toEqual([]);
    expect(loadings(p).length).toBeGreaterThan(0);
  });

  it('runs a cycle for its own number of weeks and says so', () => {
    const p = build('heavy-volume', 4);
    expect(p.phases).toHaveLength(7);
    expect(p.phaseNotes[0]).toContain('7 weeks rather than the 8 you picked');
  });

  it('does not drop a repeat back to opening weights, but keeps a wave going', () => {
    const again = build('barbell-basics', 3, { previousTemplateId: 'barbell-basics' });
    expect(loadings(again)).toEqual([]);
    expect(again.progression).toContain('already run the opening weeks');
    expect(loadings(build('heavy-volume', 4, { previousTemplateId: 'heavy-volume' }))).toHaveLength(4);
    expect(loadings(build('advanced-power-size', 5, { previousTemplateId: 'advanced-power-size' }))).toHaveLength(3);
  });

  it('opens a plan that starts light without an extra easy week', () => {
    expect(build('barbell-basics', 3).phases[0]).toBe('accumulation');
  });

  it('leaves the author\'s set counts alone and says so', () => {
    const p = build('push-pull-legs', 6, { priorityMuscles: ['Chest'] });
    expect(p.days[1].exercises.find(e => e.id === 'dumbbell-lateral-raises')?.sets).toBe(6);
    expect(p.guidanceNotes.join(' ')).toMatch(/Chest gets no extra sets/);
    expect(p.guidanceNotes.join(' ')).toMatch(/weekly sets\. That is how Push \/ Pull \/ Legs is written/);
  });
});

describe('matchTemplates', () => {
  const best = (q: Partial<TemplateQuery>) =>
    matchTemplates({ goal: 'hypertrophy', daysPerWeek: 4, experience: 'intermediate', ...q })[0]?.id;

  it('gives a two-day beginner a plan made for them', () => {
    expect(best({ daysPerWeek: 2, experience: 'beginner' })).toBe('first-steps');
  });

  it('gives a full-gym beginner on three or four days machine and dumbbell plans, with the coach\'s layout beside them', () => {
    for (const goal of ['hypertrophy', 'general'] as const) {
      const ids = (daysPerWeek: number) => planChoices({ goal, daysPerWeek, experience: 'beginner' }).map(c => c.templateId);
      expect(ids(3).slice(0, 2)).toEqual(['starter-push-pull-legs', null]);
      expect(ids(4)).toEqual(['starter-upper-lower', 'minimalist-upper-lower', null, 'dumbbell-full-body']);
    }
    const strength = (daysPerWeek: number) => planChoices({ goal: 'strength', daysPerWeek, experience: 'beginner' }).map(c => c.templateId);
    expect(strength(3).slice(0, 2)).toEqual([null, 'starter-push-pull-legs']);
    expect(strength(4)).toEqual([null, 'starter-upper-lower', 'minimalist-upper-lower', 'dumbbell-full-body']);
  });

  it('alternates the same two workouts in the A/B plan', () => {
    const p = buildPlanProposal(inputFor(planTemplate('starter-upper-lower')!, 4, 'beginner', 'full-gym'), [], null, null);
    const ids = p.days.map(d => d.exercises.map(e => e.id));
    expect(ids[2]).toEqual(ids[0]);
    expect(ids[3]).toEqual(ids[1]);
  });

  it('never offers a machine plan to someone without a full gym', () => {
    for (const equipmentAccess of ['home-rack', 'dumbbells-only', 'minimal'] as EquipmentAccess[]) for (const daysPerWeek of [3, 4]) {
      const ids = planChoices({ goal: 'general', daysPerWeek, experience: 'beginner', equipmentAccess }).map(c => c.templateId);
      expect(ids).not.toContain('starter-push-pull-legs');
      expect(ids).not.toContain('starter-upper-lower');
      expect(ids).not.toContain('minimalist-upper-lower');
    }
  });

  it('separates the two four-day plans by level and goal', () => {
    expect(best({})).toBe('classic-upper-lower');
    expect(best({ experience: 'advanced' })).toBe('power-size');
    expect(best({ goal: 'strength' })).toBe('heavy-volume');
    expect(best({ goal: 'strength', experience: 'advanced' })).toBe('powerlifting-peak');
  });

  it('offers a beginner barbell plans only when they say they know the lifts', () => {
    const q = { goal: 'strength', daysPerWeek: 3, experience: 'beginner' } as const;
    expect(best(q)).toBeUndefined();
    expect(best({ ...q, barbell: false })).toBeUndefined();
    expect(best({ ...q, barbell: true })).toBe('barbell-basics');
    expect(planChoices(q).some(c => planTemplate(c.templateId)?.barbell)).toBe(false);
  });

  it('uses one fat-loss plan for every schedule and every kit', () => {
    for (const daysPerWeek of [2, 3, 4, 5]) for (const equipmentAccess of ['full-gym', 'minimal'] as EquipmentAccess[]) {
      expect(best({ goal: 'fat-loss', daysPerWeek, equipmentAccess })).toBe('lean-strong');
    }
  });

  it('follows the equipment', () => {
    expect(best({ daysPerWeek: 3, equipmentAccess: 'minimal' })).toBe('bodyweight-full-body');
    expect(best({ daysPerWeek: 3, equipmentAccess: 'dumbbells-only' })).toBe('dumbbell-full-body');
  });

  it('offers the glute plan only when glutes are the priority, not one of many', () => {
    expect(best({ priorityMuscles: ['Glutes'] })).toBe('glute-focus');
    expect(best({})).not.toBe('glute-focus');
    expect(best({ priorityMuscles: ['Glutes', 'Delts', 'Chest'] })).not.toBe('glute-focus');
  });

  it('leaves the coach its own split where no plan fits yet', () => {
    expect(best({ daysPerWeek: 6, goal: 'fat-loss' })).toBeUndefined();
    expect(best({ daysPerWeek: 6, equipmentAccess: 'minimal' })).toBeUndefined();
    expect(best({ goal: 'sport-support' })).toBeUndefined();
  });
});

describe('planChoices', () => {
  const GOALS: Goal[] = ['hypertrophy', 'strength', 'fat-loss', 'general', 'athletic'];
  const ACCESS: EquipmentAccess[] = ['full-gym', 'home-rack', 'dumbbells-only', 'minimal'];
  const queries: TemplateQuery[] = GOALS.flatMap(goal => LEVELS.flatMap(experience => ACCESS.flatMap(equipmentAccess =>
    [2, 3, 4, 5, 6].map(daysPerWeek => ({ goal, experience, equipmentAccess, daysPerWeek })))));

  it('always shows a beginner with a gym or a rack the dumbbell plan, and never first', () => {
    for (const goal of GOALS) for (const equipmentAccess of ['full-gym', 'home-rack'] as EquipmentAccess[]) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
      const q = { goal, daysPerWeek, experience: 'beginner', equipmentAccess } as const;
      const at = planChoices(q).findIndex(c => c.templateId === 'dumbbell-full-body');
      expect(at, JSON.stringify(q)).toBeGreaterThan(0);
      expect(planChoices(q)[at].note).toContain('no waiting for a machine');
    }
  });

  it('keeps the dumbbell plan to dumbbells in a full gym', () => {
    const p = buildPlanProposal(inputFor(planTemplate('dumbbell-full-body')!, 3, 'beginner', 'full-gym'), [], null, null);
    const kit = p.days.flatMap(d => d.exercises).map(e => EXERCISE_MAP.get(e.id)!.weightType);
    expect(new Set(kit)).toEqual(new Set(['Dumbbell', 'Bodyweight']));
  });

  it('always offers three different plans, recommended first, and at most the dumbbell plan besides', () => {
    for (const q of queries) {
      const c = planChoices(q);
      const name = JSON.stringify(q);
      expect(c.length, name).toBeGreaterThanOrEqual(3);
      expect(c.slice(3).every(x => q.experience === 'beginner' && x.templateId === 'dumbbell-full-body'), name).toBe(true);
      expect(new Set(c.map(x => `${x.templateId}@${x.daysPerWeek}`)).size, name).toBe(c.length);
      expect(c[0].templateId, name).toBe(matchTemplates(q)[0]?.id ?? null);
      expect(c[0].daysPerWeek, name).toBe(q.daysPerWeek);
      for (const x of c) expect(x.note.length, name).toBeGreaterThan(0);
    }
  });

  it('never compromises on level or on equipment the athlete lacks', () => {
    for (const q of queries) for (const c of planChoices(q)) {
      const t = planTemplate(c.templateId);
      if (!t) continue;
      expect(t.levels[q.experience], `${t.id} for ${JSON.stringify(q)}`).toBeDefined();
      expect(templateLayout(t, c.daysPerWeek, q.experience)).not.toBeNull();
      if (q.equipmentAccess === 'dumbbells-only' || q.equipmentAccess === 'minimal') {
        expect(t.equipment, JSON.stringify(q)).toContain(q.equipmentAccess);
      }
    }
  });

  it('says so when a plan trains on a different number of days', () => {
    const five = planChoices({ goal: 'hypertrophy', daysPerWeek: 5, experience: 'intermediate' });
    expect(five.find(c => c.templateId === 'classic-upper-lower')?.note).toContain('4 days a week instead of 5');
    // A beginner who picks six is planned at four, so the comparison is with four
    const six = planChoices({ goal: 'hypertrophy', daysPerWeek: 6, experience: 'beginner', equipmentAccess: 'home-rack' });
    expect(six.find(c => c.templateId === 'dumbbell-full-body')?.note).toContain('3 days a week instead of 4');
  });

  it('says so when a plan was written for another goal', () => {
    const c = planChoices({ goal: 'fat-loss', daysPerWeek: 4, experience: 'intermediate' });
    expect(c.find(x => x.templateId === 'classic-upper-lower')?.note).toBe('Written for general fitness rather than fat loss.');
  });

  it('has nothing to compare for a sport-support block', () => {
    expect(planChoices({ goal: 'sport-support', daysPerWeek: 3, experience: 'intermediate' })).toEqual([]);
  });
});
