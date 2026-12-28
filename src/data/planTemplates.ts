// ── Plan templates ────────────────────────────────────────────────────────────
// Published training plans as data, so a new lifter gets a plan people already
// run instead of a layout invented here. Each one keeps the original's days,
// lifts, sets and reps wherever the app can express them; planner.ts then fits
// it to the athlete (level, equipment, injuries, lifts they already train, the
// weekly volume ceiling).
//
// This file is data plus one matcher. The Swift copy is GENERATED from it
// (ios/parity/cases/planTemplates.parity.ts), so a plan is only edited here.
// Every plan below progresses by double progression in the original too, which
// is what the coach already does — plans with their own loading rules (5/3/1,
// GZCLP, …) need those rules built first.
//
// Where each came from, and what was changed: docs/plan-templates.md.

import type { MuscleGroup, MovementPattern } from './taxonomy';
import type { EquipmentAccess, ExperienceLevel, Goal } from './plan';
import { goalLabel } from './plan';
import type { DayTemplate, Slot } from './sports';
import { EXERCISE_MAP } from './exercises';

export type PlanTemplateId =
  | 'classic-upper-lower' | 'power-size' | 'dumbbell-full-body' | 'bodyweight-full-body'
  | 'first-steps' | 'lean-strong' | 'five-day-hybrid' | 'glute-focus';

export interface PlanTemplate {
  id: PlanTemplateId;
  name: string;
  /** the published plan it follows, with its author; absent = designed here */
  source?: string;
  /** the short way to name the source mid-sentence */
  sourceShort?: string;
  /** what the plan is and why it suits the athletes it matches */
  blurb: string;
  /** fit per goal, higher = better; a goal not listed is never matched */
  goals: Partial<Record<Goal, number>>;
  /** fit per level, higher = better; a level not listed is never matched */
  levels: Partial<Record<ExperienceLevel, number>>;
  equipment: EquipmentAccess[];
  /** only matched when the athlete made this muscle a priority */
  focusMuscle?: MuscleGroup;
  /** the session length the plan commits to */
  sessionMinutes: number;
  /** training days per week (as a string key) → that week's workouts */
  layouts: Record<string, DayTemplate[]>;
  /** replaces `layouts` for beginners, where the original asks too much of one */
  beginnerLayouts?: Record<string, DayTemplate[]>;
}

// ── Building blocks ───────────────────────────────────────────────────────────

type Range = [sets: number, repLow: number, repHigh: number];

/**
 * One slot: the exercises that fill it, best first. The first is the original
 * plan's own lift unless `original` names one the catalog lacks or the list
 * deliberately leads with something else.
 */
function slot(
  muscle: MuscleGroup, patterns: MovementPattern[], preferIds: string[],
  [sets, repLow, repHigh]: Range, extra: Partial<Slot> = {},
): Slot {
  return {
    muscle, patterns, preferIds, dose: { sets, repLow, repHigh },
    original: EXERCISE_MAP.get(preferIds[0])!.name, ...extra,
  };
}

const main = { main: true } as const;
/** a barbell squat or hinge the original programs even beside another one */
const heavy = { main: true, heavy: true } as const;

/** The same workout again later in the week, on the same exercises. */
const again = (day: DayTemplate, title = day.title): DayTemplate =>
  ({ title, slots: day.slots.map(s => ({ ...s, reuse: true })) });

// Fallbacks shared by several plans, in the order they should be tried.
const SQUAT = ['barbell-back-squat', 'safety-bar-squat', 'smith-machine-squat', 'hack-squat', 'dumbbell-squat'];
const BENCH = ['flat-barbell-bench-press', 'dumbbell-bench-press', 'smith-machine-bench-press'];
const ROW = ['barbell-rows', 't-bar-row', 'chest-supported-row', 'bent-over-db-row'];
const LEG_PRESS = ['leg-press', 'hack-squat', 'dumbbell-squat'];
const LEG_CURL = ['seated-leg-curl', 'lying-leg-curl', 'sliding-leg-curl'];
const LYING_CURL = ['lying-leg-curl', 'standing-leg-curl', 'sliding-leg-curl'];
const PULLDOWN = ['lat-pull-down', 'chin-ups', 'dumbbell-pullover'];
const STANDING_CALF = ['standing-calf-raises', 'leg-press-calf-raise', 'single-leg-calf-raise'];
const SEATED_CALF = ['seated-calf-raises', 'single-leg-calf-raise'];

// ── Classic Upper / Lower — Lyle McDonald's Generic Bulking Routine ───────────

const gbrLower: DayTemplate = {
  title: 'Lower — Quads, Hamstrings, Calves',
  slots: [
    slot('Quads', ['Squat'], SQUAT, [4, 6, 8], heavy),
    slot('Hamstrings', ['Hip Hinge'], ['romanian-deadlifts', 'dumbbell-rdl'], [3, 6, 8], { ...heavy, original: 'Stiff-Leg Deadlift' }),
    slot('Quads', ['Leg Press', 'Squat', 'Lunge'], LEG_PRESS, [3, 10, 12]),
    slot('Hamstrings', ['Leg Curl'], LEG_CURL, [2, 10, 12]),
    slot('Calves', ['Calf Raise'], STANDING_CALF, [3, 6, 8]),
    slot('Calves', ['Calf Raise'], SEATED_CALF, [3, 10, 12]),
  ],
};
const gbrUpper = (second: Slot): DayTemplate => ({
  title: 'Upper — Chest, Back, Arms',
  slots: [
    slot('Chest', ['Horizontal Press'], BENCH, [4, 6, 8], main),
    slot('Upper Back', ['Row'], ROW, [4, 6, 8], main),
    second,
    slot('Lats', ['Pull Up', 'Pull Down'], PULLDOWN, [3, 10, 12]),
    slot('Triceps', ['Tricep Extension'], ['skull-crushers', 'dumbbell-skull-crushers'], [2, 12, 15]),
    slot('Biceps', ['Curl'], ['hammer-curls', 'dumbbell-curl'], [2, 12, 15]),
  ],
});

// ── Power + Size — PHUL ───────────────────────────────────────────────────────

const phul: DayTemplate[] = [
  {
    title: 'Upper Power — Chest, Back, Shoulders',
    slots: [
      slot('Chest', ['Horizontal Press'], BENCH, [3, 3, 5], main),
      slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press'], [3, 6, 10]),
      slot('Upper Back', ['Row'], ROW, [3, 3, 5], main),
      slot('Lats', ['Pull Down', 'Pull Up'], PULLDOWN, [3, 6, 10]),
      slot('Delts', ['Vertical Press'], ['barbell-overhead-press', 'seated-db-overhead-press'], [3, 5, 8]),
      slot('Biceps', ['Curl'], ['barbell-curl', 'ez-bar-curls', 'dumbbell-curl'], [2, 6, 10]),
      slot('Triceps', ['Tricep Extension'], ['skull-crushers', 'dumbbell-skull-crushers'], [2, 6, 10]),
    ],
  },
  {
    title: 'Lower Power — Quads, Hamstrings, Calves',
    slots: [
      slot('Quads', ['Squat'], SQUAT, [3, 3, 5], heavy),
      slot('Glutes', ['Hip Hinge'], ['conventional-deadlift', 'trap-bar-deadlift', 'romanian-deadlifts'], [3, 3, 5], heavy),
      slot('Quads', ['Leg Press', 'Squat', 'Lunge'], LEG_PRESS, [4, 10, 15]),
      slot('Hamstrings', ['Leg Curl'], LYING_CURL, [3, 6, 10]),
      slot('Calves', ['Calf Raise'], STANDING_CALF, [4, 6, 10]),
    ],
  },
  {
    title: 'Upper Size — Chest, Back, Arms',
    slots: [
      slot('Chest', ['Horizontal Press'], ['incline-barbell-press', 'incline-dumbbell-press', 'dumbbell-bench-press'], [3, 8, 12], main),
      slot('Chest', ['Fly'], ['dumbbell-fly', 'cable-fly'], [3, 8, 12]),
      slot('Upper Back', ['Row'], ['seated-cable-row', 'chest-supported-db-row'], [3, 8, 12], main),
      slot('Upper Back', ['Row'], ['bent-over-db-row', 'chest-supported-row'], [3, 8, 12]),
      slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'cable-lateral-raises'], [3, 8, 12]),
      slot('Biceps', ['Curl'], ['incline-db-curls', 'cable-curls'], [3, 8, 12]),
      slot('Triceps', ['Tricep Extension'], ['tricep-cable-pushdown', 'overhead-db-tricep-ext'], [3, 8, 12]),
    ],
  },
  {
    title: 'Lower Size — Quads, Hamstrings, Calves',
    slots: [
      // A front squat is an advanced lift outside a plan's main slots, so an
      // intermediate gets the hack squat — see meetsSkillGate in planner.ts.
      slot('Quads', ['Squat'], ['front-squat', 'hack-squat', 'goblet-squat'], [3, 8, 12]),
      slot('Quads', ['Lunge'], ['walking-lunges', 'forward-lunges'], [3, 8, 12]),
      slot('Quads', ['Leg Extension', 'Lunge'], ['leg-extension', 'dumbbell-step-up'], [3, 10, 15]),
      slot('Hamstrings', ['Leg Curl', 'Hip Hinge'], ['seated-leg-curl', 'single-leg-rdl', 'dumbbell-rdl'], [3, 10, 15]),
      slot('Calves', ['Calf Raise'], SEATED_CALF, [3, 8, 12]),
      slot('Calves', ['Calf Raise'], ['leg-press-calf-raise', 'standing-calf-raises', 'single-leg-calf-raise'], [3, 8, 12], { reuse: true }),
    ],
  },
];

// ── Dumbbell Full Body — the Dumbbell Stopgap ─────────────────────────────────
// The original alternates A and B over a two-week cycle. The app's week is
// fixed, so the third day carries B's row and A's press and hinge, which gives
// every lift the two exposures a week the alternation averages out to.

const db3 = [3, 6, 10] as Range;
const dbLunge = (reuse?: true) => slot('Quads', ['Lunge'], ['bulgarian-split-squat', 'reverse-lunges', 'forward-lunges', 'goblet-squat'], db3, { ...main, ...(reuse && { reuse }) });
const dbPress = (reuse?: true) => slot('Chest', ['Horizontal Press'], ['dumbbell-floor-press', 'dumbbell-bench-press'], db3, { ...main, ...(reuse && { reuse }) });
const dbHinge = (reuse?: true) => slot('Hamstrings', ['Hip Hinge'], ['dumbbell-rdl'], db3, { original: 'Dumbbell Stiff-Leg Deadlift', ...(reuse && { reuse }) });
const dbRow = (reuse?: true) => slot('Upper Back', ['Row'], ['bent-over-db-row', 'chest-supported-db-row'], db3, { ...main, ...(reuse && { reuse }) });
const dbShoulder = slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'standing-db-shoulder-press'], db3, main);
const plank = (reuse?: true) => slot('Abs', ['Plank'], ['plank'], [3, 20, 60], reuse ? { reuse } : {});

const stopgap: DayTemplate[] = [
  { title: 'Full Body A', slots: [dbLunge(), dbPress(), dbHinge(), plank()] },
  { title: 'Full Body B', slots: [dbLunge(true), dbShoulder, dbRow(), plank(true)] },
  { title: 'Full Body C', slots: [dbLunge(true), dbPress(true), dbRow(true), dbHinge(true)] },
];

// ── Bodyweight Full Body — r/bodyweightfitness Recommended Routine ────────────
// The original moves you to a harder version of a movement once 3×8 is easy.
// Each list below is that ladder, hardest first; the level gate picks the rung.
// The push-up, squat, row and hinge slots run to 12 because the app doesn't
// climb the ladder for you, and the easier rungs stop being work at 8.

const recommendedRoutine: DayTemplate = {
  title: 'Full Body',
  slots: [
    slot('Lats', ['Pull Up'], ['weighted-pull-ups', 'chin-ups', 'negative-pull-ups'], [3, 5, 8], { ...main, original: 'Pull-Up' }),
    slot('Quads', ['Squat', 'Lunge'], ['pistol-squat', 'bulgarian-split-squat', 'bodyweight-squat'], [3, 8, 12], { ...main, original: 'Shrimp Squat' }),
    slot('Chest', ['Dip', 'Horizontal Press'], ['weighted-dips', 'push-ups'], [3, 5, 8], { original: 'Parallel Bar Dip' }),
    slot('Hamstrings', ['Leg Curl', 'Hip Hinge', 'Hip Thrust'], ['nordic-hamstring-curl', 'sliding-leg-curl', 'glute-bridge'], [3, 8, 12]),
    slot('Upper Back', ['Row'], ['inverted-row', 'chest-supported-db-row', 'bent-over-db-row'], [3, 8, 12]),
    slot('Chest', ['Horizontal Press'], ['archer-push-ups', 'push-ups', 'incline-push-ups'], [3, 8, 12], { original: 'Push Ups' }),
    slot('Abs', ['Plank'], ['plank'], [2, 20, 60]),
    slot('Obliques', ['Anti-Rotation'], ['pallof-press', 'dead-bug'], [2, 8, 12]),
    slot('Lower Back', ['Hip Hinge', 'Anti-Rotation'], ['back-extensions', 'bird-dog'], [2, 8, 12], { original: 'Reverse Hyperextension' }),
  ],
};

// ── First Steps — designed here for a new lifter with two days ────────────────

const firstSteps: DayTemplate[] = [
  {
    title: 'Full Body A',
    slots: [
      slot('Quads', ['Leg Press', 'Squat'], ['leg-press', 'goblet-squat', 'dumbbell-squat'], [2, 8, 12], main),
      slot('Chest', ['Horizontal Press'], ['machine-chest-press', 'dumbbell-bench-press', 'push-ups'], [2, 8, 12], main),
      slot('Upper Back', ['Row'], ['seated-cable-row', 'chest-supported-row', 'chest-supported-db-row'], [2, 8, 12], main),
      slot('Hamstrings', ['Leg Curl', 'Hip Hinge'], ['seated-leg-curl', 'dumbbell-rdl'], [2, 8, 12]),
      slot('Delts', ['Vertical Press'], ['machine-shoulder-press', 'seated-db-overhead-press'], [2, 8, 12]),
      slot('Abs', ['Plank'], ['plank'], [2, 20, 40]),
    ],
  },
  {
    title: 'Full Body B',
    slots: [
      slot('Quads', ['Squat'], ['goblet-squat', 'dumbbell-squat', 'bodyweight-squat'], [2, 8, 12], { ...main, reuse: true }),
      slot('Lats', ['Pull Down', 'Pull Up'], ['lat-pull-down', 'assisted-pull-ups', 'negative-pull-ups', 'dumbbell-pullover', 'chest-supported-db-row'], [2, 8, 12], { ...main, reuse: true }),
      slot('Chest', ['Horizontal Press'], ['dumbbell-bench-press', 'dumbbell-floor-press', 'incline-push-ups'], [2, 8, 12], main),
      slot('Hamstrings', ['Hip Hinge'], ['dumbbell-rdl', 'kettlebell-deadlift'], [2, 8, 12], { reuse: true }),
      slot('Glutes', ['Hip Thrust'], ['hip-thrust-machine', 'dumbbell-hip-thrust', 'glute-bridge'], [2, 8, 12]),
      slot('Obliques', ['Anti-Rotation'], ['dead-bug', 'pallof-press'], [2, 8, 12]),
    ],
  },
];

// ── Lean & Strong — Jeff Nippard's minimalist plan ────────────────────────────
// Same movements and the same way of splitting them as days are added. Changed
// on purpose: dumbbell and bodyweight versions lead, and the reps sit at 10–15
// where the original opens with a heavy 4–6 set.

const lean = {
  press: slot('Chest', ['Horizontal Press'], ['dumbbell-bench-press', 'dumbbell-floor-press', 'push-ups'], [3, 10, 15], main),
  hinge: slot('Hamstrings', ['Hip Hinge'], ['dumbbell-rdl'], [3, 10, 15], main),
  pulldown: slot('Lats', ['Pull Down', 'Pull Up'], ['lat-pull-down', 'chin-ups', 'negative-pull-ups', 'dumbbell-pullover', 'chest-supported-db-row'], [3, 10, 15], { ...main, reuse: true }),
  stepUp: slot('Quads', ['Lunge'], ['dumbbell-step-up', 'reverse-lunges'], [2, 10, 15]),
  triceps: slot('Triceps', ['Tricep Extension'], ['overhead-db-tricep-ext', 'overhead-tricep-ext'], [2, 12, 15], { original: 'Overhead Cable Triceps Extension' }),
  lateral: slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'machine-lateral-raise'], [2, 12, 15], { original: 'Machine Lateral Raise' }),
  calves: slot('Calves', ['Calf Raise'], ['single-leg-calf-raise', 'leg-press-calf-raise'], [2, 12, 15], { original: 'Leg Press Toe Press' }),
  squat: slot('Quads', ['Squat'], ['goblet-squat', 'dumbbell-squat', 'bodyweight-squat'], [3, 10, 15], { ...main, original: 'Hack Squat' }),
  incline: slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press', 'incline-push-ups'], [3, 10, 15], { ...main, original: 'Incline Smith Machine Press' }),
  row: slot('Upper Back', ['Row'], ['chest-supported-db-row', 'bent-over-db-row'], [3, 10, 15], { ...main, reuse: true, original: 'T-Bar Row' }),
  legCurl: slot('Hamstrings', ['Leg Curl', 'Hip Thrust'], ['seated-leg-curl', 'sliding-leg-curl', 'glute-bridge'], [2, 10, 15]),
  curl: slot('Biceps', ['Curl'], ['dumbbell-curl', 'hammer-curls'], [2, 12, 15], { original: 'EZ Bar Curls' }),
  abs: slot('Abs', ['Crunch'], ['reverse-crunches', 'crunches'], [2, 12, 15], { original: 'Cable Crunch' }),
  // The extra exercises he suggests adding once the days are split
  shoulders: slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'standing-db-shoulder-press'], [2, 10, 15], { original: undefined }),
  glutes: slot('Glutes', ['Hip Thrust'], ['dumbbell-hip-thrust', 'glute-bridge'], [2, 10, 15], { original: undefined }),
  hammer: slot('Biceps', ['Curl'], ['hammer-curls', 'incline-db-curls'], [2, 12, 15], { original: undefined }),
  rearDelt: slot('Delts', ['Reverse Fly'], ['dumbbell-rear-delt-fly', 'band-pull-apart'], [2, 12, 15], { original: undefined }),
};
const leanFull1: DayTemplate = { title: 'Full Body A', slots: [lean.press, lean.hinge, lean.pulldown, lean.stepUp, lean.triceps, lean.lateral, lean.calves] };
const leanUpper1: DayTemplate = { title: 'Upper — Chest, Back, Shoulders', slots: [lean.press, lean.pulldown, lean.shoulders, lean.lateral, lean.triceps] };
const leanLower1: DayTemplate = { title: 'Lower — Hamstrings, Quads, Calves', slots: [lean.hinge, lean.stepUp, lean.glutes, lean.calves] };
const leanUpper2: DayTemplate = { title: 'Upper — Chest, Back, Arms', slots: [lean.incline, lean.row, lean.curl, lean.rearDelt] };
const leanLower2: DayTemplate = { title: 'Lower — Quads, Hamstrings, Abs', slots: [lean.squat, lean.legCurl, lean.abs] };
const re = (s: Slot): Slot => ({ ...s, reuse: true });

// ── Five-Day Hybrid — Dr. Swole's PPLUL ───────────────────────────────────────

const pplul: DayTemplate[] = [
  {
    title: 'Pull — Back, Biceps',
    slots: [
      slot('Upper Back', ['Row'], ROW, [4, 6, 10], main),
      slot('Lats', ['Pull Down', 'Pull Up'], PULLDOWN, [3, 8, 12], main),
      slot('Upper Back', ['Row'], ['seated-cable-row', 'chest-supported-db-row'], [3, 10, 15]),
      slot('Biceps', ['Curl'], ['hammer-curls', 'dumbbell-curl'], [3, 8, 12]),
      slot('Biceps', ['Curl'], ['cable-curls', 'concentration-curl'], [3, 10, 15]),
      slot('Delts', ['Face Pull', 'Reverse Fly'], ['face-pulls', 'dumbbell-rear-delt-fly'], [3, 10, 15], { original: 'Upright Row' }),
    ],
  },
  {
    title: 'Push — Chest, Delts, Triceps',
    slots: [
      slot('Chest', ['Horizontal Press'], BENCH, [4, 5, 8], main),
      slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press'], [3, 6, 10]),
      slot('Triceps', ['Tricep Extension'], ['skull-crushers', 'dumbbell-skull-crushers'], [3, 8, 12]),
      slot('Triceps', ['Tricep Extension'], ['tricep-cable-pushdown', 'overhead-db-tricep-ext'], [3, 10, 15]),
      slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'machine-lateral-raise'], [3, 8, 12]),
      slot('Delts', ['Lateral Raise', 'Reverse Fly'], ['cable-lateral-raises', 'machine-lateral-raise', 'db-y-raise'], [3, 10, 15]),
    ],
  },
  {
    title: 'Legs — Quads, Hamstrings, Calves',
    slots: [
      slot('Quads', ['Squat'], SQUAT, [4, 5, 8], heavy),
      slot('Hamstrings', ['Hip Hinge'], ['romanian-deadlifts', 'dumbbell-rdl'], [3, 6, 10], heavy),
      slot('Quads', ['Leg Press', 'Squat', 'Lunge'], LEG_PRESS, [3, 8, 12]),
      slot('Quads', ['Lunge'], ['walking-lunges', 'forward-lunges'], [3, 8, 12]),
      slot('Calves', ['Calf Raise'], STANDING_CALF, [4, 8, 12]),
      slot('Abs', ['Crunch'], ['cable-crunch', 'reverse-crunches'], [3, 10, 15], { original: undefined }),
    ],
  },
  {
    title: 'Upper — Shoulders, Chest, Back, Arms',
    slots: [
      slot('Delts', ['Vertical Press'], ['barbell-overhead-press', 'seated-db-overhead-press'], [3, 5, 8], main),
      slot('Chest', ['Horizontal Press'], ['dumbbell-bench-press', 'machine-chest-press'], [3, 8, 12], main),
      slot('Lats', ['Pull Up', 'Pull Down'], ['chin-ups', 'lat-pull-down', 'dumbbell-pullover'], [4, 6, 10], { ...main, reuse: true }),
      slot('Biceps', ['Curl'], ['incline-db-curls', 'preacher-curls'], [4, 8, 12]),
      slot('Triceps', ['Horizontal Press', 'Tricep Extension'], ['close-grip-bench-press', 'overhead-tricep-ext'], [3, 6, 10]),
      slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises'], [4, 8, 12], { reuse: true }),
    ],
  },
  {
    title: 'Lower — Hamstrings, Quads, Calves',
    slots: [
      slot('Glutes', ['Hip Hinge'], ['conventional-deadlift', 'trap-bar-deadlift'], [3, 5, 8], heavy),
      slot('Quads', ['Squat', 'Leg Press'], ['front-squat', 'hack-squat', 'goblet-squat'], [4, 6, 10]),
      slot('Quads', ['Leg Extension', 'Lunge'], ['leg-extension', 'bulgarian-split-squat'], [3, 10, 15]),
      slot('Hamstrings', ['Leg Curl'], LEG_CURL, [3, 10, 15]),
      slot('Calves', ['Calf Raise'], ['seated-calf-raises', 'leg-press-calf-raise', 'standing-calf-raises', 'single-leg-calf-raise'], [4, 10, 15], { original: 'Machine Calf Raise', reuse: true }),
      slot('Abs', ['Crunch'], ['captains-chair-knee-raise', 'crunches'], [3, 10, 15], { original: undefined }),
    ],
  },
];

// ── Glute Focus — Strong Curves ───────────────────────────────────────────────
// The original spends its first month on bodyweight, its second on dumbbells
// and its third on the barbell. The level gate stands in for that: a beginner
// thrusts on the machine or with a dumbbell, everyone else with the bar. A
// beginner also does two sets instead of three on the squats and hinges, which
// feed the glutes too and would otherwise put them far past a novice's week.

const THRUST = ['hip-thrusts', 'hip-thrust-machine', 'dumbbell-hip-thrust', 'glute-bridge'];
const curvesA = (legSets: number): DayTemplate => ({
  title: 'Full Body A — Glutes, Back, Chest',
  slots: [
    slot('Glutes', ['Hip Thrust'], THRUST, [3, 8, 12], main),
    slot('Upper Back', ['Row'], ['bent-over-db-row', 'chest-supported-db-row'], [3, 8, 12], main),
    slot('Quads', ['Squat'], ['goblet-squat', 'dumbbell-squat'], [legSets, 10, 20], { ...main, original: 'Dumbbell Box Squat' }),
    slot('Chest', ['Horizontal Press'], ['dumbbell-bench-press', 'machine-chest-press', 'push-ups'], [3, 8, 12], main),
    slot('Hamstrings', ['Hip Hinge'], ['dumbbell-rdl'], [legSets, 10, 20]),
    slot('Abductors', ['Abduction'], ['lateral-band-walk', 'hip-abduction'], [1, 15, 30]),
    slot('Abs', ['Plank'], ['plank'], [1, 30, 60]),
  ],
});
const curvesB = (legSets: number, beginner = false): DayTemplate => ({
  title: 'Full Body B — Glutes, Lats, Shoulders',
  slots: [
    slot('Glutes', ['Hip Thrust'], ['glute-bridge', 'dumbbell-hip-thrust'], [3, 10, 20], { original: 'Single-Leg Glute Bridge' }),
    slot('Lats', ['Pull Down', 'Pull Up'], ['lat-pull-down', 'assisted-pull-ups', 'negative-pull-ups', 'dumbbell-pullover', 'chest-supported-db-row'], [3, 8, 12], { ...main, reuse: true }),
    slot('Quads', ['Lunge'], ['dumbbell-step-up', 'reverse-lunges'], [legSets, 10, 20], main),
    slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'machine-shoulder-press'], [3, 8, 12], main),
    slot('Lower Back', ['Hip Hinge'], ['back-extensions'], [legSets, 10, 20]),
    ...(beginner ? [] : [slot('Abductors', ['Abduction'], ['clamshell', 'cable-hip-abduction'], [1, 15, 30])]),
    slot('Obliques', ['Plank'], ['side-plank'], [1, 20, 45]),
  ],
});
const curvesC = (legSets: number): DayTemplate => ({
  title: 'Full Body C — Glutes, Back, Chest',
  slots: [
    slot('Glutes', ['Hip Thrust'], THRUST, [3, 12, 20], { reuse: true }),
    slot('Upper Back', ['Row'], ['seated-cable-row', 'inverted-row', 'chest-supported-db-row'], [3, 8, 12], { ...main, reuse: true }),
    slot('Quads', ['Squat', 'Leg Press', 'Lunge'], ['bulgarian-split-squat', 'leg-press', 'bodyweight-squat'], [legSets, 10, 20], main),
    slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press', 'incline-push-ups'], [3, 8, 12], main),
    slot('Hamstrings', ['Hip Hinge'], ['single-leg-rdl', 'dumbbell-rdl'], [legSets, 10, 20], { reuse: true }),
    slot('Abductors', ['Abduction'], ['hip-abduction', 'banded-hip-abduction'], [1, 15, 30]),
    slot('Abs', ['Crunch'], ['crunches'], [1, 15, 30]),
  ],
});

// ── The registry ──────────────────────────────────────────────────────────────
// Order breaks ties, so the more specific plan comes first.

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'glute-focus',
    name: 'Glute Focus',
    source: 'Strong Curves by Bret Contreras and Kellie Davis',
    sourceShort: 'Strong Curves',
    blurb: 'Every workout opens with a hip thrust or bridge while you are fresh, then covers the rest of the body, so glutes get the most work without anything else being dropped.',
    goals: { hypertrophy: 10, general: 10, 'fat-loss': 10 },
    levels: { beginner: 1, intermediate: 1, advanced: 1 },
    equipment: ['full-gym', 'home-rack', 'dumbbells-only', 'minimal'],
    focusMuscle: 'Glutes',
    sessionMinutes: 75,
    layouts: {
      3: [curvesA(3), curvesB(3), curvesC(3)],
      // A fourth session spreads the squat and hinge sets out instead of adding to them
      4: [curvesA(2), curvesB(2), again(curvesA(2)), curvesC(2)],
    },
    beginnerLayouts: { 3: [curvesA(2), curvesB(2, true), curvesC(2)] },
  },
  {
    id: 'lean-strong',
    name: 'Lean & Strong',
    source: 'Jeff Nippard\'s minimalist workout plan',
    sourceShort: 'Jeff Nippard\'s minimalist plan',
    blurb: 'Short sessions built on a few big movements, mostly with dumbbells and your own bodyweight for 10–15 reps. The lifting is there to keep your muscle while you diet; the fat loss itself comes from eating less than you burn.',
    goals: { 'fat-loss': 6 },
    levels: { beginner: 1, intermediate: 1, advanced: 1 },
    equipment: ['full-gym', 'home-rack', 'dumbbells-only', 'minimal'],
    sessionMinutes: 65,
    layouts: {
      2: [leanFull1, { title: 'Full Body B', slots: [lean.squat, lean.incline, lean.row, lean.legCurl, lean.curl, lean.abs] }],
      3: [leanFull1, leanUpper2, leanLower2].map((d, i) =>
        i === 1 ? { ...d, slots: [...d.slots, re(lean.lateral), re(lean.triceps)] }
          : i === 2 ? { ...d, slots: [...d.slots, lean.glutes, re(lean.calves)] } : d),
      4: [
        leanUpper1, leanLower1, { ...leanUpper2, slots: [...leanUpper2.slots, re(lean.triceps)] },
        { ...leanLower2, slots: [...leanLower2.slots, re(lean.calves)] },
      ],
      5: [
        leanUpper1, leanLower1,
        { title: 'Push — Chest, Delts, Triceps', slots: [lean.incline, re(lean.shoulders), re(lean.lateral), re(lean.triceps)] },
        { title: 'Pull — Back, Biceps, Rear Delts', slots: [lean.row, re(lean.pulldown), lean.curl, lean.hammer, lean.rearDelt] },
        { title: 'Legs — Quads, Hamstrings, Abs', slots: [lean.squat, lean.legCurl, re(lean.calves), lean.abs] },
      ],
    },
  },
  {
    id: 'bodyweight-full-body',
    name: 'Bodyweight Full Body',
    source: 'the r/bodyweightfitness Recommended Routine',
    sourceShort: 'the Recommended Routine',
    blurb: 'A pull-up, a squat, a dip, a hinge, a row and a push-up, three times a week. When you reach the top of the reps on something, swap it for the next harder version.',
    goals: { hypertrophy: 4, strength: 4, general: 4, athletic: 4 },
    levels: { beginner: 1, intermediate: 1, advanced: 1 },
    equipment: ['minimal'],
    sessionMinutes: 90,
    layouts: { 3: [recommendedRoutine, again(recommendedRoutine), again(recommendedRoutine)] },
  },
  {
    id: 'dumbbell-full-body',
    name: 'Dumbbell Full Body',
    source: 'the Dumbbell Stopgap from the r/Fitness wiki',
    sourceShort: 'the Dumbbell Stopgap',
    blurb: 'Four movements a session with nothing but dumbbells: a lunge, a press, a row or hinge, and a plank. Hit three sets of ten and take the next pair up.',
    goals: { hypertrophy: 4, strength: 4, general: 4, athletic: 4 },
    levels: { beginner: 1, intermediate: 1 },
    equipment: ['dumbbells-only'],
    sessionMinutes: 55,
    layouts: { 3: stopgap },
  },
  {
    id: 'first-steps',
    name: 'First Steps',
    blurb: 'Two full-body workouts that use machines and dumbbells and train every big muscle in both. Two sets of each on purpose: enough to grow on when you are new, and the coach adds more once it can see you recovering.',
    goals: { hypertrophy: 3, strength: 3, general: 3, athletic: 3 },
    levels: { beginner: 1 },
    equipment: ['full-gym', 'home-rack', 'dumbbells-only', 'minimal'],
    sessionMinutes: 50,
    layouts: { 2: firstSteps },
  },
  {
    id: 'classic-upper-lower',
    name: 'Classic Upper / Lower',
    source: 'the Generic Bulking Routine by Lyle McDonald',
    sourceShort: 'the Generic Bulking Routine',
    blurb: 'Two upper and two lower days. Each opens with heavy sets of 6–8 on the big lifts, follows with 10–12s, and keeps arm work short because the presses and rows already train them.',
    goals: { hypertrophy: 4, general: 4 },
    levels: { intermediate: 2, advanced: 1 },
    equipment: ['full-gym', 'home-rack'],
    sessionMinutes: 70,
    layouts: {
      4: [
        gbrLower,
        gbrUpper(slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'machine-shoulder-press'], [3, 10, 12])),
        again(gbrLower),
        again(gbrUpper(slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-barbell-press'], [3, 10, 12]))),
      ],
    },
  },
  {
    id: 'power-size',
    name: 'Power + Size',
    source: 'PHUL by Brandon Campbell',
    sourceShort: 'PHUL',
    blurb: 'Two heavy days in the 3–5 range to build strength, then two lighter ones in the 8–12 range to build size, so every muscle is trained both ways each week.',
    goals: { hypertrophy: 4, strength: 4, athletic: 4 },
    levels: { intermediate: 1, advanced: 2 },
    equipment: ['full-gym', 'home-rack'],
    sessionMinutes: 75,
    layouts: { 4: phul },
  },
  {
    id: 'five-day-hybrid',
    name: 'Five-Day Hybrid',
    source: 'the PPLUL split by Dr. Swole',
    sourceShort: 'PPLUL',
    blurb: 'Pull, push and legs, then an upper and a lower day. Every muscle is trained twice, and the legs get as much attention as the upper body.',
    goals: { hypertrophy: 4, general: 4 },
    levels: { intermediate: 1, advanced: 1 },
    equipment: ['full-gym', 'home-rack'],
    sessionMinutes: 80,
    layouts: { 5: pplul },
  },
];

export function planTemplate(id: string | null | undefined): PlanTemplate | null {
  return PLAN_TEMPLATES.find(t => t.id === id) ?? null;
}

/** Beginners train at most this many days, whatever they picked. */
export const BEGINNER_MAX_DAYS = 4;

/** The training days a plan is laid out for: 2–6, and never more than 4 for a beginner. */
export function planDays(daysPerWeek: number, experience: ExperienceLevel): number {
  return Math.min(experience === 'beginner' ? BEGINNER_MAX_DAYS : 6, Math.max(2, daysPerWeek));
}

/** The plan's week for this athlete, or null when it isn't written for that many days. */
export function templateLayout(t: PlanTemplate, daysPerWeek: number, experience: ExperienceLevel): DayTemplate[] | null {
  const layouts = experience === 'beginner' ? t.beginnerLayouts ?? t.layouts : t.layouts;
  return layouts[planDays(daysPerWeek, experience)] ?? null;
}

export interface TemplateQuery {
  goal: Goal;
  daysPerWeek: number;
  experience: ExperienceLevel;
  equipmentAccess?: EquipmentAccess;
  priorityMuscles?: MuscleGroup[];
}

/** Flagging more muscles than this is asking for balance, not for a specialization. */
const MAX_FOCUS_MUSCLES = 2;

/**
 * The published plans that suit this athlete, best first. Empty when none does,
 * and the planner then lays out its own split.
 */
export function matchTemplates(q: TemplateQuery): PlanTemplate[] {
  const access = q.equipmentAccess ?? 'full-gym';
  const priorities = q.priorityMuscles ?? [];
  const fit = (t: PlanTemplate): number => {
    const goal = t.goals[q.goal] ?? 0;
    const level = t.levels[q.experience] ?? 0;
    if (!goal || !level || !templateLayout(t, q.daysPerWeek, q.experience) || !t.equipment.includes(access)) return 0;
    if (t.focusMuscle && !(priorities.length <= MAX_FOCUS_MUSCLES && priorities.includes(t.focusMuscle))) return 0;
    return goal + level;
  };
  return PLAN_TEMPLATES
    .map(t => ({ t, score: fit(t) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(x => x.t);
}

// ── The plan and its two alternatives ─────────────────────────────────────────

export interface PlanChoice {
  /** null = the coach's own layout */
  templateId: PlanTemplateId | null;
  /** what to plan with: the athlete's own answer, unless this plan runs on other days */
  daysPerWeek: number;
  /** why it is offered, and what it asks the athlete to give up */
  note: string;
}

/** Goals close enough that a plan written for one still serves the other, nearest first. */
const NEAR_GOALS: Partial<Record<Goal, Goal[]>> = {
  hypertrophy: ['general', 'strength'],
  strength: ['hypertrophy', 'general'],
  general: ['hypertrophy', 'strength'],
  athletic: ['strength', 'hypertrophy'],
  'fat-loss': ['general', 'hypertrophy'],
};
const PLAN_CHOICES = 3;
const MAX_FEWER_DAYS = 2;
const MAX_MORE_DAYS = 1;
// What each compromise costs in the ranking. Giving up the athlete's own number
// of days matters most, and asking for a day more matters more than a day less.
const GOAL_COST = 1;
const DUMBBELL_COST = 1;
const BODYWEIGHT_COST = 2;
const OWN_LAYOUT_COST = 2;
const FEWER_DAY_COST = 3;
const MORE_DAY_COST = 4;
/** the coach's layout on other days only fills a list nothing else can */
const MOVED_LAYOUT_COST = 3;

const dayCost = (diff: number) => (diff < 0 ? -diff * FEWER_DAY_COST : diff * MORE_DAY_COST);

/**
 * The recommended plan, then the others that could also work, always three.
 * The first is the best exact match, or the coach's own layout when no plan
 * matches. The rest are other exact matches, then the closest compromises; the
 * athlete's level is never one of them. Sport-support plans come from sports.ts
 * and have no alternatives, so the list is empty.
 */
export function planChoices(q: TemplateQuery): PlanChoice[] {
  if (q.goal === 'sport-support') return [];
  const days = planDays(q.daysPerWeek, q.experience);
  const access = q.equipmentAccess ?? 'full-gym';
  const priorities = q.priorityMuscles ?? [];
  const exact = matchTemplates(q);
  const daysNote = (d: number) => `Trains ${d} days a week instead of ${days}.`;

  const ranked: { choice: PlanChoice; cost: number }[] = exact.map((t, i) => ({
    choice: {
      templateId: t.id, daysPerWeek: q.daysPerWeek,
      note: i === 0
        ? `The closest match for your goal, your level, your equipment and ${days} days a week.`
        : 'Also fits your goal, your level, your equipment and your days.',
    },
    cost: i === 0 ? -1 : 0,
  }));

  for (const t of PLAN_TEMPLATES) {
    if (exact.includes(t) || !t.levels[q.experience]) continue;
    if (t.focusMuscle && !(priorities.length <= MAX_FOCUS_MUSCLES && priorities.includes(t.focusMuscle))) continue;
    // A rack or a gym also has everything a dumbbell or bodyweight plan needs
    const lighterGear = !t.equipment.includes(access);
    if (lighterGear && access !== 'full-gym' && access !== 'home-rack') continue;
    const nearGoal = t.goals[q.goal] ? null : (NEAR_GOALS[q.goal] ?? []).find(g => t.goals[g]);
    if (nearGoal === undefined) continue;
    const layouts = Object.keys(q.experience === 'beginner' ? t.beginnerLayouts ?? t.layouts : t.layouts).map(Number)
      .filter(d => d - days >= -MAX_FEWER_DAYS && d - days <= MAX_MORE_DAYS && planDays(d, q.experience) === d)
      .sort((a, b) => dayCost(a - days) - dayCost(b - days));
    if (layouts.length === 0) continue;
    const d = layouts[0];
    ranked.push({
      choice: {
        templateId: t.id, daysPerWeek: d === days ? q.daysPerWeek : d,
        note: [
          d === days ? '' : daysNote(d),
          nearGoal ? `Written for ${goalLabel(nearGoal).toLowerCase()} rather than ${goalLabel(q.goal).toLowerCase()}.` : '',
          lighterGear ? 'Uses less equipment than you have.' : '',
        ].filter(Boolean).join(' '),
      },
      cost: dayCost(d - days) + (nearGoal ? GOAL_COST : 0) + (!lighterGear ? 0 : t.equipment.includes('dumbbells-only') ? DUMBBELL_COST : BODYWEIGHT_COST),
    });
  }

  ranked.push({
    choice: {
      templateId: null, daysPerWeek: q.daysPerWeek,
      note: exact.length === 0
        ? `No published plan here fits all of your answers, so the coach laid out ${days} days for you.`
        : 'Laid out by the coach from your answers, not taken from a published plan.',
    },
    cost: exact.length === 0 ? -1 : OWN_LAYOUT_COST,
  });
  for (const d of [days - 1, days + 1, days - 2, days + 2]) {
    if (d < 2 || planDays(d, q.experience) !== d) continue;
    ranked.push({
      choice: { templateId: null, daysPerWeek: d, note: `${daysNote(d)} Laid out by the coach from your answers.` },
      cost: OWN_LAYOUT_COST + MOVED_LAYOUT_COST + dayCost(d - days),
    });
  }
  return ranked.sort((a, b) => a.cost - b.cost).slice(0, PLAN_CHOICES).map(r => r.choice);
}
