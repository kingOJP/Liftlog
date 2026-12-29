import { describe, it, expect, beforeEach } from 'vitest';
import { BEGINNER_MAX_DAYS, PLAN_TEMPLATES, TIME_GRACE_MIN, matchTemplates, planChoices, planTemplate, templateLayout } from './planTemplates';
import type { PlanTemplate, TemplateQuery } from './planTemplates';
import { buildPlanProposal, projectWeeklySets } from './planner';
import type { PlannerInput } from './planner';
import { HIGH_VOLUME_BUFFER } from './coach';
import { buildSnapshot, volumeTargetFor } from './analytics';
import type { Session, SetLog } from '../db/database';
import { addToExerciseLibrary } from './programStore';
import { EXERCISE_MAP, difficultyFor, unitFor } from './exercises';
import { limbOptionsFor } from './variations';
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

describe('how big a workout is', () => {
  const MOST = { beginner: { exercises: 5, sets: 15 }, intermediate: { exercises: 6, sets: 18 } };
  const levels = ['beginner', 'intermediate'] as const;

  it.each(COMBOS.filter(c => c.x !== 'advanced' && !c.t.asWritten).map(c => [label(c), c] as const))('%s', (_, { t, x, d, e }) => {
    for (const day of buildPlanProposal(inputFor(t, d, x, e), [], null, null).days) {
      const most = MOST[x as 'beginner' | 'intermediate'];
      expect(day.exercises.length, day.label).toBeLessThanOrEqual(most.exercises);
      expect(day.exercises.reduce((n, ex) => n + ex.sets, 0), day.label).toBeLessThanOrEqual(most.sets);
    }
  });

  it('holds for the coach\'s own layouts', () => {
    for (const experience of levels) for (const goal of ['hypertrophy', 'general', 'fat-loss', 'strength'] as const) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
      const p = buildPlanProposal({ ...inputFor(PLAN_TEMPLATES[0], daysPerWeek, experience, 'full-gym'), goal, priorityMuscles: [], templateId: undefined }, [], null, null);
      for (const day of p.days) {
        expect(day.exercises.length, `${experience} ${goal} ${daysPerWeek}d`).toBeLessThanOrEqual(MOST[experience].exercises);
      }
    }
  });

  it('gives an intermediate one barbell lift to open each Classic Upper / Lower leg day, and an advanced lifter both', () => {
    const legs = (x: ExperienceLevel) => buildPlanProposal(inputFor(planTemplate('classic-upper-lower')!, 4, x, 'full-gym'), [], null, null)
      .days.filter(d => d.muscleGroups.startsWith('Lower')).map(d => d.exercises.map(e => e.id));
    expect(legs('intermediate').map(d => d[0])).toEqual(['barbell-back-squat', 'romanian-deadlifts']);
    for (const d of legs('intermediate')) expect(d.filter(id => ['barbell-back-squat', 'romanian-deadlifts'].includes(id))).toHaveLength(1);
    for (const d of legs('advanced')) expect(d.slice(0, 2)).toEqual(['barbell-back-squat', 'romanian-deadlifts']);
  });

  it('names what it left out, so it can be put back', () => {
    const notes = (x: ExperienceLevel) => buildPlanProposal(inputFor(planTemplate('power-size')!, 4, x, 'full-gym'), [], null, null).guidanceNotes.join(' ');
    expect(notes('intermediate')).toMatch(/PHUL has more in it than this.*Leg Press \(Day 2\)/);
    expect(notes('advanced')).not.toMatch(/has more in it/);
  });

  it('says it once when a lift is left out of every day', () => {
    const [note] = buildPlanProposal(inputFor(planTemplate('bodyweight-full-body')!, 3, 'intermediate', 'minimal'), [], null, null)
      .guidanceNotes.filter(n => /has more in it/.test(n));
    expect(note).toMatch(/^The Recommended Routine has more/);
    expect(note.match(/Parallel Bar Dip/g)).toHaveLength(1);
    expect(note).not.toContain('(Day');
  });
});

describe('time in the gym', () => {
  const timed = (id: string, d: number, x: ExperienceLevel, sessionMinutes: number, extra: Partial<PlannerInput> = {}) =>
    buildPlanProposal({ ...inputFor(planTemplate(id as never)!, d, x, 'full-gym'), sessionMinutes, ...extra }, [], null, null);
  const setsOf = (d: { exercises: { sets: number }[] }) => d.exercises.reduce((n, e) => n + e.sets, 0);

  it.each([30, 45, 60, 75])('cuts every workout to about %i minutes', minutes => {
    for (const [id, d, x] of [['classic-upper-lower', 4, 'advanced'], ['five-day-hybrid', 5, 'intermediate'], ['starter-push-pull-legs', 3, 'beginner']] as const) {
      const p = timed(id, d, x, minutes);
      expect(p.longestWorkout, id).toBeLessThanOrEqual(minutes + TIME_GRACE_MIN);
      expect(p.warnings.filter(w => w.includes('minutes'))).toEqual([]);
      for (const day of p.days) expect(day.exercises.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives up the small work first and keeps the big lifts and the flagged muscle', () => {
    const p = timed('classic-upper-lower', 4, 'intermediate', 30, { priorityMuscles: ['Biceps'] });
    expect(p.days[0].exercises[0].id).toBe('barbell-back-squat');
    expect(p.days[1].exercises.some(e => EXERCISE_MAP.get(e.id)!.primaryMuscle === 'Biceps')).toBe(true);
    expect(p.days[1].exercises.filter(e => e.main).length).toBeGreaterThan(0);
    // Nothing the review lists is missing from the days
    expect(p.decisions.length).toBe(p.days.reduce((n, day) => n + day.exercises.length, 0));
    expect(p.guidanceNotes.join(' ')).toMatch(/Kept to about 30 minutes a workout by leaving out/);
  });

  it('leaves a plan that already fits alone', () => {
    const p = timed('starter-push-pull-legs', 3, 'beginner', 60);
    expect(p.days.map(setsOf)).toEqual(buildPlanProposal(inputFor(planTemplate('starter-push-pull-legs')!, 3, 'beginner', 'full-gym'), [], null, null).days.map(setsOf));
    expect(p.guidanceNotes.join(' ')).not.toMatch(/minutes a workout/);
  });

  it('does not offer a plan that has to run longer than the answer', () => {
    const q: TemplateQuery = { goal: 'hypertrophy', daysPerWeek: 6, experience: 'intermediate', equipmentAccess: 'full-gym' };
    expect(matchTemplates(q)[0].id).toBe('push-pull-legs');
    expect(matchTemplates({ ...q, sessionMinutes: 45 }).map(t => t.id)).not.toContain('push-pull-legs');
    expect(matchTemplates({ ...q, sessionMinutes: 120 })[0].id).toBe('push-pull-legs');
    // Everything on offer fits, whichever length was asked for
    for (const sessionMinutes of [30, 45, 60, 75]) for (const x of LEVELS) for (const goal of ['strength', 'hypertrophy'] as const) {
      for (const c of planChoices({ goal, daysPerWeek: 4, experience: x, equipmentAccess: 'full-gym', sessionMinutes, barbell: true })) {
        const p = buildPlanProposal({ ...inputFor(PLAN_TEMPLATES[0], c.daysPerWeek ?? 4, x, 'full-gym'), goal, priorityMuscles: [], templateId: c.templateId ?? undefined, barbell: true, sessionMinutes }, [], null, null);
        expect(p.longestWorkout, `${c.templateId} ${x} ${sessionMinutes}`).toBeLessThanOrEqual(sessionMinutes + TIME_GRACE_MIN);
      }
    }
  });
});

describe('the plan is the bounds', () => {
  // Someone whose last block was all barbells and dumbbells
  const PAST = ['chest-supported-db-row', 'bent-over-db-row', 'dumbbell-bench-press', 'bulgarian-split-squat', 'barbell-back-squat',
    'romanian-deadlifts', 'dumbbell-rdl', 'lat-pull-down', 'dumbbell-floor-press', 'pallof-press', 'cable-crunch'];
  const program = [{ id: 1, label: 'Old', muscleGroups: '', exercises: PAST.map(id => ({ id, name: EXERCISE_MAP.get(id)!.name, sets: 3, repLow: 8, repHigh: 12 })) }];
  const history = () => {
    const sessions: Session[] = []; const logs: SetLog[] = [];
    for (let s = 1; s <= 8; s++) {
      const at = new Date('2026-05-01T12:00:00').getTime() + s * 3 * 86_400_000;
      sessions.push({ id: s, dayId: 1, weekNumber: 1, startedAt: at, completedAt: at + 3_600_000 });
      PAST.forEach((exerciseId, order) => { for (let n = 1; n <= 3; n++) logs.push({ id: logs.length + 1, sessionId: s, exerciseId, setNumber: n, weight: 40 + 5 * s, reps: 10, order }); });
    }
    return buildSnapshot(sessions, logs);
  };
  const withPast = (id: string, d: number, x: ExperienceLevel, e: EquipmentAccess) =>
    buildPlanProposal(inputFor(planTemplate(id as never)!, d, x, e), program, history(), null);

  it.each(LEVELS)('keeps a bodyweight plan bodyweight for a %s who trained with weights last block', x => {
    for (const p of [withPast('bodyweight-full-body', 3, x, 'minimal'), buildPlanProposal(inputFor(planTemplate('bodyweight-full-body')!, 3, x, 'minimal'), [], null, null)]) {
      for (const day of p.days) {
        expect(day.exercises.length).toBeGreaterThanOrEqual(5);
        for (const e of day.exercises) expect(['Bodyweight', 'Resistance Band'], e.id).toContain(EXERCISE_MAP.get(e.id)!.weightType);
      }
    }
  });

  it('keeps the dumbbell plan to dumbbells in a full gym', () => {
    for (const day of withPast('dumbbell-full-body', 3, 'beginner', 'full-gym').days) for (const e of day.exercises) {
      expect(['Bodyweight', 'Dumbbell'], e.id).toContain(EXERCISE_MAP.get(e.id)!.weightType);
    }
  });

  it('fills every slot from the plan\'s own list whenever one of its lifts can be done', () => {
    for (const t of PLAN_TEMPLATES.filter(t => t.equipment.includes('full-gym'))) for (const d of [2, 3, 4, 5, 6]) {
      const layout = templateLayout(t, d, 'advanced');
      if (!layout || !t.levels.advanced) continue;
      const p = withPast(t.id, d, 'advanced', 'full-gym');
      p.days.forEach((day, i) => {
        const allowed = new Set(layout[i].slots.flatMap(s => s.preferIds!));
        for (const e of day.exercises) expect(allowed.has(e.id), `${t.id} ${day.label}: ${e.id}`).toBe(true);
      });
    }
  });

  it('lets history choose between the lifts the plan allows, but not on its heavy ones', () => {
    const p = withPast('power-size', 4, 'intermediate', 'full-gym');
    const upper = p.days[0].exercises.map(e => e.id);
    // PHUL's heavy sets of 3-5 stay on the bar, whatever was trained last block
    expect(upper.slice(0, 2)).toEqual(['flat-barbell-bench-press', 'barbell-rows']);
    const swapped = p.decisions.find(d => /^Takes the place of .* You already train it/.test(d.reason));
    expect(swapped).toBeDefined();
  });

  it('finds the athlete\'s own copy of a catalog lift', () => {
    const own = 'lat-pull-down-1782325116469';
    addToExerciseLibrary({ id: own, name: 'Lat Pull Down' });
    const at = new Date('2026-05-01T12:00:00').getTime();
    const logged = buildSnapshot([{ id: 1, dayId: 1, weekNumber: 1, startedAt: at, completedAt: at + 3_600_000 }], [{ id: 1, sessionId: 1, exerciseId: own, setNumber: 1, weight: 100, reps: 10 }]);
    const p = buildPlanProposal(inputFor(planTemplate('starter-push-pull-legs')!, 3, 'beginner', 'full-gym'), [], logged, null);
    expect(p.days.flatMap(d => d.exercises.map(e => e.id))).toContain(own);
  });

  it('offers the bodyweight plan only to someone without weights', () => {
    for (const equipmentAccess of ['full-gym', 'home-rack', 'dumbbells-only'] as const) for (const experience of LEVELS) for (const daysPerWeek of [2, 3, 4]) {
      expect(planChoices({ goal: 'hypertrophy', daysPerWeek, experience, equipmentAccess }).map(c => c.templateId)).not.toContain('bodyweight-full-body');
    }
    expect(planChoices({ goal: 'hypertrophy', daysPerWeek: 3, experience: 'beginner', equipmentAccess: 'minimal' })[0].templateId).toBe('bodyweight-full-body');
  });
});

describe('the functional strength plans', () => {
  const FUNCTIONAL = ['every-direction', 'kettlebell-strength'] as const;
  const built = (id: (typeof FUNCTIONAL)[number], d: number, x: ExperienceLevel, e: EquipmentAccess = 'full-gym') =>
    buildPlanProposal(inputFor(planTemplate(id)!, d, x, e), [], null, null);
  const patterns = (p: ReturnType<typeof built>) =>
    new Set(p.days.flatMap(d => d.exercises.map(ex => EXERCISE_MAP.get(ex.id)!.workoutType)));

  it('are what someone asking for functional strength gets, whatever they have to train with', () => {
    for (const experience of LEVELS) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
      const first = (equipmentAccess: EquipmentAccess) => planChoices({ goal: 'athletic', daysPerWeek, experience, equipmentAccess })[0].templateId;
      expect([first('full-gym'), first('home-rack')]).toEqual(['every-direction', 'every-direction']);
      expect([first('dumbbells-only'), first('minimal')]).toEqual(['kettlebell-strength', 'kettlebell-strength']);
    }
  });

  it('trains every movement the goal is about each week: two legs, one leg, sideways, turning and carrying', () => {
    const SIDEWAYS = ['cossack-squat', 'lateral-lunges', 'lateral-step-up'];
    for (const id of FUNCTIONAL) for (const x of LEVELS) for (const d of [2, 3, 4, 5, 6]) {
      const p = built(id, d, x);
      const seen = patterns(p);
      for (const pattern of ['Squat', 'Hip Hinge', 'Row', 'Carry'] as const) expect(seen, `${id} ${d}d ${x}`).toContain(pattern);
      expect(seen.has('Rotation') || seen.has('Anti-Rotation')).toBe(true);
      expect(p.days.flatMap(day => day.exercises).some(e => SIDEWAYS.includes(e.id)), `${id} ${d}d ${x} sideways`).toBe(true);
    }
  });

  it('opens a workout with something explosive from the intermediate level, and never for a beginner', () => {
    for (const id of FUNCTIONAL) {
      for (const x of ['intermediate', 'advanced'] as const) for (const day of built(id, 3, x).days) {
        expect(['Olympic Lift', 'Jump'], day.exercises[0].id).toContain(EXERCISE_MAP.get(day.exercises[0].id)!.workoutType);
      }
      expect(patterns(built(id, 4, 'beginner'))).not.toContain('Olympic Lift');
      expect(patterns(built(id, 4, 'beginner'))).not.toContain('Jump');
    }
  });

  it('doses a stand-in the way it is counted: a carry in seconds, a march in steps', () => {
    const march = (x: ExperienceLevel) => built('every-direction', 3, x).days[1].exercises.at(-1)!;
    expect(march('intermediate')).toMatchObject({ id: 'kettlebell-overhead-march', repLow: 10, repHigh: 16 });
    expect(march('beginner').id).toBe('farmer-carry');
    expect(march('beginner').repLow).toBeGreaterThanOrEqual(20);
  });

  it('only says "one side at a time" about an exercise done that way', () => {
    for (const id of FUNCTIONAL) for (const x of LEVELS) for (const d of [2, 3, 4, 5, 6]) for (const e of planTemplate(id)!.equipment) {
      const p = built(id, d, x, e);
      const oneSided = p.days.flatMap(day => day.exercises).filter(ex => p.decisions.some(dec => dec.exerciseId === ex.id && /^One side at a time/.test(dec.reason)));
      expect(oneSided.length).toBeGreaterThan(0);
      for (const ex of oneSided) {
        const def = EXERCISE_MAP.get(ex.id)!;
        const always = limbOptionsFor(def.workoutType, def.weightType, def.name, ex.id);
        expect(ex.limb === 'single-arm' || !always.includes('single-arm'), `${id} ${d}d ${x} ${e} ${ex.id}`).toBe(true);
      }
    }
  });

  it('are not offered to someone who asked for muscle or strength', () => {
    for (const goal of ['hypertrophy', 'strength', 'fat-loss'] as const) for (const experience of LEVELS) for (const daysPerWeek of [2, 3, 4, 5, 6]) {
      const ids = planChoices({ goal, daysPerWeek, experience, equipmentAccess: 'full-gym' }).map(c => c.templateId);
      for (const id of FUNCTIONAL) expect(ids).not.toContain(id);
    }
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
    // Arms take turns on the upper day; everything else repeats
    expect(ids[2].slice(0, -1)).toEqual(ids[0].slice(0, -1));
    expect(ids[2].slice(-1)).not.toEqual(ids[0].slice(-1));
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

describe('a program that runs beside the main one', () => {
  const query = (goal: Goal, x: Partial<TemplateQuery> = {}): TemplateQuery =>
    ({ goal, daysPerWeek: 2, experience: 'intermediate', equipmentAccess: 'full-gym', beside: true, ...x });

  it('is never offered a plan that counts block weeks, because it has none', () => {
    for (const goal of ['hypertrophy', 'strength', 'general', 'fat-loss', 'athletic'] as Goal[]) {
      for (const experience of ['beginner', 'intermediate', 'advanced'] as ExperienceLevel[]) for (const daysPerWeek of [2, 3, 4, 5]) {
        for (const c of planChoices(query(goal, { experience, daysPerWeek, barbell: true }))) {
          const t = c.templateId && planTemplate(c.templateId);
          if (!t) continue;
          const slots = Object.values(t.layouts).flat().flatMap(d => d!.slots);
          expect(slots.some(s => s.loading != null || s.weeks != null), `${t.id} for ${goal}`).toBe(false);
          expect(t.phases).toBeUndefined();
        }
      }
    }
  });

  it('is never offered a plan for the other kind of goal as a compromise', () => {
    for (const c of planChoices(query('athletic', { daysPerWeek: 3 }))) {
      if (c.templateId) expect(planTemplate(c.templateId)!.goals.athletic, c.templateId).toBeTruthy();
    }
  });

  const plan = (x: Partial<PlannerInput>) => buildPlanProposal({
    goal: 'athletic', daysPerWeek: 2, weeks: 6, includeDeload: true, openWithRecovery: true, startDate: '2026-06-01',
    notes: '', experience: 'intermediate', besideDays: 4, ...x,
  }, [], null);

  it('trains every day every week and changes nothing partway', () => {
    for (const p of [plan({ templateId: 'every-direction' }), plan({ goal: 'sport-support', sport: { sport: 'running', event: 'run-5k', proximity: 'soon', load: 'low', weakLink: 'even', niggles: [] }, daysPerWeek: 3 })]) {
      expect(p.days.length).toBeGreaterThan(1);
      expect(p.days.every(d => d.phases == null)).toBe(true);
      expect(p.days.flatMap(d => d.exercises).every(e => e.later == null && e.weeks == null && e.loading == null)).toBe(true);
      expect(p.phases).toEqual(['accumulation']);
      expect(`${p.intent} ${p.progression}`).not.toMatch(/deload|week \d|\d weeks/);
    }
  });

  it('says when both programs together are more lifting than a sport leaves room for', () => {
    const sport = { sport: 'running', event: 'run-half', proximity: 'mid', load: 'high', weakLink: 'even', niggles: [] } as const;
    const over = (besideDays: number) => plan({ goal: 'sport-support', sport: { ...sport, niggles: [] }, daysPerWeek: 2, besideDays })
      .warnings.some(w => w.includes('lifting days a week. Next to your running'));
    expect(over(4)).toBe(true);
    expect(over(0)).toBe(false);
  });
});
