import { describe, it, expect, beforeEach } from 'vitest';
import { buildSnapshot, volumeTargetFor } from './analytics';
import type { TrainingSnapshot } from './analytics';
import type { Session, SetLog } from '../db/database';
import type { WorkoutDay } from './program';
import { EXERCISE_MAP, difficultyFor, isFunctional, onlyPlannedOnRequest, selectionTier, withinLevel } from './exercises';
import { planChoices } from './planTemplates';
import type { BlockRetrospective } from './plan';
import { defaultSportContext, validatePhases } from './plan';
import { buildPlanProposal, buildPhases, parseGuidance, stimulusChange } from './planner';
import type { PlannerInput } from './planner';

beforeEach(() => localStorage.clear());

const NOW = new Date('2026-07-01T12:00:00').getTime();
const DAY = 86_400_000;

function input(overrides: Partial<PlannerInput> = {}): PlannerInput {
  return {
    goal: 'hypertrophy',
    daysPerWeek: 4,
    weeks: 6,
    includeDeload: true,
    openWithRecovery: false,
    startDate: '2026-07-06',
    notes: '',
    experience: 'intermediate',
    ...overrides,
  };
}

// n sessions of one exercise, oldest → newest, with per-session weights
function historyFor(exerciseId: string, weights: number[]): TrainingSnapshot {
  const sessions: Session[] = [];
  const setLogs: SetLog[] = [];
  weights.forEach((w, i) => {
    const completedAt = NOW - (weights.length - 1 - i) * 3 * DAY;
    sessions.push({ id: i + 1, dayId: 1, weekNumber: 1, startedAt: completedAt - 3_600_000, completedAt });
    for (let s = 1; s <= 3; s++) {
      setLogs.push({ id: i * 10 + s, sessionId: i + 1, exerciseId, setNumber: s, weight: w, reps: 10 });
    }
  });
  return buildSnapshot(sessions, setLogs);
}

function makeRetro(overrides: Partial<BlockRetrospective['carryover']> = {}): BlockRetrospective {
  return {
    blockId: 'b0', from: 0, to: NOW - DAY,
    sessionsCompleted: 12, sessionsPlanned: 12, adherencePct: 100, avgSessionMinutes: 60,
    strength: [], muscles: [], summary: [],
    carryover: {
      keepExerciseIds: [], reviewExerciseIds: [], underMuscles: [], overMuscles: [],
      ...overrides,
    },
  };
}

const currentProgram: WorkoutDay[] = [{
  id: 1, label: 'Day 1', muscleGroups: 'Chest',
  exercises: [
    { id: 'incline-barbell-press', name: 'Incline Barbell Press', sets: 4, repLow: 6, repHigh: 8 },
    { id: 'dumbbell-bench-press',  name: 'Dumbbell Bench Press',  sets: 3, repLow: 8, repHigh: 10 },
  ],
}];

describe('buildPhases', () => {
  it('lays out accumulation → intensification → deload for hypertrophy', () => {
    const { phases } = buildPhases(input());
    expect(phases).toHaveLength(6);
    expect(phases[phases.length - 1]).toBe('deload');
    expect(phases[0]).toBe('accumulation');
    expect(phases).toContain('intensification');
  });

  it('gives strength blocks a peak week', () => {
    const { phases } = buildPhases(input({ goal: 'strength' }));
    expect(phases[phases.length - 2]).toBe('peak');
    expect(phases[phases.length - 1]).toBe('deload');
  });

  it('opens with a recovery week when asked', () => {
    const { phases } = buildPhases(input({ openWithRecovery: true }));
    expect(phases[0]).toBe('recovery');
    expect(phases).toHaveLength(6);
  });

  it('drops an unearned deload and says why', () => {
    const { phases, warnings } = buildPhases(input({ weeks: 3, includeDeload: true }));
    expect(phases).not.toContain('deload');
    expect(warnings.some(w => w.toLowerCase().includes('deload'))).toBe(true);
  });
});

describe('buildPlanProposal', () => {
  it('generates one workout per training day with unique exercises', () => {
    const p = buildPlanProposal(input(), [], null);
    expect(p.days).toHaveLength(4);
    const ids = p.days.flatMap(d => d.exercises.map(e => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const day of p.days) expect(day.exercises.length).toBeGreaterThanOrEqual(4);
    // every exercise carries an explained decision
    for (const id of ids) {
      expect(p.decisions.find(d => d.exerciseId === id)?.reason).toBeTruthy();
    }
  });

  it('uses low reps on the main lifts for a strength goal', () => {
    const p = buildPlanProposal(input({ goal: 'strength' }), [], null);
    const main = p.days[0].exercises[0];
    expect(main.sets).toBe(4);
    expect(main.repHigh).toBeLessThanOrEqual(6);
  });

  it('admits low confidence without history and high with plenty', () => {
    expect(buildPlanProposal(input(), [], null).confidence.level).toBe('low');
    const rich = historyFor('incline-barbell-press', Array.from({ length: 15 }, (_, i) => 100 + i * 5));
    expect(buildPlanProposal(input(), currentProgram, rich).confidence.level).toBe('high');
  });

  it('keeps a current-program lift that is progressing', () => {
    const snapshot = historyFor('incline-barbell-press', [100, 110, 120]);
    const p = buildPlanProposal(input(), currentProgram, snapshot);
    const kept = p.decisions.find(d => d.exerciseId === 'incline-barbell-press');
    expect(kept?.status).toBe('kept');
    expect(kept?.reason.toLowerCase()).toContain('climbing');
  });

  it('rotates out a stalled lift and explains the replacement', () => {
    const retro = makeRetro({ reviewExerciseIds: ['dumbbell-bench-press'] });
    const p = buildPlanProposal(input(), currentProgram, null, retro);
    const ids = new Set(p.days.flatMap(d => d.exercises.map(e => e.id)));
    expect(ids.has('dumbbell-bench-press')).toBe(false);
    const replacement = p.decisions.find(d => d.status === 'replacement');
    expect(replacement?.replacesName).toBe('Dumbbell Bench Press');
    expect(replacement?.reason).toContain('stalled');
  });

  it('adds a set for a muscle that finished the last block under target', () => {
    const base = buildPlanProposal(input(), [], null);
    const bumped = buildPlanProposal(input(), [], null, makeRetro({ underMuscles: ['Chest'] }));
    const chestSets = (p: typeof base) => p.days
      .flatMap(d => d.exercises)
      .filter(e => EXERCISE_MAP.get(e.id)?.primaryMuscle === 'Chest')
      .reduce((s, e) => s + e.sets, 0);
    expect(chestSets(bumped)).toBe(chestSets(base) + 1);
  });

  it('honors equipment guidance from open-ended notes', () => {
    const p = buildPlanProposal(input({ notes: 'I don\'t have a barbell at my gym' }), [], null);
    for (const ex of p.days.flatMap(d => d.exercises)) {
      expect(EXERCISE_MAP.get(ex.id)?.weightType).not.toBe('Barbell');
    }
    expect(p.guidanceNotes.some(n => n.toLowerCase().includes('barbell'))).toBe(true);
  });

  it('projects weekly muscle volume for the review step', () => {
    const p = buildPlanProposal(input(), [], null);
    const chest = p.muscleWeeklySets.find(m => m.muscle === 'Chest');
    expect(chest).toBeDefined();
    expect(chest!.sets).toBeGreaterThanOrEqual(6);
  });
});

describe('notes the athlete never wrote', () => {
  const input = { goal: 'hypertrophy', daysPerWeek: 4, weeks: 6, includeDeload: true, startDate: '2026-12-28', openWithRecovery: false, experience: 'intermediate' } as const;
  const notes = (extra: { notes: string; injuries?: string }) =>
    buildPlanProposal({ ...input, ...extra }, [], null, null).guidanceNotes.join(' ');

  it('are not claimed to be saved with the plan', () => {
    expect(notes({ notes: '', injuries: '' })).not.toMatch(/Notes saved/);
    expect(notes({ notes: '' })).not.toMatch(/Notes saved/);
    expect(notes({ notes: '', injuries: 'sore ankle' })).toMatch(/Notes saved/);
  });
});

describe('parseGuidance', () => {
  it('reads injury mentions conservatively', () => {
    const g = parseGuidance('my left knee hurts on deep bends');
    expect(g.avoidPatterns.has('Squat')).toBe(true);
    expect(g.avoidPatterns.has('Lunge')).toBe(true);
    expect(g.notes.some(n => n.includes('Knee'))).toBe(true);
  });

  it('acknowledges notes it cannot act on', () => {
    const g = parseGuidance('I like training in the morning');
    expect(g.bannedWeightTypes.size).toBe(0);
    expect(g.notes).toHaveLength(1);
  });

  it('stays silent on empty notes', () => {
    expect(parseGuidance('  ').notes).toHaveLength(0);
  });
});

describe('experience-aware planning', () => {
  const flat = (id: string) => EXERCISE_MAP.get(id);

  it('never programs a beginner below 5 reps', () => {
    const p = buildPlanProposal(input({ experience: 'beginner', goal: 'strength', daysPerWeek: 3 }), [], null);
    for (const day of p.days) {
      for (const ex of day.exercises) {
        expect(ex.repLow).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('keeps a beginner off skill-heavy advanced lifts they have not earned', () => {
    const p = buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 3 }), [], null);
    const ids = new Set(p.days.flatMap(d => d.exercises.map(e => e.id)));
    expect(ids.has('conventional-deadlift')).toBe(false);
    expect(ids.has('barbell-back-squat')).toBe(false);
    // ...and fills quad/hamstring slots with beginner-appropriate movements
    const legIds = [...ids].filter(id => flat(id)?.primaryMuscle === 'Quads');
    expect(legIds.length).toBeGreaterThan(0);
  });

  it('lets an advanced lifter get the barbell compounds', () => {
    const p = buildPlanProposal(input({ experience: 'advanced', daysPerWeek: 4 }), [], null);
    const ids = new Set(p.days.flatMap(d => d.exercises.map(e => e.id)));
    // A barbell squat or deadlift should appear somewhere for an advanced plan
    expect(ids.has('barbell-back-squat') || ids.has('conventional-deadlift')).toBe(true);
  });

  it('caps a beginner at a full-body/upper-lower split and warns on high frequency', () => {
    const p = buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 6 }), [], null);
    expect(p.days.length).toBeLessThanOrEqual(4);
    expect(p.warnings.some(w => /beginner/i.test(w))).toBe(true);
  });

  it('gives lower total weekly volume to a beginner than an advanced lifter', () => {
    const beginner = buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 3 }), [], null);
    const advanced = buildPlanProposal(input({ experience: 'advanced', daysPerWeek: 3 }), [], null);
    const totalSets = (p: typeof beginner) => p.days.flatMap(d => d.exercises).reduce((s, e) => s + e.sets, 0);
    expect(totalSets(beginner)).toBeLessThan(totalSets(advanced));
  });

  it('biases extra volume toward flagged priority muscles', () => {
    const base = buildPlanProposal(input({ daysPerWeek: 3 }), [], null);
    const primed = buildPlanProposal(input({ daysPerWeek: 3, priorityMuscles: ['Chest'] }), [], null);
    const chestSets = (p: typeof base) => p.days.flatMap(d => d.exercises)
      .filter(e => EXERCISE_MAP.get(e.id)?.primaryMuscle === 'Chest')
      .reduce((s, e) => s + e.sets, 0);
    expect(chestSets(primed)).toBe(chestSets(base) + 1);
  });

  it('honors structured dumbbells-only equipment access', () => {
    const p = buildPlanProposal(input({ equipmentAccess: 'dumbbells-only', daysPerWeek: 3 }), [], null);
    for (const ex of p.days.flatMap(d => d.exercises)) {
      const wt = EXERCISE_MAP.get(ex.id)?.weightType;
      expect(wt === 'Barbell' || wt === 'Machine').toBe(false);
    }
    expect(p.guidanceNotes.some(n => /dumbbell/i.test(n))).toBe(true);
  });
});

// ── Introductory weeks ────────────────────────────────────────────────────────
// The rule is about *novelty*, not training age: an unaccustomed movement or rep
// range causes disproportionate soreness on its first exposure (the repeated-bout
// effect), and one easy week spends that cheaply. Novices additionally need time
// on task before load matters at all.
describe('introductory weeks', () => {
  const beginner = input({ experience: 'beginner', weeks: 6, includeDeload: false });

  it('opens a beginner block with an intro week', () => {
    const { phases } = buildPhases(beginner);
    expect(phases[0]).toBe('intro');
    expect(phases).toHaveLength(6);
  });

  it('gives a beginner two intro weeks when the block is long enough', () => {
    const { phases } = buildPhases({ ...beginner, weeks: 10 });
    expect(phases.slice(0, 2)).toEqual(['intro', 'intro']);
  });

  it('leaves an experienced lifter on a familiar program alone', () => {
    const { phases } = buildPhases(input({ experience: 'intermediate' }));
    expect(phases).not.toContain('intro');
  });

  it('earns an intro week when the goal — and so the rep ranges — changed', () => {
    const { phases, notes } = buildPhases(
      input({ experience: 'advanced' }), null,
      { newExerciseShare: 0, goalChanged: true },
    );
    expect(phases[0]).toBe('intro');
    expect(notes.join(' ')).toMatch(/rep ranges/i);
  });

  it('earns an intro week when most of the lifts are new', () => {
    const { phases, notes } = buildPhases(
      input({ experience: 'advanced' }), null,
      { newExerciseShare: 0.8, goalChanged: false },
    );
    expect(phases[0]).toBe('intro');
    expect(notes.join(' ')).toMatch(/new to you/i);
  });

  it('does not stack an intro week on top of a recovery opener', () => {
    const { phases } = buildPhases(
      input({ experience: 'beginner', openWithRecovery: true }), null,
      { newExerciseShare: 1, goalChanged: true },
    );
    expect(phases.filter(p => p === 'intro')).toHaveLength(0);
    expect(phases[0]).toBe('recovery');
  });

  it('still honours the requested block length', () => {
    for (const weeks of [4, 5, 6, 8]) {
      const { phases } = buildPhases({ ...beginner, weeks });
      expect(phases, `${weeks}`).toHaveLength(weeks);
    }
  });

  it('produces layouts the phase guardrails accept', () => {
    for (const experience of ['beginner', 'intermediate', 'advanced'] as const) {
      for (const weeks of [3, 4, 5, 6, 8, 10, 12]) {
        for (const includeDeload of [true, false]) {
          for (const openWithRecovery of [true, false]) {
            const { phases } = buildPhases(
              input({ experience, weeks, includeDeload, openWithRecovery }), null,
              { newExerciseShare: 1, goalChanged: true },
            );
            expect(
              validatePhases(phases),
              `${experience}/${weeks}/${includeDeload}/${openWithRecovery}`,
            ).toBeNull();
          }
        }
      }
    }
  });

  it('does not count intro weeks toward earning a deload', () => {
    // 6 weeks, beginner (1 intro), deload requested → 4 productive weeks, which
    // still earns it. At 4 weeks it should not.
    const short = buildPhases(input({ experience: 'beginner', weeks: 4, includeDeload: true }));
    expect(short.phases).not.toContain('deload');
    expect(short.warnings.join(' ')).toMatch(/deload/i);
  });

  it('measures novelty against the current program, not in the abstract', () => {
    const current: WorkoutDay[] = [{
      id: 1, label: 'Day 1', muscleGroups: 'Legs',
      exercises: [{ id: 'leg-press', name: 'Leg Press', sets: 3, repLow: 8, repHigh: 12 }],
    }];
    const proposed: WorkoutDay[] = [{
      id: 1, label: 'Day 1', muscleGroups: 'Legs',
      exercises: [
        { id: 'leg-press', name: 'Leg Press', sets: 3, repLow: 8, repHigh: 12 },
        { id: 'hack-squat', name: 'Hack Squat', sets: 3, repLow: 8, repHigh: 12 },
      ],
    }];
    expect(stimulusChange(proposed, current, 'hypertrophy', 'hypertrophy').newExerciseShare).toBe(0.5);
    expect(stimulusChange(proposed, [], 'hypertrophy', 'hypertrophy').newExerciseShare).toBe(0);
    expect(stimulusChange(proposed, current, 'strength', 'hypertrophy').goalChanged).toBe(true);
  });

  it('tells a beginner what an intro week actually asks of them', () => {
    const p = buildPlanProposal(
      input({ experience: 'beginner', weeks: 6, includeDeload: false }), [], null, null,
    );
    expect(p.phases[0]).toBe('intro');
    expect(p.progression).toMatch(/4–5 more reps/);
  });
});

// ── Weekly volume ceiling ────────────────────────────────────────────────────
// Split templates are calibrated on direct sets, but every compound also feeds
// half a set into its secondary muscles. On a high-frequency split that adds up
// to real over-prescription — six days of pressing and rowing put delts past 25
// weekly sets with no extra shoulder work at all.
describe('the proposal respects the weekly volume ceiling', () => {
  const project = (p: ReturnType<typeof buildPlanProposal>) =>
    new Map(p.muscleWeeklySets.map(m => [m.muscle, m.sets]));

  it('keeps every muscle inside the band on a six-day split', () => {
    const p = buildPlanProposal(input({ daysPerWeek: 6, experience: 'advanced' }), [], null, null);
    const band = volumeTargetFor('hypertrophy');
    for (const [muscle, sets] of project(p)) {
      expect(sets, `${muscle}`).toBeLessThanOrEqual(band.high);
    }
  });

  it('holds across every day count and experience level', () => {
    for (const daysPerWeek of [2, 3, 4, 5, 6]) {
      for (const experience of ['beginner', 'intermediate', 'advanced'] as const) {
        const p = buildPlanProposal(input({ daysPerWeek, experience }), [], null, null);
        const band = volumeTargetFor(p.input.goal);
        for (const [muscle, sets] of project(p)) {
          expect(sets, `${daysPerWeek}d ${experience}: ${muscle}`).toBeLessThanOrEqual(band.high);
        }
      }
    }
  });

  it('explains the trim on the exercise it came from', () => {
    const p = buildPlanProposal(input({ daysPerWeek: 6, experience: 'advanced' }), [], null, null);
    const trimmed = p.decisions.filter(d => /weekly sets once the secondary work/.test(d.reason));
    expect(trimmed.length).toBeGreaterThan(0);
    expect(trimmed[0].reason).toMatch(/ceiling/);
  });

  it('does not trim a plan that already fits', () => {
    const p = buildPlanProposal(input({ daysPerWeek: 3 }), [], null, null);
    expect(p.decisions.some(d => /past the .*-set ceiling/.test(d.reason))).toBe(false);
  });

  it('never trims an exercise below two sets', () => {
    const p = buildPlanProposal(input({ daysPerWeek: 6, experience: 'advanced' }), [], null, null);
    for (const day of p.days) {
      for (const ex of day.exercises) {
        expect(ex.sets, ex.name).toBeGreaterThanOrEqual(2);
      }
    }
  });
});


// ── Phase 3: the injury parser reads clauses, not keywords (audit M7, F10) ──

describe('parseGuidance — benign sentences ban nothing', () => {
  it('a shoulder complaint that mentions back squats is a shoulder, not a back', () => {
    const g = parseGuidance('my shoulder hurts when I do back squats');
    expect(g.avoidPatterns.has('Vertical Press')).toBe(true);
    expect(g.avoidPatterns.has('Squat')).toBe(false);
    expect(g.avoidPatterns.has('Hip Hinge')).toBe(false);
  });

  it('a negated knee is a fine knee', () => {
    const g = parseGuidance('no knee problems, but my elbow hurts');
    expect(g.avoidPatterns.has('Squat')).toBe(false);
    expect(g.avoidPatterns.has('Dip')).toBe(true); // the elbow rule
  });

  it('a recovered injury is not a constraint', () => {
    const g = parseGuidance('knee surgery 10 years ago, fully recovered');
    expect(g.avoidPatterns.size).toBe(0);
  });

  it("understands the wizard's own placeholder", () => {
    const g = parseGuidance('sore right shoulder overhead');
    expect(g.avoidPatterns.has('Vertical Press')).toBe(true);
  });

  it('structured injury chips apply the same constraints without any prose', () => {
    const p = buildPlanProposal({ ...input(), injuryAreas: ['shoulder'] }, [], null);
    const ids = p.days.flatMap(d => d.exercises.map(e => e.id));
    expect(ids).not.toContain('machine-shoulder-press');
    expect(ids).not.toContain('barbell-overhead-press');
    expect(p.guidanceNotes.join(' ')).toMatch(/Shoulder issue noted/);
  });
});

describe('full-body blocks repeat the big movements (audit F7)', () => {
  it('day C reuses day A\'s squat and press instead of inventing new ones', () => {
    const p = buildPlanProposal({ ...input(), experience: 'beginner', daysPerWeek: 3 }, [], null);
    const [a, , c] = p.days;
    const aIds = new Set(a.exercises.map(e => e.id));
    const shared = c.exercises.filter(e => aIds.has(e.id));
    expect(shared.length).toBeGreaterThanOrEqual(2);
    // ...but never twice within one day
    for (const d of p.days) expect(new Set(d.exercises.map(e => e.id)).size).toBe(d.exercises.length);
  });
});

describe('block-over-block volume growth is capped (audit F6)', () => {
  it('holds a replan within a quarter more weekly sets than the current program', () => {
    const first = buildPlanProposal({ ...input(), experience: 'beginner', daysPerWeek: 3 }, [], null);
    const sets = (days: typeof first.days) => days.reduce((n, d) => n + d.exercises.reduce((m, e) => m + e.sets, 0), 0);
    const retro = makeRetro({ underMuscles: ['Chest', 'Quads', 'Lats', 'Delts', 'Biceps', 'Triceps', 'Calves', 'Abs', 'Hamstrings', 'Glutes', 'Upper Back'] });
    const second = buildPlanProposal({ ...input(), experience: 'beginner', daysPerWeek: 3, priorityMuscles: ['Biceps', 'Triceps'] }, first.days, null, retro);
    expect(sets(second.days)).toBeLessThanOrEqual(sets(first.days) * 1.25 + 0.001);
  });

  it('judges a beginner against the beginner band', () => {
    expect(volumeTargetFor('hypertrophy', 'beginner')).toEqual({ low: 6, high: 12 });
    expect(volumeTargetFor('hypertrophy', 'intermediate')).toEqual({ low: 8, high: 16 });
    expect(volumeTargetFor('hypertrophy', 'advanced')).toEqual({ low: 10, high: 20 });
    expect(volumeTargetFor('hypertrophy', null)).toEqual({ low: 10, high: 20 });
    expect(volumeTargetFor('sport-support', 'beginner')).toEqual({ low: 4, high: 10 });
    // Functional strength keeps the athlete's own ceiling and lowers only the floor
    expect(volumeTargetFor('athletic', 'beginner')).toEqual({ low: 4, high: 12 });
    expect(volumeTargetFor('athletic', 'intermediate')).toEqual({ low: 4, high: 16 });
    expect(volumeTargetFor('athletic', 'advanced')).toEqual({ low: 4, high: 20 });
  });
});

describe('main lifts are marked and protected', () => {
  it('flags the template anchors on the generated slots', () => {
    const p = buildPlanProposal({ ...input(), daysPerWeek: 4 }, [], null);
    for (const d of p.days) expect(d.exercises.some(e => e.main)).toBe(true);
  });
});

describe('strength anchoring (audit F9)', () => {
  const ids = (p: ReturnType<typeof buildPlanProposal>) => p.days.flatMap(d => d.exercises.map(e => e.id));

  it('anchors an experienced strength block on the barbell lifts', () => {
    const p = buildPlanProposal(input({ experience: 'advanced', goal: 'strength', daysPerWeek: 4 }), [], null);
    const all = ids(p);
    for (const id of ['flat-barbell-bench-press', 'barbell-back-squat', 'conventional-deadlift', 'barbell-overhead-press']) {
      expect(all, id).toContain(id);
    }
    const ohp = p.days.flatMap(d => d.exercises).find(e => e.id === 'barbell-overhead-press')!;
    expect(ohp.main).toBe(true);
  });

  it('never puts two heavy barbell squats or hinges in one session', () => {
    for (const goal of ['strength', 'hypertrophy', 'general'] as const) {
      for (const days of [3, 4, 5, 6]) {
        const p = buildPlanProposal(input({ experience: 'advanced', goal, daysPerWeek: days }), [], null);
        for (const d of p.days) {
          const axial = d.exercises.filter(e => ['barbell-back-squat', 'conventional-deadlift', 'romanian-deadlifts', 'good-mornings'].includes(e.id));
          expect(axial.length, `${goal} ${days}d ${d.muscleGroups}: ${axial.map(e => e.id).join(', ')}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('keeps a stalled main lift in a strength plan instead of rotating it', () => {
    const current: WorkoutDay[] = [{
      id: 1, label: 'Lower', muscleGroups: 'Lower',
      exercises: [{ id: 'barbell-back-squat', name: 'Barbell Back Squat', sets: 4, repLow: 4, repHigh: 6, main: true }],
    }];
    const retro = makeRetro({ reviewExerciseIds: ['barbell-back-squat'], keepExerciseIds: [] });
    const p = buildPlanProposal(input({ experience: 'advanced', goal: 'strength', daysPerWeek: 4 }), current, null, retro);
    expect(ids(p)).toContain('barbell-back-squat');
    expect(p.decisions.find(d => d.exerciseId === 'barbell-back-squat')?.status).toBe('kept');
    expect(p.decisions.some(d => d.replacesName === 'Barbell Back Squat')).toBe(false);
  });

  it('holds chin-ups back from a beginner until a pull-down has been trained', () => {
    const fresh = buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 4 }), [], null);
    expect(ids(fresh)).not.toContain('chin-ups');
    expect(ids(fresh)).not.toContain('weighted-pull-ups');
  });
});

describe('a block designed around a goal lift', () => {
  // A 1RM goal names the lift the block exists to move. It has to land as a
  // main lift on a day that trains its muscle — whatever else selection says.
  it('places the goal lift as a main slot on a day for its muscle', () => {
    const p = buildPlanProposal(input({ daysPerWeek: 4, focusExerciseIds: ['barbell-back-squat'] }), [], null);
    const slots = p.days.flatMap(d => d.exercises.map(e => ({ day: d, e })));
    const squat = slots.filter(s => s.e.id === 'barbell-back-squat');
    expect(squat).toHaveLength(1);
    expect(squat[0].day.muscleGroups).toMatch(/Lower|Legs|Full/);
    // Dosed as the day's heavy anchor for a hypertrophy goal: 3 × 6–10 is the
    // main-compound dose, 3 × 5–8 the heavy-axial one — never an accessory 8–12.
    expect(squat[0].e.repHigh!).toBeLessThanOrEqual(10);
    const decision = p.decisions.find(d => d.exerciseId === 'barbell-back-squat')!;
    expect(decision.reason).toMatch(/goal lift/i);
    expect(p.guidanceNotes.some(n => /Designed around your Barbell Back Squat goal/.test(n))).toBe(true);
  });

  it('clears the beginner skill gate for a lift the athlete named', () => {
    // Without the focus, a beginner never gets the deadlift (advanced, ungated)
    const plain = buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 3 }), [], null);
    expect(plain.days.flatMap(d => d.exercises).some(e => e.id === 'conventional-deadlift')).toBe(false);
    const focused = buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 3, focusExerciseIds: ['conventional-deadlift'] }), [], null);
    const dl = focused.days.flatMap(d => d.exercises).filter(e => e.id === 'conventional-deadlift');
    expect(dl).toHaveLength(1);
    // ...but still dosed like a beginner: no sub-5 reps while learning it
    expect(dl[0].repLow!).toBeGreaterThanOrEqual(5);
  });

  it('adds a slot when no day trains the goal lift\'s muscle', () => {
    // Two full-body days have no Chest/Fly or Traps slot — a trap goal gets one added
    const p = buildPlanProposal(input({ daysPerWeek: 2, focusExerciseIds: ['barbell-shrugs'] }), [], null);
    const all = p.days.flatMap(d => d.exercises);
    expect(all.filter(e => e.id === 'barbell-shrugs')).toHaveLength(1);
  });

  it('warns, but still programs, a goal lift that clashes with the athlete\'s constraints', () => {
    const p = buildPlanProposal(input({ daysPerWeek: 4, equipmentAccess: 'dumbbells-only', focusExerciseIds: ['barbell-back-squat'] }), [], null);
    expect(p.days.flatMap(d => d.exercises).some(e => e.id === 'barbell-back-squat')).toBe(true);
    expect(p.warnings.some(w => /goal lift/.test(w) && /constraints/.test(w))).toBe(true);
  });

  it('gives two goal lifts for the same muscle different slots', () => {
    const p = buildPlanProposal(input({ daysPerWeek: 4, focusExerciseIds: ['barbell-back-squat', 'leg-press'] }), [], null);
    const all = p.days.flatMap(d => d.exercises.map(e => e.id));
    expect(all).toContain('barbell-back-squat');
    expect(all).toContain('leg-press');
  });

  it('does not change a plan with no goal lifts', () => {
    const a = buildPlanProposal(input({ daysPerWeek: 4 }), [], null);
    const b = buildPlanProposal(input({ daysPerWeek: 4, focusExerciseIds: [] }), [], null);
    expect(b.days).toEqual(a.days);
  });
});

// ── Library expansion ─────────────────────────────────────────────────────────
// The December 2026 expansion (docs/exercise-library-audit-2026-12.md) widens
// what a lifter can swap to, not what the planner hands out: the planner's
// scoring was tuned on the established catalog, and it breaks ties by name, so
// a newcomer would otherwise win slots on its first letter ("Archer Push Ups"
// over "Dumbbell Bench Press").
describe('library expansion and the planner', () => {
  const expansionIds = (p: ReturnType<typeof buildPlanProposal>) =>
    p.days.flatMap(d => d.exercises).map(e => e.id).filter(id => selectionTier(id) > 0);

  it('never plans an expansion exercise where the established catalog has an answer', () => {
    for (const experience of ['beginner', 'intermediate', 'advanced'] as const) {
      for (const goal of ['hypertrophy', 'strength', 'fat-loss', 'general'] as const) {
        for (const daysPerWeek of [2, 3, 4, 5, 6]) {
          const p = buildPlanProposal(input({ experience, goal, daysPerWeek }), [], null);
          // Named beginner starters: the established hip thrust is a barbell
          // lift, which a beginner isn't given.
          const starters = experience === 'beginner' ? ['hip-thrust-machine', 'dumbbell-hip-thrust', 'assisted-pull-ups'] : [];
          const unexpected = expansionIds(p).filter(id => !starters.includes(id));
          expect(unexpected, `${experience} ${goal} ${daysPerWeek}d`).toEqual([]);
        }
      }
    }
  });

  it('fills a gap with one when nothing established fits the equipment', () => {
    const p = buildPlanProposal(input({ equipmentAccess: 'dumbbells-only', daysPerWeek: 3 }), [], null);
    expect(expansionIds(p).length).toBeGreaterThan(0);
  });

  it('keeps one the athlete already trains', () => {
    const current: WorkoutDay[] = [{
      id: 1, label: 'Day 1', muscleGroups: 'Push',
      exercises: [{ id: 'arnold-press', name: 'Arnold Press', sets: 3, repLow: 8, repHigh: 12 }],
    }];
    const p = buildPlanProposal(input({ daysPerWeek: 4 }), current, null);
    expect(p.days.flatMap(d => d.exercises).map(e => e.id)).toContain('arnold-press');
  });
  it('never reaches for an Olympic lift or a sled to fill a gap, even for a bad knee', () => {
    // Knee bans rule out the squats, so the quad slot has no established
    // answer. A thruster is a squat, and the planner cannot know there is a
    // sled: the slot stays empty rather than take either.
    for (const experience of ['beginner', 'intermediate', 'advanced'] as const) {
      for (const equipmentAccess of ['full-gym', 'home-rack', 'dumbbells-only'] as const) {
        const p = buildPlanProposal(
          input({ experience, equipmentAccess, injuryAreas: ['knee'], daysPerWeek: 4 }), [], null);
        const ids = p.days.flatMap(d => d.exercises).map(e => e.id);
        expect(ids.filter(onlyPlannedOnRequest), `${experience} ${equipmentAccess}`).toEqual([]);
      }
    }
  });

  it('plans an Olympic lift the athlete asked for', () => {
    const p = buildPlanProposal(
      input({ experience: 'advanced', goal: 'strength', daysPerWeek: 4, focusExerciseIds: ['power-clean'] }), [], null);
    expect(p.days.flatMap(d => d.exercises).map(e => e.id)).toContain('power-clean');
  });
});

describe('strong in the gym, new to functional work', () => {
  const sport = { ...defaultSportContext(), sport: 'running' as const, event: 'run-half' as const };
  const plan = (experience: PlannerInput['experience'], lifting?: PlannerInput['lifting']) =>
    buildPlanProposal(input({ goal: 'sport-support', daysPerWeek: 3, experience, lifting, sport }), [], null).days.flatMap(d => d.exercises);

  it('keeps the barbell lifts an advanced lifter knows, and starts the functional work easy', () => {
    const exercises = plan('beginner', 'advanced');
    const ids = exercises.map(e => e.id);
    expect(ids).toEqual(expect.arrayContaining(['barbell-back-squat', 'romanian-deadlifts']));
    expect(ids.filter(id => isFunctional(id) && !withinLevel(id, 'beginner'))).toEqual([]);
  });

  it('gives somebody new to both the beginner version of both', () => {
    for (const lifting of [undefined, 'beginner'] as const) {
      const ids = plan('beginner', lifting).map(e => e.id);
      expect(ids.filter(id => !withinLevel(id, 'beginner'))).toEqual([]);
    }
  });

  it('never lets a lower lifting level hold back the answer for the goal', () => {
    expect(plan('advanced', 'beginner')).toEqual(plan('advanced'));
  });

  it('does the same for the functional strength goal, in the plan written for it', () => {
    const query = { goal: 'athletic', daysPerWeek: 3, experience: 'beginner', barbell: true } as const;
    const { templateId } = planChoices(query)[0];
    expect(templateId).toBe('every-direction');
    const lifts = (lifting?: PlannerInput['lifting']) =>
      buildPlanProposal(input({ ...query, templateId: 'every-direction', lifting }), [], null).days.flatMap(d => d.exercises).map(e => e.id);
    const strong = lifts('advanced');
    expect(strong).toEqual(expect.arrayContaining(['zercher-squat', 'trap-bar-deadlift', 'weighted-pull-ups']));
    expect(strong.filter(id => isFunctional(id) && !withinLevel(id, 'beginner'))).toEqual([]);
    expect(lifts().filter(id => !withinLevel(id, 'beginner'))).toEqual([]);
  });

  it('opens the barbell to a bodybuilder who is new to strength, at beginner sets', () => {
    const p = buildPlanProposal(input({ goal: 'strength', daysPerWeek: 3, experience: 'beginner', lifting: 'advanced' }), [], null);
    const squat = p.days.flatMap(d => d.exercises).find(e => e.id === 'barbell-back-squat');
    expect(squat).toMatchObject({ sets: 3, repLow: 5, repHigh: 8 });
  });
});

describe('exercise level and the beginner start', () => {
  const ids = (p: ReturnType<typeof buildPlanProposal>) => p.days.flatMap(d => d.exercises).map(e => e.id);

  it('starts a beginner on machines and dumbbells, never a barbell, whatever the goal', () => {
    for (const goal of ['hypertrophy', 'strength', 'fat-loss', 'general'] as const) {
      for (const daysPerWeek of [2, 3, 4]) {
        for (const equipmentAccess of ['full-gym', 'home-rack', 'dumbbells-only', 'minimal'] as const) {
          const plan = ids(buildPlanProposal(input({ experience: 'beginner', goal, daysPerWeek, equipmentAccess }), [], null));
          expect(plan.filter(id => EXERCISE_MAP.get(id)?.weightType === 'Barbell'),
            `${goal} ${daysPerWeek}d ${equipmentAccess}`).toEqual([]);
        }
      }
    }
    const gym = ids(buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 2 }), [], null));
    expect(gym).toEqual(expect.arrayContaining(['leg-press', 'machine-chest-press', 'seated-cable-row', 'lat-pull-down']));
  });

  it('offers the assisted pull-up machine where a first pull-up fits the goal', () => {
    const has = (goal: PlannerInput['goal'], extra = {}) =>
      ids(buildPlanProposal(input({ experience: 'beginner', goal, daysPerWeek: 3, ...extra }), [], null)).includes('assisted-pull-ups');
    expect(has('strength')).toBe(true);
    expect(has('fat-loss')).toBe(false);
    expect(has('general')).toBe(false);
    expect(has('strength', { equipmentAccess: 'home-rack' })).toBe(false); // no machines there
  });

  it('gives a beginner with a full gym only beginner-level exercises', () => {
    for (const daysPerWeek of [2, 3, 4]) {
      const plan = ids(buildPlanProposal(input({ experience: 'beginner', daysPerWeek }), [], null));
      expect(plan.filter(id => !withinLevel(id, 'beginner')), `${daysPerWeek}d`).toEqual([]);
    }
  });

  it('gives an intermediate no advanced lift, except the ones a strength block is built on', () => {
    const muscle = ids(buildPlanProposal(input({ experience: 'intermediate', daysPerWeek: 4 }), [], null));
    expect(muscle.filter(id => difficultyFor(id) === 'advanced')).toEqual([]);
    const strength = ids(buildPlanProposal(input({ experience: 'intermediate', goal: 'strength', daysPerWeek: 4 }), [], null));
    expect(strength).toEqual(expect.arrayContaining(['barbell-back-squat', 'conventional-deadlift']));
  });

  it('keeps the barbell bench a beginner already trains', () => {
    const current: WorkoutDay[] = [{
      id: 1, label: 'Day 1', muscleGroups: 'Chest',
      exercises: [{ id: 'flat-barbell-bench-press', name: 'Flat Barbell Bench Press', sets: 3, repLow: 5, repHigh: 8 }],
    }];
    expect(ids(buildPlanProposal(input({ experience: 'beginner', daysPerWeek: 2, goal: 'strength' }), current, null)))
      .toContain('flat-barbell-bench-press');
  });
});
