// ── Plan templates ────────────────────────────────────────────────────────────
// Published training plans as data, so a new lifter gets a plan people already
// run instead of a layout invented here. Each one keeps the original's days,
// lifts, sets and reps wherever the app can express them; planner.ts then fits
// it to the athlete (level, equipment, injuries, lifts they already train, the
// weekly volume ceiling).
//
// This file is data plus one matcher. The Swift copy is GENERATED from it
// (ios/parity/cases/planTemplates.parity.ts), so a plan is only edited here.
// Half of them progress by double progression in the original too, which is what
// the coach already does. The others bring their own loading (5/3/1, GZCLP, …);
// their slots name a rule in loading.ts, which runs it.
//
// Where each came from, and what was changed: docs/plan-templates.md.

import type { MuscleGroup, MovementPattern } from './taxonomy';
import type { EquipmentAccess, ExperienceLevel, Goal, PhaseKind } from './plan';
import { goalLabel, programKind } from './plan';
import type { PlanGear } from './gear';
import type { DayTemplate, Slot } from './sports';
import type { WorkoutDay } from './program';
import { DIFFICULTY_RANK, EXERCISE_MAP } from './exercises';
import { sizedDayForWeek } from './loading';
import { minutesFor } from './coach';
import { variationName } from './variations';

export type PlanTemplateId =
  | 'classic-upper-lower' | 'power-size' | 'dumbbell-full-body' | 'bodyweight-full-body'
  | 'first-steps' | 'lean-strong' | 'five-day-hybrid' | 'glute-focus'
  | 'barbell-basics' | 'tiered-strength' | 'two-day-strength' | 'heavy-volume'
  | 'starter-push-pull-legs' | 'starter-upper-lower' | 'minimalist-upper-lower'
  | 'advanced-power-size' | 'push-pull-legs' | 'powerlifting-base' | 'powerlifting-peak'
  | 'every-direction' | 'kettlebell-strength';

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
  /** the plan is this kind of training by definition, whatever else the athlete owns (gear.ts) */
  only?: PlanGear;
  /** only matched when the athlete made this muscle a priority */
  focusMuscle?: MuscleGroup;
  /** needs barbell lifts from day one: a beginner is only matched when comfortable with them */
  barbell?: boolean;
  /**
   * Run at the author's own set counts. The planner neither trims it to the
   * weekly ceiling nor adds sets for a weak point, and says so.
   */
  asWritten?: boolean;
  /** the weights start light by design, so the block needs no introductory week */
  lightStart?: boolean;
  /** a plan that is a fixed cycle: these weeks, whatever block length was picked */
  phases?: PhaseKind[];
  /** how its weights go up, in place of the planner's own explanation */
  progression?: string;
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
    original: variationName(EXERCISE_MAP.get(preferIds[0])!.name, extra), ...extra,
  };
}

const main = { main: true } as const;
/** a barbell squat or hinge the original programs even beside another one */
const heavy = { main: true, heavy: true } as const;
// The original's extras. A published plan's full list is a lot of exercises for
// most people, so the smaller work and the third lift for a muscle wait until
// the athlete's level calls for them. An advanced lifter gets the plan as written.
const fromMid = { from: 'intermediate' } as const;
const fromAdv = { from: 'advanced' } as const;

/** The same workout again later in the week, on the same exercises. */
const again = (day: DayTemplate): DayTemplate =>
  ({ ...day, slots: day.slots.map(s => ({ ...s, reuse: true })) });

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

// He suggests other main lifts on the second lower day, and cutting back when it
// is too much. So below advanced the two barbell lifts take a day each: the squat
// opens one and the deadlift the other, never both before the leg press.

const gbrSquat = slot('Quads', ['Squat'], SQUAT, [4, 6, 8], heavy);
const gbrHinge = slot('Hamstrings', ['Hip Hinge'], ['romanian-deadlifts', 'dumbbell-rdl'], [3, 6, 8], { ...heavy, original: 'Stiff-Leg Deadlift' });
const gbrLegPress = slot('Quads', ['Leg Press', 'Squat', 'Lunge'], LEG_PRESS, [3, 10, 12]);
const gbrLegCurl = slot('Hamstrings', ['Leg Curl'], LEG_CURL, [3, 10, 12]);
const gbrStandingCalf = slot('Calves', ['Calf Raise'], STANDING_CALF, [3, 6, 8]);
const gbrSeatedCalf = slot('Calves', ['Calf Raise'], SEATED_CALF, [3, 10, 12]);
const gbrLower = (lead: 'squat' | 'hinge'): DayTemplate => ({
  title: lead === 'squat' ? 'Lower — Quads, Hamstrings, Calves' : 'Lower — Hamstrings, Quads, Calves',
  slots: [
    { ...gbrSquat, ...(lead === 'hinge' && fromAdv) }, { ...gbrHinge, ...(lead === 'squat' && fromAdv) },
    gbrLegPress, gbrLegCurl, gbrStandingCalf, { ...gbrSeatedCalf, ...(lead === 'squat' && fromAdv) },
  ],
});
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
      slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press'], [3, 6, 10], fromAdv),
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
      slot('Quads', ['Leg Press', 'Squat', 'Lunge'], LEG_PRESS, [4, 10, 15], fromAdv),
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
      slot('Upper Back', ['Row'], ['bent-over-db-row', 'chest-supported-row'], [3, 8, 12], fromAdv),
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
      slot('Calves', ['Calf Raise'], ['leg-press-calf-raise', 'standing-calf-raises', 'single-leg-calf-raise'], [3, 8, 12], { reuse: true, ...fromAdv }),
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

// Nothing in it needs more than a bar to hang from, and the plan says so (`only`).

const recommendedRoutine: DayTemplate = {
  title: 'Full Body',
  slots: [
    slot('Lats', ['Pull Up'], ['weighted-pull-ups', 'chin-ups', 'negative-pull-ups'], [3, 5, 8], { ...main, original: 'Pull-Up' }),
    slot('Quads', ['Squat', 'Lunge'], ['pistol-squat', 'bodyweight-split-squat', 'bodyweight-squat'], [3, 8, 12], { ...main, original: 'Shrimp Squat' }),
    slot('Chest', ['Dip', 'Horizontal Press'], ['weighted-dips', 'push-ups'], [3, 5, 8], { original: 'Parallel Bar Dip', ...fromAdv }),
    slot('Hamstrings', ['Leg Curl', 'Hip Hinge', 'Hip Thrust'], ['nordic-hamstring-curl', 'sliding-leg-curl', 'glute-bridge'], [3, 8, 12]),
    slot('Upper Back', ['Row'], ['inverted-row'], [3, 8, 12], main),
    slot('Chest', ['Horizontal Press'], ['archer-push-ups', 'push-ups', 'incline-push-ups'], [3, 8, 12], { ...main, original: 'Push Ups' }),
    slot('Abs', ['Plank'], ['plank'], [2, 20, 60], fromMid),
    slot('Obliques', ['Anti-Rotation'], ['dead-bug'], [2, 8, 12], { original: 'Pallof Press', ...fromAdv }),
    slot('Lower Back', ['Hip Hinge', 'Anti-Rotation'], ['back-extensions', 'bird-dog'], [2, 8, 12], { original: 'Reverse Hyperextension', ...fromAdv }),
  ],
};

// ── First Steps — designed here for a new lifter with two days ────────────────

const firstSteps: DayTemplate[] = [
  {
    title: 'Full Body A',
    slots: [
      slot('Quads', ['Leg Press', 'Squat'], ['leg-press', 'goblet-squat', 'dumbbell-squat'], [3, 8, 12], main),
      slot('Chest', ['Horizontal Press'], ['machine-chest-press', 'dumbbell-bench-press', 'push-ups'], [3, 8, 12], main),
      slot('Upper Back', ['Row'], ['seated-cable-row', 'chest-supported-row', 'chest-supported-db-row'], [3, 8, 12], main),
      slot('Hamstrings', ['Leg Curl', 'Hip Hinge'], ['seated-leg-curl', 'dumbbell-rdl'], [2, 8, 12]),
      slot('Delts', ['Vertical Press'], ['machine-shoulder-press', 'seated-db-overhead-press'], [2, 8, 12]),
    ],
  },
  {
    title: 'Full Body B',
    slots: [
      slot('Quads', ['Squat'], ['goblet-squat', 'dumbbell-squat', 'bodyweight-squat'], [3, 8, 12], { ...main, reuse: true }),
      slot('Lats', ['Pull Down', 'Pull Up'], ['lat-pull-down', 'assisted-pull-ups', 'negative-pull-ups', 'dumbbell-pullover', 'chest-supported-db-row'], [3, 8, 12], { ...main, reuse: true }),
      slot('Chest', ['Horizontal Press'], ['dumbbell-bench-press', 'dumbbell-floor-press', 'incline-push-ups'], [3, 8, 12], main),
      slot('Hamstrings', ['Hip Hinge'], ['dumbbell-rdl', 'kettlebell-deadlift'], [2, 8, 12], { reuse: true }),
      slot('Abs', ['Plank'], ['plank'], [2, 20, 40]),
    ],
  },
];

// ── A new lifter in a full gym — three days or four ───────────────────────────
// Machines lead, dumbbells follow, no barbells. Three days split by movement;
// four alternate one upper and one lower workout, so each is practised twice.

const starter = {
  chest: slot('Chest', ['Horizontal Press'], ['machine-chest-press', 'dumbbell-bench-press'], [3, 8, 12], main),
  incline: slot('Chest', ['Horizontal Press'], ['incline-machine-chest-press', 'incline-dumbbell-press'], [3, 8, 12]),
  shoulders: slot('Delts', ['Vertical Press'], ['machine-shoulder-press', 'seated-db-overhead-press'], [2, 8, 12]),
  lateral: slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'machine-lateral-raise'], [2, 12, 15]),
  triceps: slot('Triceps', ['Tricep Extension'], ['tricep-cable-pushdown', 'overhead-db-tricep-ext'], [2, 10, 15]),
  pulldown: slot('Lats', ['Pull Down', 'Pull Up'], ['lat-pull-down', 'assisted-pull-ups'], [3, 8, 12], main),
  row: slot('Upper Back', ['Row'], ['seated-cable-row', 'chest-supported-row', 'chest-supported-db-row'], [3, 8, 12], main),
  dbRow: slot('Upper Back', ['Row'], ['chest-supported-db-row', 'bent-over-db-row'], [2, 8, 12]),
  rearDelt: slot('Delts', ['Face Pull', 'Reverse Fly'], ['face-pulls', 'dumbbell-rear-delt-fly'], [2, 12, 15]),
  curl: slot('Biceps', ['Curl'], ['dumbbell-curl', 'hammer-curls'], [2, 10, 15]),
  legPress: slot('Quads', ['Leg Press', 'Squat'], ['leg-press', 'hack-squat', 'goblet-squat'], [3, 8, 12], main),
  hinge: slot('Hamstrings', ['Hip Hinge'], ['dumbbell-rdl', 'kettlebell-deadlift'], [3, 8, 12], main),
  legCurl: slot('Hamstrings', ['Leg Curl'], ['seated-leg-curl', 'lying-leg-curl'], [2, 10, 15]),
  calves: slot('Calves', ['Calf Raise'], ['standing-calf-raises', 'leg-press-calf-raise', 'single-leg-calf-raise'], [3, 10, 15]),
  abs: slot('Abs', ['Plank'], ['plank'], [2, 20, 40]),
};
const starterPpl: DayTemplate[] = [
  { title: 'Push — Chest, Shoulders, Triceps', slots: [starter.chest, starter.incline, { ...starter.shoulders, main: true }, starter.lateral, starter.triceps] },
  { title: 'Pull — Back, Biceps, Rear Delts', slots: [starter.pulldown, starter.row, starter.dbRow, starter.rearDelt, starter.curl] },
  { title: 'Legs — Quads, Hamstrings, Calves, Abs', slots: [starter.legPress, starter.hinge, starter.legCurl, starter.calves, starter.abs] },
];
// Arms take turns, so neither upper day runs past five exercises
const starterUpper = (arms: Slot): DayTemplate => ({
  title: 'A: Upper — Chest, Back, Shoulders, Arms',
  slots: [starter.chest, starter.row, starter.pulldown, starter.shoulders, arms],
});
const starterLower: DayTemplate = {
  title: 'B: Lower — Quads, Hamstrings, Calves, Abs',
  slots: [starter.legPress, starter.hinge, starter.legCurl, starter.calves, starter.abs],
};

// ── Lean & Strong — Jeff Nippard's minimalist plan ────────────────────────────
// Same movements and the same way of splitting them as days are added. Changed
// on purpose: dumbbell and bodyweight versions lead, and the reps sit at 10–15
// where the original opens with a heavy 4–6 set. He does the pulldown and the
// row one set with each of two grips; here each grip gets half the block, so
// there is something to progress. His calf raise stops at the bottom of every rep.

const lean = {
  press: slot('Chest', ['Horizontal Press'], ['dumbbell-bench-press', 'dumbbell-floor-press', 'push-ups'], [3, 10, 15], main),
  hinge: slot('Hamstrings', ['Hip Hinge'], ['dumbbell-rdl'], [3, 10, 15], main),
  pulldown: slot('Lats', ['Pull Down', 'Pull Up'], ['lat-pull-down', 'chin-ups', 'negative-pull-ups', 'dumbbell-pullover', 'chest-supported-db-row'], [3, 10, 15], { ...main, reuse: true, later: { grip: 'underhand' } }),
  stepUp: slot('Quads', ['Lunge'], ['dumbbell-step-up', 'reverse-lunges'], [2, 10, 15]),
  triceps: slot('Triceps', ['Tricep Extension'], ['overhead-db-tricep-ext', 'overhead-tricep-ext'], [2, 12, 15], { original: 'Overhead Cable Triceps Extension' }),
  lateral: slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'machine-lateral-raise'], [2, 12, 15], { original: 'Machine Lateral Raise' }),
  calves: slot('Calves', ['Calf Raise'], ['single-leg-calf-raise', 'leg-press-calf-raise'], [2, 12, 15], { original: 'Leg Press Toe Press', technique: 'paused' }),
  squat: slot('Quads', ['Squat'], ['goblet-squat', 'dumbbell-squat', 'bodyweight-squat'], [3, 10, 15], { ...main, original: 'Hack Squat' }),
  incline: slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press', 'incline-push-ups'], [3, 10, 15], { ...main, original: 'Incline Smith Machine Press' }),
  row: slot('Upper Back', ['Row'], ['chest-supported-db-row', 'bent-over-db-row'], [3, 10, 15], { ...main, reuse: true, original: 'T-Bar Row', later: { grip: 'wide' } }),
  legCurl: slot('Hamstrings', ['Leg Curl', 'Hip Thrust'], ['seated-leg-curl', 'sliding-leg-curl', 'glute-bridge'], [2, 10, 15]),
  curl: slot('Biceps', ['Curl'], ['dumbbell-curl', 'hammer-curls'], [2, 12, 15], { original: 'EZ Bar Curls' }),
  abs: slot('Abs', ['Crunch'], ['reverse-crunches', 'crunches'], [2, 12, 15], { original: 'Cable Crunch' }),
  // The extra exercises he suggests adding once the days are split
  shoulders: slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'standing-db-shoulder-press'], [2, 10, 15], { original: undefined }),
  glutes: slot('Glutes', ['Hip Thrust'], ['dumbbell-hip-thrust', 'glute-bridge'], [2, 10, 15], { original: undefined }),
  hammer: slot('Biceps', ['Curl'], ['hammer-curls', 'incline-db-curls'], [2, 12, 15], { original: undefined }),
  rearDelt: slot('Delts', ['Reverse Fly'], ['dumbbell-rear-delt-fly', 'band-pull-apart'], [2, 12, 15], { original: undefined }),
};
const leanFull1: DayTemplate = {
  title: 'Full Body A',
  slots: [lean.press, lean.hinge, lean.pulldown, lean.stepUp, lean.triceps, { ...lean.lateral, ...fromMid }, { ...lean.calves, ...fromAdv }],
};
const leanUpper1: DayTemplate = { title: 'Upper — Chest, Back, Shoulders', slots: [lean.press, lean.pulldown, lean.shoulders, lean.lateral, lean.triceps] };
const leanLower1: DayTemplate = { title: 'Lower — Hamstrings, Quads, Calves', slots: [lean.hinge, lean.stepUp, lean.glutes, lean.calves] };
const leanUpper2: DayTemplate = { title: 'Upper — Chest, Back, Arms', slots: [lean.incline, lean.row, lean.curl, lean.rearDelt] };
const leanLower2: DayTemplate = { title: 'Lower — Quads, Hamstrings, Abs', slots: [lean.squat, lean.legCurl, lean.abs] };

// The same four days for a new lifter who isn't dieting: his machine versions
// lead again and the reps drop to 8–12. His heavy 4–6 set waits for later.
const machineFirst = (s: Slot, ids: string[], original?: string): Slot =>
  ({ ...s, preferIds: ids, original: original ?? EXERCISE_MAP.get(ids[0])!.name, dose: { ...s.dose!, repLow: 8, repHigh: 12 } });
const minimalistUpperLower: DayTemplate[] = [
  {
    ...leanUpper1,
    slots: [
      machineFirst(lean.press, ['dumbbell-bench-press', 'machine-chest-press']), machineFirst(lean.pulldown, ['lat-pull-down', 'assisted-pull-ups']),
      { ...lean.shoulders, preferIds: ['machine-shoulder-press', 'seated-db-overhead-press'], dose: { sets: 2, repLow: 8, repHigh: 12 } },
      { ...lean.lateral, preferIds: ['machine-lateral-raise', 'dumbbell-lateral-raises'] },
      { ...lean.triceps, original: 'Overhead Tricep Extension', preferIds: ['overhead-tricep-ext', 'overhead-db-tricep-ext'] },
    ],
  },
  {
    ...leanLower1,
    slots: [
      machineFirst(lean.hinge, ['dumbbell-rdl', 'kettlebell-deadlift']), lean.stepUp,
      { ...lean.glutes, preferIds: ['hip-thrust-machine', 'dumbbell-hip-thrust'] },
      { ...lean.calves, original: 'Leg Press Calf Raise', preferIds: ['leg-press-calf-raise', 'single-leg-calf-raise'] },
    ],
  },
  {
    ...leanUpper2,
    slots: [
      machineFirst(lean.incline, ['incline-machine-chest-press', 'incline-dumbbell-press'], 'Incline Smith Machine Press'),
      machineFirst(lean.row, ['chest-supported-row', 'seated-cable-row', 'chest-supported-db-row'], 'T-Bar Row'), lean.curl, lean.rearDelt,
      { ...lean.triceps, original: 'Overhead Tricep Extension', preferIds: ['overhead-tricep-ext', 'overhead-db-tricep-ext'], reuse: true },
    ],
  },
  {
    ...leanLower2,
    slots: [
      machineFirst(lean.squat, ['hack-squat', 'leg-press', 'goblet-squat']), lean.legCurl,
      { ...lean.abs, preferIds: ['cable-crunch', 'reverse-crunches'] },
      { ...lean.calves, original: 'Leg Press Calf Raise', preferIds: ['leg-press-calf-raise', 'single-leg-calf-raise'], reuse: true },
    ],
  },
];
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
      slot('Biceps', ['Curl'], ['cable-curls', 'concentration-curl'], [3, 10, 15], fromAdv),
      slot('Delts', ['Face Pull', 'Reverse Fly'], ['face-pulls', 'dumbbell-rear-delt-fly'], [3, 10, 15], { original: 'Upright Row' }),
    ],
  },
  {
    title: 'Push — Chest, Delts, Triceps',
    slots: [
      slot('Chest', ['Horizontal Press'], BENCH, [4, 5, 8], main),
      slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press'], [3, 6, 10]),
      slot('Triceps', ['Tricep Extension'], ['skull-crushers', 'dumbbell-skull-crushers'], [3, 8, 12]),
      slot('Triceps', ['Tricep Extension'], ['tricep-cable-pushdown', 'overhead-db-tricep-ext'], [3, 10, 15], fromAdv),
      slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'machine-lateral-raise'], [3, 8, 12]),
      slot('Delts', ['Lateral Raise', 'Reverse Fly'], ['cable-lateral-raises', 'machine-lateral-raise', 'db-y-raise'], [3, 10, 15], fromAdv),
    ],
  },
  {
    title: 'Legs — Quads, Hamstrings, Calves',
    slots: [
      slot('Quads', ['Squat'], SQUAT, [4, 5, 8], heavy),
      slot('Hamstrings', ['Hip Hinge'], ['romanian-deadlifts', 'dumbbell-rdl'], [3, 6, 10], heavy),
      slot('Quads', ['Leg Press', 'Squat', 'Lunge'], LEG_PRESS, [3, 8, 12], fromAdv),
      slot('Quads', ['Lunge'], ['walking-lunges', 'forward-lunges'], [3, 8, 12], fromAdv),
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
      slot('Triceps', ['Horizontal Press', 'Tricep Extension'], ['flat-barbell-bench-press', 'overhead-tricep-ext'], [3, 6, 10], { grip: 'close', reuse: true, ...fromAdv }),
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
      slot('Abs', ['Crunch'], ['captains-chair-knee-raise', 'crunches'], [3, 10, 15], { original: undefined, ...fromAdv }),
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
    slot('Abductors', ['Abduction'], ['lateral-band-walk', 'hip-abduction'], [1, 15, 30], fromMid),
    slot('Abs', ['Plank'], ['plank'], [1, 30, 60], fromAdv),
  ],
});
const curvesB = (legSets: number): DayTemplate => ({
  title: 'Full Body B — Glutes, Lats, Shoulders',
  slots: [
    slot('Glutes', ['Hip Thrust'], ['glute-bridge', 'dumbbell-hip-thrust'], [3, 10, 20], { original: 'Single-Leg Glute Bridge' }),
    slot('Lats', ['Pull Down', 'Pull Up'], ['lat-pull-down', 'assisted-pull-ups', 'negative-pull-ups', 'dumbbell-pullover', 'chest-supported-db-row'], [3, 8, 12], { ...main, reuse: true }),
    slot('Quads', ['Lunge'], ['dumbbell-step-up', 'reverse-lunges'], [legSets, 10, 20], main),
    slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'machine-shoulder-press'], [3, 8, 12], main),
    slot('Lower Back', ['Hip Hinge'], ['back-extensions'], [legSets, 10, 20]),
    slot('Abductors', ['Abduction'], ['clamshell', 'cable-hip-abduction'], [1, 15, 30], fromMid),
    slot('Obliques', ['Plank'], ['side-plank'], [1, 20, 45], fromAdv),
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
    slot('Abductors', ['Abduction'], ['hip-abduction', 'banded-hip-abduction'], [1, 15, 30], fromMid),
    slot('Abs', ['Crunch'], ['crunches'], [1, 15, 30], fromAdv),
  ],
});

// ── Plans that bring their own loading ────────────────────────────────────────
// `loading` names the rule in loading.ts that runs the lift; the sets and reps
// beside it are the dose the coach uses once that rule hands over (and all the
// time, when another lift has to fill the slot).

const run = (loading: string, extra: Partial<Slot> = {}): Partial<Slot> => ({ ...heavy, loading, reuse: true, ...extra });
const more = { reuse: true } as const;
const ODD = [1, 3, 5, 7, 9, 11];
const EVEN = [2, 4, 6, 8, 10, 12];

const OHP = ['barbell-overhead-press', 'seated-db-overhead-press', 'machine-shoulder-press'];
const DEADLIFT = ['conventional-deadlift', 'trap-bar-deadlift', 'romanian-deadlifts', 'dumbbell-rdl'];
const CURL = ['dumbbell-curl', 'ez-bar-curls'];

const squat = (dose: Range, extra: Partial<Slot>) => slot('Quads', ['Squat', 'Leg Press'], SQUAT, dose, extra);
const bench = (dose: Range, extra: Partial<Slot>) => slot('Chest', ['Horizontal Press'], BENCH, dose, extra);
const press = (dose: Range, extra: Partial<Slot>) => slot('Delts', ['Vertical Press'], OHP, dose, extra);
const deadlift = (dose: Range, extra: Partial<Slot>) => slot('Hamstrings', ['Hip Hinge'], DEADLIFT, dose, extra);
const barRow = (dose: Range, extra: Partial<Slot>) => slot('Upper Back', ['Row'], ROW, dose, extra);

// ── Barbell Basics — StrongLifts 5×5 ──────────────────────────────────────────

const basicsSquat = squat([3, 5, 8], run('fives'));
const barbellBasics: DayTemplate[] = [
  {
    title: 'Full Body A — Squat, Bench, Row',
    slots: [basicsSquat, bench([3, 5, 8], run('fives')), barRow([3, 5, 8], run('fives'))],
  },
  {
    title: 'Full Body B — Squat, Press, Deadlift',
    slots: [basicsSquat, press([3, 5, 8], run('fives')), deadlift([2, 5, 8], run('fives-deadlift'))],
  },
  {
    title: 'Full Body A or B — they take turns',
    slots: [
      basicsSquat,
      bench([3, 5, 8], run('fives', { weeks: ODD })),
      barRow([3, 5, 8], run('fives', { weeks: ODD })),
      press([3, 5, 8], run('fives', { weeks: EVEN })),
      deadlift([2, 5, 8], run('fives-deadlift', { weeks: EVEN })),
    ],
  },
];

// ── Tiered Strength — GZCLP ───────────────────────────────────────────────────

const T1: Range = [5, 3, 5];
const T2: Range = [3, 6, 10];
const tierPulldown = (extra: Partial<Slot> = {}) =>
  slot('Lats', ['Pull Down', 'Pull Up'], PULLDOWN, [3, 12, 15], { ...more, loading: 'tier3', ...extra });
const tierRow = (extra: Partial<Slot> = {}) =>
  slot('Upper Back', ['Row'], ['bent-over-db-row', 'seated-cable-row', 'chest-supported-row'], [3, 12, 15], { ...more, loading: 'tier3', ...extra });
const tierC = (weeks?: number[]) => [
  bench(T1, run('tier1-upper', { ...(weeks ? { weeks } : {}) })),
  squat(T2, run('tier2-lower', { ...(weeks ? { weeks } : {}) })),
  tierPulldown(weeks ? { weeks } : {}),
];
const tierD = (weeks?: number[]) => [
  deadlift(T1, run('tier1-lower', { ...(weeks ? { weeks } : {}) })),
  press(T2, run('tier2-upper', { ...(weeks ? { weeks } : {}) })),
  tierRow(weeks ? { weeks } : {}),
];
const tierDays: DayTemplate[] = [
  { title: 'Heavy Squat — with Bench, Lats', slots: [squat(T1, run('tier1-lower')), bench(T2, run('tier2-upper')), tierPulldown()] },
  { title: 'Heavy Press — with Deadlift, Back', slots: [press(T1, run('tier1-upper')), deadlift(T2, run('tier2-lower')), tierRow()] },
];

// ── Two-Day Strength — Tactical Barbell Fighter ───────────────────────────────

const pullUp = slot('Lats', ['Pull Up', 'Pull Down'], ['weighted-pull-ups', 'chin-ups', 'lat-pull-down'], [3, 3, 5], { ...heavy, reuse: true });
const fighterDays: DayTemplate[] = [
  { title: 'Strength A — Squat, Bench, Pull', slots: [squat([3, 3, 5], run('fighter-lower')), bench([3, 3, 5], run('fighter-upper')), pullUp] },
  { title: 'Strength B — Squat, Bench, Pull, Deadlift', slots: [
    squat([3, 3, 5], run('fighter-lower')), bench([3, 3, 5], run('fighter-upper')), pullUp, deadlift([3, 3, 5], run('fighter-lower')),
  ] },
];

// ── Heavy + Volume — 5/3/1 Boring But Big ─────────────────────────────────────

const BIG_DOSE: Range = [5, 5, 8];
const TENS: Range = [5, 8, 10];
const bigDays: DayTemplate[] = [
  { title: 'Press — Shoulders, Lats', slots: [press(BIG_DOSE, run('531-upper')), slot('Lats', ['Pull Up', 'Pull Down'], ['chin-ups', 'lat-pull-down', 'dumbbell-pullover'], TENS)] },
  { title: 'Deadlift — Glutes, Hamstrings, Abs', slots: [deadlift(BIG_DOSE, run('531-lower')), slot('Abs', ['Crunch'], ['hanging-leg-raise', 'cable-crunch', 'hanging-knee-raise'], TENS)] },
  { title: 'Bench — Chest, Back', slots: [bench(BIG_DOSE, run('531-upper')), slot('Upper Back', ['Row'], ['bent-over-db-row', 'chest-supported-db-row'], TENS)] },
  { title: 'Squat — Quads, Hamstrings', slots: [squat(BIG_DOSE, run('531-lower')), slot('Hamstrings', ['Leg Curl'], LYING_CURL, TENS)] },
];

// ── Advanced Power + Size — PHAT ──────────────────────────────────────────────

const POWER: Range = [3, 3, 5];
const speed = { loading: 'speed', reuse: true } as const;
const SPEED_DOSE: Range = [6, 3, 5];
const DB_BENCH = ['dumbbell-bench-press', 'flat-barbell-bench-press'];
const phat: DayTemplate[] = [
  {
    title: 'Upper Power — Back, Chest, Shoulders, Arms',
    slots: [
      barRow(POWER, { main: true, reuse: true }),
      slot('Lats', ['Pull Up', 'Pull Down'], ['weighted-pull-ups', 'lat-pull-down'], [2, 6, 10]),
      slot('Lats', ['Pull Up', 'Pull Down'], ['chin-ups', 'lat-pull-down'], [2, 6, 10], { original: 'Rack Chins' }),
      slot('Chest', ['Horizontal Press'], DB_BENCH, POWER, { main: true, reuse: true }),
      slot('Chest', ['Dip', 'Horizontal Press'], ['weighted-dips', 'machine-chest-press'], [2, 6, 10]),
      slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'machine-shoulder-press'], [3, 6, 10], more),
      slot('Biceps', ['Curl'], ['ez-bar-curls', 'barbell-curl'], [3, 6, 10]),
      slot('Triceps', ['Tricep Extension'], ['skull-crushers', 'dumbbell-skull-crushers'], [3, 6, 10]),
    ],
  },
  {
    title: 'Lower Power — Quads, Hamstrings, Calves',
    slots: [
      squat(POWER, { ...heavy, reuse: true }),
      slot('Quads', ['Squat', 'Leg Press'], ['hack-squat', 'leg-press'], [2, 6, 10], more),
      slot('Quads', ['Leg Extension'], ['leg-extension'], [2, 6, 10], more),
      slot('Hamstrings', ['Hip Hinge'], ['stiff-leg-deadlift', 'romanian-deadlifts'], [3, 5, 8], heavy),
      slot('Hamstrings', ['Leg Curl'], LYING_CURL, [2, 6, 10], more),
      slot('Calves', ['Calf Raise'], STANDING_CALF, [3, 6, 10], more),
      slot('Calves', ['Calf Raise'], SEATED_CALF, [2, 6, 10], more),
    ],
  },
  {
    title: 'Back & Shoulders — Size',
    slots: [
      barRow(SPEED_DOSE, speed),
      slot('Lats', ['Pull Up', 'Pull Down'], ['chin-ups', 'dumbbell-pullover'], [3, 8, 12], { ...more, original: 'Rack Chins' }),
      slot('Upper Back', ['Row'], ['seated-cable-row', 'chest-supported-row'], [3, 8, 12]),
      slot('Upper Back', ['Row'], ['bent-over-db-row', 'chest-supported-db-row'], [2, 12, 15]),
      slot('Lats', ['Pull Down'], ['lat-pull-down', 'straight-arm-pulldowns'], [2, 15, 20], { ...more, grip: 'close' }),
      slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'machine-shoulder-press'], [3, 8, 12], more),
      slot('Delts', ['Lateral Raise'], ['cable-lateral-raises', 'machine-lateral-raise'], [2, 12, 15], { original: 'Upright Row' }),
      slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'machine-lateral-raise'], [3, 12, 20]),
    ],
  },
  {
    title: 'Legs — Size',
    slots: [
      squat(SPEED_DOSE, { ...speed, heavy: true }),
      slot('Quads', ['Squat', 'Leg Press'], ['hack-squat', 'leg-press'], [3, 8, 12], more),
      slot('Quads', ['Leg Press', 'Squat'], ['leg-press', 'smith-machine-squat'], [2, 12, 15], more),
      slot('Quads', ['Leg Extension'], ['leg-extension'], [3, 15, 20], more),
      slot('Hamstrings', ['Hip Hinge'], ['romanian-deadlifts', 'dumbbell-rdl'], [3, 8, 12], heavy),
      slot('Hamstrings', ['Leg Curl'], LYING_CURL, [2, 12, 15], more),
      slot('Hamstrings', ['Leg Curl'], ['seated-leg-curl', 'standing-leg-curl'], [2, 15, 20]),
      slot('Calves', ['Calf Raise'], ['leg-press-calf-raise', 'donkey-calf-raise', 'standing-calf-raises'], [4, 10, 15], { original: 'Donkey Calf Raise' }),
      slot('Calves', ['Calf Raise'], SEATED_CALF, [3, 15, 20], more),
    ],
  },
  {
    title: 'Chest & Arms — Size',
    slots: [
      slot('Chest', ['Horizontal Press'], DB_BENCH, SPEED_DOSE, speed),
      slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press'], [3, 8, 12]),
      slot('Chest', ['Horizontal Press'], ['machine-chest-press', 'incline-machine-chest-press'], [3, 12, 15], more),
      slot('Chest', ['Fly'], ['low-to-high-cable-fly', 'incline-dumbbell-fly', 'cable-fly'], [2, 15, 20], { original: 'Incline Cable Fly' }),
      slot('Biceps', ['Curl'], ['preacher-curls', 'machine-preacher-curl'], [3, 8, 12]),
      slot('Biceps', ['Curl'], ['concentration-curl', 'dumbbell-curl'], [2, 12, 15]),
      slot('Biceps', ['Curl'], ['incline-db-curls', 'cable-curls'], [2, 15, 20], { original: 'Spider Curl' }),
      slot('Triceps', ['Tricep Extension'], ['seated-ez-bar-overhead-ext', 'overhead-tricep-ext'], [3, 8, 12], { original: 'Seated Tricep Extension' }),
      slot('Triceps', ['Tricep Extension'], ['cable-pushdown', 'tricep-cable-pushdown'], [2, 12, 15]),
      slot('Triceps', ['Tricep Extension'], ['cable-kick-backs', 'dumbbell-kickbacks'], [2, 15, 20]),
    ],
  },
];

// ── Push / Pull / Legs — Reddit PPL ───────────────────────────────────────────

const pplPull = (lead: Slot): DayTemplate => ({
  title: 'Pull — Back, Rear Delts, Biceps',
  slots: [
    lead,
    slot('Lats', ['Pull Down', 'Pull Up'], PULLDOWN, [3, 8, 12], more),
    slot('Upper Back', ['Row'], ['seated-cable-row', 'chest-supported-row'], [3, 8, 12], more),
    slot('Delts', ['Face Pull', 'Reverse Fly'], ['face-pulls', 'reverse-pec-deck'], [5, 15, 20], more),
    slot('Biceps', ['Curl'], ['hammer-curls'], [4, 8, 12], more),
    slot('Biceps', ['Curl'], CURL, [4, 8, 12], { ...more, ...fromAdv }),
  ],
});
const pplPush = (lead: Slot, second: Slot): DayTemplate => ({
  title: 'Push — Chest, Shoulders, Triceps',
  slots: [
    lead, second,
    slot('Chest', ['Horizontal Press'], ['incline-dumbbell-press', 'incline-machine-chest-press'], [3, 8, 12], more),
    slot('Triceps', ['Tricep Extension'], ['cable-pushdown', 'tricep-cable-pushdown'], [3, 8, 12], more),
    slot('Triceps', ['Tricep Extension'], ['overhead-tricep-ext', 'overhead-db-tricep-ext'], [3, 8, 12], { ...more, ...fromAdv }),
    slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'cable-lateral-raises'], [6, 15, 20], more),
  ],
});
const pplLegs: DayTemplate = {
  title: 'Legs — Quads, Hamstrings, Calves',
  slots: [
    squat([3, 5, 8], run('ppl-squat')),
    slot('Hamstrings', ['Hip Hinge'], ['romanian-deadlifts', 'dumbbell-rdl'], [3, 8, 12], { ...heavy, reuse: true }),
    slot('Quads', ['Leg Press', 'Squat'], LEG_PRESS, [3, 8, 12], more),
    slot('Hamstrings', ['Leg Curl'], LEG_CURL, [3, 8, 12], more),
    slot('Calves', ['Calf Raise'], STANDING_CALF, [5, 8, 12], more),
  ],
};
const TOP_SETS: Range = [4, 5, 8];
const pplDays: DayTemplate[] = [
  pplPull(deadlift([3, 5, 8], run('ppl-deadlift'))),
  pplPush(bench(TOP_SETS, run('ppl-upper')), press([3, 8, 12], more)),
  pplLegs,
  pplPull(barRow(TOP_SETS, run('ppl-upper'))),
  pplPush(press(TOP_SETS, run('ppl-upper')), bench([3, 8, 12], more)),
  pplLegs,
];

// ── Powerlifting Base — nSuns 5/3/1 LP ────────────────────────────────────────

const LEAD: Range = [5, 3, 5];
const SECOND: Range = [4, 5, 8];
const ASSIST: Range = [3, 8, 12];
const nsunsBenchVolume: DayTemplate = {
  title: 'Bench Volume — with Press, Lats, Biceps',
  slots: [
    bench([5, 4, 6], run('nsuns-volume')), press(SECOND, run('nsuns-second-upper')),
    slot('Lats', ['Pull Down', 'Pull Up'], PULLDOWN, ASSIST),
    slot('Biceps', ['Curl'], CURL, ASSIST),
  ],
};
const nsunsSquat: DayTemplate = {
  title: 'Squat — with Sumo Deadlift, Abs',
  slots: [
    squat(LEAD, run('nsuns-main')),
    slot('Glutes', ['Hip Hinge', 'Hip Thrust'], ['sumo-deadlift', 'hip-thrusts'], SECOND, run('nsuns-second-lower')),
    slot('Abs', ['Crunch'], ['hanging-leg-raise', 'cable-crunch'], ASSIST),
    slot('Quads', ['Leg Extension'], ['leg-extension', 'bulgarian-split-squat'], ASSIST),
  ],
};
const nsunsPress: DayTemplate = {
  title: 'Overhead Press — with Incline, Delts',
  slots: [
    press(LEAD, run('nsuns-main')),
    slot('Chest', ['Horizontal Press'], ['incline-barbell-press', 'incline-dumbbell-press'], SECOND, run('nsuns-second-upper')),
    slot('Delts', ['Lateral Raise'], ['dumbbell-lateral-raises', 'cable-lateral-raises'], [3, 12, 15]),
    slot('Delts', ['Face Pull', 'Reverse Fly'], ['face-pulls', 'dumbbell-rear-delt-fly'], [3, 12, 15]),
  ],
};
const nsunsDeadlift: DayTemplate = {
  title: 'Deadlift — with Front Squat, Lats, Abs',
  slots: [
    deadlift(LEAD, run('nsuns-deadlift')),
    slot('Quads', ['Squat', 'Leg Press'], ['front-squat', 'hack-squat', 'leg-press'], SECOND, run('nsuns-second-lower')),
    slot('Lats', ['Pull Up', 'Pull Down'], ['chin-ups', 'lat-pull-down', 'dumbbell-pullover'], ASSIST),
    slot('Abs', ['Plank', 'Crunch'], ['ab-wheel-rollout', 'cable-crunch', 'machine-crunch'], ASSIST),
  ],
};
const nsunsBench: DayTemplate = {
  title: 'Heavy Bench — with Close Grip, Arms',
  slots: [
    bench(LEAD, run('nsuns-bench')),
    // The same lift can't be in one workout twice, so the close-grip bench
    // that follows the heavy one moves to the Smith machine.
    slot('Triceps', ['Horizontal Press', 'Tricep Extension'], ['smith-machine-bench-press', 'skull-crushers'], SECOND, run('nsuns-second-upper', {
      grip: 'close', why: 'nSuns follows the heavy bench with a close-grip bench. A workout can only hold the bench press once, so this takes its place.',
    })),
    slot('Upper Back', ['Row'], ['bent-over-db-row', 'seated-cable-row'], ASSIST),
    slot('Biceps', ['Curl'], ['hammer-curls', 'cable-curls'], ASSIST),
  ],
};

// ── Powerlifting Peak — Candito 6 Week Strength ───────────────────────────────

const PEAK_DOSE: Range = [4, 3, 6];
const stiffLeg = (sets: number, weeks: number[]) =>
  slot('Hamstrings', ['Hip Hinge'], ['stiff-leg-deadlift', 'romanian-deadlifts'], [sets, 6, 8], { ...heavy, reuse: true, weeks });
const canditoUpper = (title: string, loading: string, phases?: DayTemplate['phases']): DayTemplate => ({
  title,
  slots: [
    bench(PEAK_DOSE, run(loading)),
    slot('Upper Back', ['Row'], ['bent-over-db-row', 'chest-supported-row'], [4, 8, 12], more),
    slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'machine-shoulder-press'], [4, 8, 12], more),
    slot('Lats', ['Pull Up', 'Pull Down'], ['weighted-pull-ups', 'lat-pull-down', 'chin-ups'], [4, 6, 10], more),
  ],
  ...(phases ? { phases } : {}),
});
const canditoDays: DayTemplate[] = [
  { title: 'Lower A — Squat, Deadlift', slots: [squat(PEAK_DOSE, run('candito-squat-a')), deadlift([2, 3, 6], run('candito-deadlift-a')), stiffLeg(3, [2, 4])] },
  canditoUpper('Upper A — Bench, Back, Shoulders', 'candito-bench-a'),
  { title: 'Lower B — Squat, Deadlift', slots: [squat(PEAK_DOSE, run('candito-squat-b')), deadlift([2, 3, 6], run('candito-deadlift-b')), stiffLeg(2, [2, 3])] },
  canditoUpper('Upper B — Bench, Back, Shoulders', 'candito-bench-b', ['accumulation', 'intensification', 'deload']),
];

// ── Functional strength — designed here ───────────────────────────────────────
// Two plans for the 'athletic' goal, one around a landmine, a barbell and cables,
// one around kettlebells. Neither copies a published program. The order of a
// workout is the one coaches in this field share: something explosive while fresh,
// then the big movements, then turning, and a loaded carry to finish. Most of the
// work is one side at a time, with one two-leg squat and one two-leg hinge kept
// in the week, because strength on two legs is best trained on two legs.
//
// Each list runs from the hardest version to the easiest, so the level gate picks
// the version. The explosive opener waits for the intermediate level. Reps are for
// each side on anything done one side at a time.

// Each line has to be true of every exercise on the lists that use it.
const WHY = {
  power: 'Something explosive, first, while you are fresh. Stop a set when the reps slow down.',
  sideways: 'Sideways strength. Squats and lunges only train you forward and back.',
  turn: 'Trains your trunk to turn with control, or to hold still against a turn. Straight-line lifting leaves both out.',
  still: 'Trains your trunk to stay still when something is trying to move it.',
  carry: 'Walking with a load ties the whole workout together: grip, trunk and posture at once.',
  march: 'One foot at a time with a load to hold: your trunk keeps you upright.',
  oneSide: 'One side at a time, so your trunk works too and a weaker side can’t hide.',
  oneLeg: 'One leg does most of the work, which trains balance and evens out your two sides.',
  steady: 'One leg holds you steady while the rest of you moves.',
  control: 'Light and slow. Control matters more than weight here.',
};
/** One arm at a time, whichever exercise on the list the athlete gets. */
const oneArm = { limb: 'single-arm', why: WHY.oneSide } as const;

const fn = {
  snatch: slot('Glutes', ['Olympic Lift', 'Jump'], ['kettlebell-snatch', 'dumbbell-snatch', 'broad-jump'], [3, 3, 6], { ...fromMid, why: WHY.power }),
  bound: slot('Glutes', ['Jump'], ['lateral-bound', 'broad-jump'], [3, 4, 6], { ...fromMid, why: WHY.power }),
  suitcase: slot('Obliques', ['Carry'], ['kettlebell-suitcase-carry', 'farmer-carry'], [2, 30, 45], { reuse: true, why: WHY.carry }),
  march: slot('Obliques', ['Carry'], ['kettlebell-overhead-march', 'farmer-carry'], [2, 10, 16], { reuse: true, why: WHY.march }),
  cossack: slot('Adductors', ['Lunge'], ['cossack-squat', 'lateral-lunges', 'lateral-step-up'], [3, 6, 10], { reuse: true, why: WHY.sideways }),
};

// With a barbell and a landmine; cables where there are some
const dir = {
  squat: slot('Quads', ['Squat'], ['zercher-squat', 'landmine-squat', 'kettlebell-goblet-squat', 'goblet-squat'], [3, 6, 10], main),
  press: slot('Delts', ['Vertical Press'], ['landmine-press', 'kettlebell-single-arm-press', 'seated-db-overhead-press'], [3, 8, 12], { ...main, ...oneArm }),
  row: slot('Upper Back', ['Row'], ['single-arm-landmine-row', 'bent-over-db-row', 'chest-supported-db-row'], [3, 8, 12], { ...main, ...oneArm }),
  turn: slot('Obliques', ['Rotation', 'Anti-Rotation'], ['landmine-rotation', 'half-kneeling-cable-chop', 'kettlebell-around-the-world'], [3, 8, 12], { why: WHY.turn }),
  hinge: slot('Glutes', ['Hip Hinge'], ['trap-bar-deadlift', 'romanian-deadlifts', 'dumbbell-rdl'], [3, 5, 8], main),
  pull: slot('Lats', ['Pull Up', 'Pull Down'], ['weighted-pull-ups', 'chin-ups', 'assisted-pull-ups', 'negative-pull-ups'], [3, 5, 8], main),
  still: slot('Obliques', ['Anti-Rotation'], ['plank-pull-through', 'pallof-press', 'dead-bug'], [3, 8, 12], { why: WHY.still }),
  drive: slot('Quads', ['Olympic Lift', 'Jump'], ['landmine-squat-to-press', 'jump-squat'], [3, 3, 6], { ...fromMid, why: WHY.power }),
  lunge: slot('Quads', ['Lunge'], ['zercher-lunge', 'landmine-reverse-lunge', 'reverse-lunges'], [3, 6, 10], { ...main, why: WHY.oneLeg }),
  chest: slot('Chest', ['Horizontal Press'], ['standing-cable-chest-press', 'dumbbell-bench-press'], [3, 8, 12], { ...main, ...oneArm }),
  oneLegHinge: slot('Hamstrings', ['Hip Hinge'], ['landmine-single-leg-rdl', 'single-leg-rdl', 'split-stance-rdl'], [3, 6, 10], { why: WHY.oneLeg }),
  renegade: slot('Upper Back', ['Row'], ['renegade-row', 'split-stance-cable-row', 'chest-supported-db-row'], [3, 6, 10], { reuse: true, ...oneArm }),
  frontCarry: slot('Abs', ['Carry'], ['zercher-carry', 'kettlebell-front-rack-carry', 'farmer-carry'], [2, 30, 45], { reuse: true, why: WHY.carry }),
  whip: slot('Delts', ['Olympic Lift'], ['landmine-rotational-press', 'landmine-squat-to-press'], [3, 3, 6], { ...fromAdv, why: WHY.power }),
  turnLunge: slot('Quads', ['Lunge'], ['zercher-rotational-lunge', 'rotational-lunge', 'dumbbell-step-up'], [3, 6, 10], { ...main, why: WHY.steady }),
  bellPress: slot('Delts', ['Vertical Press'], ['kettlebell-single-arm-press', 'standing-db-shoulder-press', 'seated-db-overhead-press'], [3, 6, 10], { ...main, reuse: true, ...oneArm }),
  splitRow: slot('Upper Back', ['Row'], ['split-stance-cable-row', 'kettlebell-single-arm-row', 'bent-over-db-row', 'chest-supported-db-row'], [3, 8, 12], { ...main, reuse: true, ...oneArm }),
  chop: slot('Obliques', ['Rotation', 'Anti-Rotation'], ['kettlebell-wood-chop', 'half-kneeling-cable-lift', 'kettlebell-around-the-world'], [3, 8, 12], { reuse: true, why: WHY.turn }),
  farmer: slot('Traps', ['Carry'], ['farmer-carry'], [2, 30, 45], { reuse: true, why: WHY.carry }),
};
const dirA: DayTemplate = { title: 'Squat, Press, Turn', slots: [fn.snatch, dir.squat, dir.press, dir.row, dir.turn, fn.suitcase] };
const dirB: DayTemplate = { title: 'Hinge, Pull, Sideways', slots: [fn.bound, dir.hinge, dir.pull, fn.cossack, dir.still, fn.march] };
const dirC: DayTemplate = { title: 'Lunge, Push, Carry', slots: [dir.drive, dir.lunge, dir.chest, dir.oneLegHinge, dir.renegade, dir.frontCarry] };
const dirD: DayTemplate = { title: 'Lunge and Turn, Press, Row', slots: [dir.whip, dir.turnLunge, dir.bellPress, dir.splitRow, dir.chop, dir.farmer] };
/** Two days a week: the second one needs a push as well as a pull. */
const dirB2: DayTemplate = { title: 'Hinge, Push, Pull, Sideways', slots: [fn.bound, dir.hinge, dir.chest, dir.pull, fn.cossack, dir.still] };

// With a kettlebell or two. Every list ends on a dumbbell or bodyweight version.
const bell = {
  squat: slot('Quads', ['Squat'], ['kettlebell-goblet-squat', 'goblet-squat'], [3, 8, 12], main),
  press: slot('Delts', ['Vertical Press'], ['kettlebell-single-arm-press', 'standing-db-shoulder-press', 'seated-db-overhead-press'], [3, 6, 10], { ...main, ...oneArm }),
  row: slot('Upper Back', ['Row'], ['kettlebell-single-arm-row', 'bent-over-db-row', 'chest-supported-db-row'], [3, 8, 12], { ...more, ...oneArm }),
  chop: slot('Obliques', ['Rotation', 'Anti-Rotation'], ['kettlebell-wood-chop', 'russian-twist', 'kettlebell-around-the-world', 'dead-bug'], [3, 8, 12], { why: WHY.turn }),
  hinge: slot('Glutes', ['Hip Hinge'], ['kettlebell-swing', 'kettlebell-deadlift', 'dumbbell-rdl'], [3, 10, 15], { ...main, reuse: true, later: { limb: 'single-arm' } }),
  renegade: slot('Upper Back', ['Row'], ['renegade-row', 'chest-supported-db-row'], [3, 6, 10], { reuse: true, ...oneArm }),
  pushUp: slot('Chest', ['Horizontal Press'], ['push-ups', 'dumbbell-floor-press'], [3, 8, 15], main),
  still: slot('Obliques', ['Anti-Rotation'], ['plank-pull-through', 'dead-bug'], [3, 8, 12], { reuse: true, why: WHY.still }),
  clean: slot('Glutes', ['Olympic Lift', 'Jump'], ['kettlebell-swing-squat-clean', 'dumbbell-thruster', 'jump-squat'], [3, 3, 6], { ...fromMid, why: WHY.power }),
  lunge: slot('Quads', ['Lunge'], ['kettlebell-front-rack-lunge', 'reverse-lunges'], [3, 8, 12], { ...main, why: WHY.oneLeg }),
  floorPress: slot('Chest', ['Horizontal Press'], ['dumbbell-floor-press', 'push-ups'], [3, 8, 12], { ...main, reuse: true, ...oneArm }),
  oneLegHinge: slot('Hamstrings', ['Hip Hinge'], ['single-leg-rdl', 'split-stance-rdl'], [3, 8, 12], { why: WHY.oneLeg }),
  halo: slot('Obliques', ['Rotation'], ['kettlebell-halo', 'russian-twist', 'side-plank'], [2, 6, 10], { reuse: true, why: WHY.control }),
  turnLunge: slot('Quads', ['Lunge'], ['rotational-lunge', 'dumbbell-step-up'], [3, 8, 12], { ...main, why: WHY.steady }),
  bottomsUp: slot('Delts', ['Vertical Press'], ['kettlebell-bottoms-up-press', 'standing-db-shoulder-press', 'seated-db-overhead-press'], [2, 6, 10], { reuse: true, ...oneArm }),
  around: slot('Obliques', ['Anti-Rotation', 'Plank'], ['single-leg-kettlebell-around-the-world', 'kettlebell-around-the-world', 'side-plank'], [3, 8, 12], { reuse: true, why: WHY.still }),
  getUp: slot('Obliques', ['Anti-Rotation', 'Plank'], ['kettlebell-turkish-get-up', 'side-plank'], [3, 2, 3], { ...fromAdv, why: WHY.control }),
  farmer: slot('Traps', ['Carry'], ['farmer-carry'], [2, 30, 45], { reuse: true, why: WHY.carry }),
};
const bellA: DayTemplate = { title: 'Squat, Press, Turn', slots: [fn.snatch, bell.squat, bell.press, bell.row, bell.chop, fn.suitcase] };
const bellB: DayTemplate = { title: 'Hinge, Pull, Sideways', slots: [fn.bound, bell.hinge, bell.pushUp, bell.renegade, fn.cossack, bell.still] };
const bellC: DayTemplate = { title: 'Lunge, Push, March', slots: [bell.clean, bell.lunge, bell.floorPress, bell.oneLegHinge, fn.march, bell.halo] };
const bellD: DayTemplate = { title: 'Lunge and Turn, Press, Row', slots: [bell.turnLunge, bell.bottomsUp, { ...bell.row, dose: { sets: 2, repLow: 8, repHigh: 12 } }, bell.getUp, bell.around, bell.farmer] };

// Five and six days are three full workouts with short ones in between: practice
// at a couple of sets each, not two or three more hard workouts.
const short = {
  swing: slot('Glutes', ['Hip Hinge'], ['kettlebell-swing', 'kettlebell-deadlift', 'dumbbell-rdl'], [2, 10, 15], { reuse: true, later: { limb: 'single-arm' } }),
  halo: slot('Obliques', ['Rotation'], ['kettlebell-halo', 'russian-twist'], [2, 6, 10], { reuse: true, why: WHY.control }),
  pullover: slot('Lats', ['Pull Over', 'Row'], ['dumbbell-pullover'], [2, 10, 15], { reuse: true }),
  farmer: slot('Traps', ['Carry'], ['farmer-carry'], [2, 30, 45], { reuse: true, why: WHY.carry }),
  turnLunge: slot('Quads', ['Lunge'], ['rotational-lunge', 'dumbbell-step-up'], [2, 6, 10], { reuse: true, why: WHY.steady }),
  bottomsUp: slot('Delts', ['Vertical Press'], ['kettlebell-bottoms-up-press', 'standing-db-shoulder-press', 'seated-db-overhead-press'], [2, 6, 10], { reuse: true, ...oneArm }),
  around: slot('Obliques', ['Anti-Rotation', 'Plank'], ['single-leg-kettlebell-around-the-world', 'kettlebell-around-the-world', 'side-plank'], [2, 8, 12], { reuse: true, why: WHY.still }),
  row: slot('Upper Back', ['Row'], ['chest-supported-db-row', 'bent-over-db-row'], [2, 8, 12], { reuse: true }),
};
const shortA: DayTemplate = { title: 'Short — Swing, Shoulders, Carry', slots: [short.swing, short.halo, short.farmer] };
/** The kettlebell plan already has halos, and no pull-ups. */
const shortBellA: DayTemplate = { title: 'Short — Swing, Pullover, Carry', slots: [short.swing, short.pullover, short.farmer] };
const shortB: DayTemplate = { title: 'Short — Lunge and Turn, Press, Balance', slots: [short.turnLunge, short.bottomsUp, short.around] };
const shortC: DayTemplate = { title: 'Short — Row, Pullover, Carry', slots: [short.row, short.pullover, short.farmer] };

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
      // A fourth session spreads the squat and hinge sets out instead of adding
      // to them, and four openers are plenty of glute work without the band finisher
      4: [curvesA(2), curvesB(2), again(curvesA(2)), curvesC(2)].map(d =>
        ({ ...d, slots: d.slots.map(s => (s.muscle === 'Abductors' ? { ...s, ...fromAdv } : s)) })),
    },
    beginnerLayouts: { 3: [curvesA(2), curvesB(2), curvesC(2)] },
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
      2: [leanFull1, { title: 'Full Body B', slots: [lean.squat, lean.incline, lean.row, lean.legCurl, lean.curl, { ...lean.abs, ...fromMid }] }],
      3: [leanFull1, leanUpper2, leanLower2].map((d, i) =>
        i === 1 ? { ...d, slots: [...d.slots.map(s => (s === lean.rearDelt ? { ...s, ...fromMid } : s)), re(lean.lateral), re(lean.triceps)] }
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
    id: 'starter-push-pull-legs',
    name: 'Starter Push / Pull / Legs',
    blurb: 'One pushing day, one pulling day and one leg day, on machines and dumbbells. Each session stays on one area, so it is easy to follow and there is little to set up. Every muscle gets one full day and most of a week to recover.',
    goals: { hypertrophy: 3, general: 3 },
    levels: { beginner: 1 },
    equipment: ['full-gym'],
    sessionMinutes: 60,
    layouts: { 3: starterPpl },
  },
  {
    id: 'starter-upper-lower',
    name: 'Upper / Lower A/B',
    blurb: 'Two workouts that take turns: A is upper body, B is lower body, and each comes round twice a week. Repeating the same machine and dumbbell lifts is the quickest way to get good at them; only the arm exercise that closes the upper day changes.',
    goals: { hypertrophy: 3, general: 3 },
    levels: { beginner: 1 },
    equipment: ['full-gym'],
    sessionMinutes: 60,
    layouts: {
      4: [starterUpper(starter.triceps), starterLower, again(starterUpper(starter.curl)), again(starterLower)],
    },
  },
  {
    id: 'minimalist-upper-lower',
    name: 'Minimalist Upper / Lower',
    source: 'Jeff Nippard\'s minimalist workout plan',
    sourceShort: 'Jeff Nippard\'s minimalist plan',
    blurb: 'Two upper and two lower days with only a handful of lifts in each, mostly on machines. No two days are the same, so you learn more exercises, and the sessions are the shortest of the four-day plans.',
    goals: { hypertrophy: 3, general: 3 },
    levels: { beginner: 1 },
    equipment: ['full-gym'],
    sessionMinutes: 50,
    layouts: { 4: minimalistUpperLower },
  },
  {
    id: 'bodyweight-full-body',
    name: 'Bodyweight Full Body',
    source: 'the r/bodyweightfitness Recommended Routine',
    sourceShort: 'the Recommended Routine',
    blurb: 'Pull-ups, squats, rows, push-ups and a leg curl or bridge, three times a week, with nothing but your own bodyweight. When you reach the top of the reps on something, swap it for the next harder version.',
    goals: { hypertrophy: 4, strength: 4, general: 4 },
    levels: { beginner: 1, intermediate: 1, advanced: 1 },
    equipment: ['minimal'],
    only: 'bodyweight',
    sessionMinutes: 90,
    layouts: { 3: [recommendedRoutine, again(recommendedRoutine), again(recommendedRoutine)] },
  },
  {
    id: 'dumbbell-full-body',
    name: 'Dumbbell Full Body',
    source: 'the Dumbbell Stopgap from the r/Fitness wiki',
    sourceShort: 'the Dumbbell Stopgap',
    blurb: 'Four movements a session with nothing but dumbbells: a lunge, a press, a row or hinge, and a plank. Hit three sets of ten and take the next pair up.',
    goals: { hypertrophy: 4, strength: 4, general: 4 },
    levels: { beginner: 1, intermediate: 1 },
    equipment: ['dumbbells-only'],
    only: 'dumbbells',
    sessionMinutes: 55,
    layouts: { 3: stopgap },
  },
  {
    id: 'first-steps',
    name: 'First Steps',
    blurb: 'Two full-body workouts of five exercises each, on machines and dumbbells. Every big muscle is trained in both, which is enough to grow on when you are new, and the coach adds more once it can see you recovering.',
    goals: { hypertrophy: 3, strength: 3, general: 3 },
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
        gbrLower('squat'),
        gbrUpper(slot('Delts', ['Vertical Press'], ['seated-db-overhead-press', 'machine-shoulder-press'], [3, 10, 12])),
        again(gbrLower('hinge')),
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
    goals: { hypertrophy: 4, strength: 4 },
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
  {
    id: 'barbell-basics',
    name: 'Barbell Basics',
    source: 'StrongLifts 5×5 by Mehdi',
    sourceShort: 'StrongLifts 5×5',
    blurb: 'Five barbell lifts, three full-body days, five sets of five. You start light and add 5 lbs every session, which is the fastest way to get strong while everything is still new.',
    goals: { strength: 5, general: 4 },
    levels: { beginner: 1 },
    equipment: ['full-gym', 'home-rack'],
    barbell: true,
    asWritten: true,
    lightStart: true,
    progression: 'For the first four weeks, every session you finish adds 5 lbs to the lift (10 on the deadlift). The deadlift is one hard set of five, because the squats already train the same muscles three times a week.',
    sessionMinutes: 55,
    layouts: { 3: barbellBasics },
  },
  {
    id: 'tiered-strength',
    name: 'Tiered Strength',
    source: 'GZCLP by Cody Lefever',
    sourceShort: 'GZCLP',
    blurb: 'Each day has one lift heavy, one at medium weight and one light for high reps. Weight goes up every session, and when you miss, the sets get shorter so the weight can stay.',
    goals: { strength: 5 },
    levels: { beginner: 1, intermediate: 1 },
    equipment: ['full-gym', 'home-rack'],
    barbell: true,
    asWritten: true,
    lightStart: true,
    progression: 'For the first four weeks, every session you finish adds 5 lbs to an upper-body lift and 10 to a lower-body one. Miss reps on the heavy lift and 5 sets of 3 becomes 6 of 2, then 10 of 1, at the same weight. The light lift goes up once its last set reaches 25 reps.',
    sessionMinutes: 45,
    layouts: {
      3: [...tierDays, { title: 'Heavy Bench or Heavy Deadlift — they take turns', slots: [...tierC(ODD), ...tierD(EVEN)] }],
      4: [
        ...tierDays,
        { title: 'Heavy Bench — with Squat, Lats', slots: tierC() },
        { title: 'Heavy Deadlift — with Press, Back', slots: tierD() },
      ],
    },
  },
  {
    id: 'two-day-strength',
    name: 'Two-Day Strength',
    source: 'the Fighter plan in Tactical Barbell by K. Black',
    sourceShort: 'Tactical Barbell Fighter',
    blurb: 'Two short, heavy days for people with other things going on. A few hard sets on the lifts that matter, well short of failure, with a weekly wave that takes the weight up as the reps come down.',
    goals: { strength: 5, general: 3 },
    levels: { intermediate: 2, advanced: 1 },
    equipment: ['full-gym', 'home-rack'],
    asWritten: true,
    phases: ['accumulation', 'accumulation', 'intensification', 'accumulation', 'accumulation', 'intensification'],
    progression: 'The weights follow a three-week wave you run twice: sets of 5 at 75%, then 80%, then sets of 3 at 90% of your training max, which is 90% of your one-rep max. Get the reps every week and the training max goes up 5 lbs for the bench and 10 for the squat and deadlift in the next block. The coach runs the pull-ups.',
    sessionMinutes: 50,
    layouts: { 2: fighterDays },
  },
  {
    id: 'heavy-volume',
    name: 'Heavy + Volume',
    source: '5/3/1 Boring But Big by Jim Wendler',
    sourceShort: '5/3/1 Boring But Big',
    blurb: 'One big lift a day. Three heavy sets for strength, the last for as many reps as you have, then five sets of ten at half the weight for size.',
    goals: { strength: 5, hypertrophy: 3 },
    levels: { intermediate: 2, advanced: 1 },
    equipment: ['full-gym', 'home-rack'],
    asWritten: true,
    phases: ['accumulation', 'accumulation', 'intensification', 'accumulation', 'accumulation', 'intensification', 'deload'],
    progression: 'The heavy sets move in three-week waves: fives, then threes, then up to a single, all from a training max set at 90% of your one-rep max. Finish a wave with every rep and the training max goes up 5 lbs for the bench and press, 10 for the squat and deadlift. Week 7 is the light one. The coach runs the assistance lift.',
    sessionMinutes: 50,
    layouts: { 4: bigDays },
  },
  {
    id: 'advanced-power-size',
    name: 'Advanced Power + Size',
    source: 'PHAT by Layne Norton',
    sourceShort: 'PHAT',
    blurb: 'Two heavy days, then three high-volume days that open with fast, light work on the same lifts. It is a lot of training on purpose, and only worth it once four days has stopped being enough.',
    goals: { hypertrophy: 4, strength: 3 },
    levels: { advanced: 2 },
    equipment: ['full-gym'],
    asWritten: true,
    progression: 'The heavy and high-volume sets run on the coach: reach the top of the rep range and the weight goes up. The speed sets are always 65% of your heavy-day weight, moved fast, and follow it up.',
    sessionMinutes: 95,
    layouts: { 5: phat },
  },
  {
    id: 'push-pull-legs',
    name: 'Push / Pull / Legs',
    source: 'the Reddit PPL by Metallicadpa',
    sourceShort: 'the Reddit PPL',
    blurb: 'Six days, every muscle twice a week. Each day opens with one heavy barbell lift that goes up every session, then higher-rep work for size.',
    goals: { hypertrophy: 4, general: 3 },
    levels: { intermediate: 2, advanced: 1 },
    equipment: ['full-gym'],
    asWritten: true,
    lightStart: true,
    progression: 'For the first four weeks, the opening lift of each day goes up 5 lbs every session you finish (10 on the deadlift), and its last set is for as many reps as you have. The coach runs everything after it.',
    sessionMinutes: 85,
    layouts: { 6: pplDays },
  },
  {
    id: 'powerlifting-base',
    name: 'Powerlifting Base',
    source: 'nSuns 5/3/1 LP',
    sourceShort: 'nSuns',
    blurb: 'Nine sets of a competition lift, then eight of its closest relative. High volume at real weights, with one all-out set a week that decides how fast you go up.',
    goals: { strength: 4 },
    levels: { intermediate: 2, advanced: 1 },
    equipment: ['full-gym', 'home-rack'],
    asWritten: true,
    lightStart: true,
    progression: 'For the first four weeks, the heaviest set of each main lift is for as many reps as you have, and it sets the next week: 2 or 3 reps adds 5 lbs to your training max, 4 or 5 adds 10, and 6 or more adds 15. The second lift goes up 5 lbs (10 for the lower body) each week you get every rep.',
    sessionMinutes: 85,
    layouts: {
      4: [nsunsBenchVolume, nsunsSquat, nsunsDeadlift, nsunsBench],
      5: [nsunsBenchVolume, nsunsSquat, nsunsPress, nsunsDeadlift, nsunsBench],
    },
  },
  {
    id: 'powerlifting-peak',
    name: 'Powerlifting Peak',
    source: 'the 6 Week Strength Program by Jonnie Candito',
    sourceShort: 'Candito\'s 6 Week Strength Program',
    blurb: 'Six weeks that build to a new best on the squat, bench and deadlift. The weights climb as the sets drop away, and week 5 is one all-out set of each.',
    goals: { strength: 5 },
    levels: { intermediate: 1, advanced: 2 },
    equipment: ['full-gym', 'home-rack'],
    asWritten: true,
    phases: ['accumulation', 'accumulation', 'intensification', 'intensification', 'peak', 'deload'],
    progression: 'Every weight is a percentage of your one-rep max, laid out week by week: sets of 6 to 8 at 70–80%, then 85%, then triples at 90%. In week 5 you take 97.5% for up to 4 reps, which shows your new max. Week 6 is the light one: the opening weights for half the sets. Miss reps and the weeks after it come down a little.',
    sessionMinutes: 60,
    layouts: {
      4: canditoDays,
      5: [...canditoDays, canditoUpper('Upper C — Bench, Back, Shoulders', 'candito-bench-c', ['accumulation'])],
    },
  },
  {
    id: 'every-direction',
    name: 'Strong in Every Direction',
    blurb: 'Each workout covers the big movements, mostly one side at a time, then goes sideways, turns, or carries something heavy. It uses dumbbells, kettlebells, cables or a landmine, depending on your level and what you have.',
    goals: { athletic: 5 },
    levels: { beginner: 1, intermediate: 1, advanced: 1 },
    equipment: ['full-gym', 'home-rack'],
    sessionMinutes: 65,
    layouts: {
      2: [dirA, dirB2], 3: [dirA, dirB, dirC], 4: [dirA, dirB, dirC, dirD],
      5: [dirA, shortA, dirB, shortB, dirC], 6: [dirA, shortA, dirB, shortB, dirC, shortC],
    },
  },
  {
    id: 'kettlebell-strength',
    name: 'Kettlebell Strength',
    blurb: 'Squats, hinges, presses and rows with a kettlebell, mostly one side at a time, plus sideways lunges, turning and carries. One or two kettlebells are enough, and a dumbbell can stand in for most of it.',
    goals: { athletic: 4 },
    levels: { beginner: 1, intermediate: 1, advanced: 1 },
    equipment: ['full-gym', 'home-rack', 'dumbbells-only', 'minimal'],
    only: 'kettlebells',
    sessionMinutes: 65,
    layouts: {
      2: [bellA, bellB], 3: [bellA, bellB, bellC], 4: [bellA, bellB, bellC, bellD],
      5: [bellA, shortBellA, bellB, shortB, bellC], 6: [bellA, shortBellA, bellB, shortB, bellC, shortC],
    },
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

const writtenLayout = (t: PlanTemplate, daysPerWeek: number, experience: ExperienceLevel): DayTemplate[] | null =>
  (experience === 'beginner' ? t.beginnerLayouts ?? t.layouts : t.layouts)[planDays(daysPerWeek, experience)] ?? null;

/** Is this slot part of the plan at this level? (Slot.from) */
const atLevel = (s: Slot, experience: ExperienceLevel) =>
  !s.from || DIFFICULTY_RANK[experience] >= DIFFICULTY_RANK[s.from];

/** The workouts with only the slots this level gets. */
export const daysAtLevel = (days: DayTemplate[], experience: ExperienceLevel): DayTemplate[] =>
  days.map(d => ({ ...d, slots: d.slots.filter(s => atLevel(s, experience)) }));

/** The plan's week for this athlete, or null when it isn't written for that many days. */
export function templateLayout(t: PlanTemplate, daysPerWeek: number, experience: ExperienceLevel): DayTemplate[] | null {
  const days = writtenLayout(t, daysPerWeek, experience);
  return days && daysAtLevel(days, experience);
}

/** What the original has that this level doesn't get yet: "Leg Press (Day 2)". */
export function leftOutAt(t: PlanTemplate, daysPerWeek: number, experience: ExperienceLevel): string[] {
  const days = writtenLayout(t, daysPerWeek, experience) ?? [];
  return namedByDay(days.flatMap((d, i) =>
    d.slots.filter(s => !atLevel(s, experience)).map(s => ({ name: s.original ?? EXERCISE_MAP.get(s.preferIds![0])!.name, day: i + 1 }))), days.length);
}

/** "Leg Press (Day 2)", "Face Pulls (Days 1 and 3)", or just "Plank" when it is every day. */
export function namedByDay(lifts: { name: string; day: number }[], dayCount: number): string[] {
  const days = new Map<string, number[]>();
  for (const l of lifts) if (!days.get(l.name)?.includes(l.day)) days.set(l.name, [...(days.get(l.name) ?? []), l.day]);
  return [...days].map(([name, on]) => {
    if (on.length === dayCount) return name;
    return on.length === 1 ? `${name} (Day ${on[0]})` : `${name} (Days ${on.slice(0, -1).join(', ')} and ${on[on.length - 1]})`;
  });
}

/** the estimate is a rough one, so a plan this close to the athlete's answer still fits it */
export const TIME_GRACE_MIN = 5;
/** an opening rule and an alternating week both show inside the first six */
const WEEKS_TO_TIME = 6;

/** The plan's longest workout at the author's own set counts, in minutes. */
export function longestWorkout(t: PlanTemplate, daysPerWeek: number, experience: ExperienceLevel): number {
  const days = (templateLayout(t, daysPerWeek, experience) ?? []).map((d, i): WorkoutDay => ({
    id: i + 1, label: '', muscleGroups: '',
    exercises: d.slots.map(s => ({
      id: s.preferIds![0], name: '', sets: s.dose!.sets, ...(s.loading ? { loading: s.loading } : {}), ...(s.weeks ? { weeks: s.weeks } : {}),
    })),
  }));
  const sets = days.flatMap(d => Array.from({ length: WEEKS_TO_TIME }, (_, w) =>
    sizedDayForWeek(d, w).exercises.reduce((n, e) => n + e.sets, 0)));
  return minutesFor(Math.max(0, ...sets));
}

export interface TemplateQuery {
  goal: Goal;
  daysPerWeek: number;
  experience: ExperienceLevel;
  equipmentAccess?: EquipmentAccess;
  priorityMuscles?: MuscleGroup[];
  /** a beginner who already knows the barbell lifts */
  barbell?: boolean;
  /** how long the athlete wants a workout to take; absent = not asked */
  sessionMinutes?: number;
  /** for a second program: no weeks, and only plans of its own kind */
  beside?: boolean;
}

/** A plan with its own loading or schedule counts block weeks, and a program beside the main one has none. */
const fitsBeside = (t: PlanTemplate, q: TemplateQuery) => !q.beside || !t.asWritten;

/** Flagging more muscles than this is asking for balance, not for a specialization. */
const MAX_FOCUS_MUSCLES = 2;

/** Barbell plans are for beginners who said they know the lifts; anyone else can run them. */
const knowsTheLifts = (t: PlanTemplate, q: TemplateQuery) =>
  !t.barbell || q.experience !== 'beginner' || q.barbell === true;

/** Is there a barbell plan a beginner with these answers could run? Decides whether the wizard asks. */
export const barbellPlanFor = (goal: Goal, equipment: EquipmentAccess, sessionMinutes: number): boolean =>
  PLAN_TEMPLATES.some(t => !!t.barbell && !!t.goals[goal] && !!t.levels.beginner && t.equipment.includes(equipment)
    && Object.keys(t.layouts).some(d => longestWorkout(t, Number(d), 'beginner') <= sessionMinutes + TIME_GRACE_MIN));

/**
 * A plan run at its author's set counts takes the time it takes, so it is only
 * offered when that fits. Every other plan is cut to the athlete's time.
 */
const fitsTime = (t: PlanTemplate, q: TemplateQuery, daysPerWeek: number) =>
  !t.asWritten || q.sessionMinutes == null || longestWorkout(t, daysPerWeek, q.experience) <= q.sessionMinutes + TIME_GRACE_MIN;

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
    if (!goal || !level || !templateLayout(t, q.daysPerWeek, q.experience) || !t.equipment.includes(access) || !knowsTheLifts(t, q)
      || !fitsTime(t, q, q.daysPerWeek) || !fitsBeside(t, q)) return 0;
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
  general: ['hypertrophy', 'strength', 'athletic'],
  athletic: ['general', 'strength', 'hypertrophy'],
  'fat-loss': ['general', 'hypertrophy'],
};
const PLAN_CHOICES = 3;
const MAX_FEWER_DAYS = 2;
const MAX_MORE_DAYS = 1;
/** A new lifter with more equipment than dumbbells can always see this one too. */
const DUMBBELL_PLAN: PlanTemplateId = 'dumbbell-full-body';
// What each compromise costs in the ranking. Giving up the athlete's own number
// of days matters most, and asking for a day more matters more than a day less.
const GOAL_COST = 1;
// A plan built only to move the squat, bench and deadlift is a bigger ask of
// someone who wants something else than one day less is
const LIFTING_ONLY_COST = 4;
const DUMBBELL_COST = 1;
const OWN_LAYOUT_COST = 2;
// The coach's layout for a beginner is machines and dumbbells at their level, so
// it beats a plan for another goal or for less equipment
const BEGINNER_OWN_LAYOUT_COST = 0.5;
const FEWER_DAY_COST = 3;
const MORE_DAY_COST = 4;
/** the coach's layout on other days only fills a list nothing else can */
const MOVED_LAYOUT_COST = 3;

const dayCost = (diff: number) => (diff < 0 ? -diff * FEWER_DAY_COST : diff * MORE_DAY_COST);

/**
 * The recommended plan, then the others that could also work: three, plus the
 * dumbbell plan for a beginner in a gym when it isn't among them already.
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
  const ownCost = q.experience === 'beginner' ? BEGINNER_OWN_LAYOUT_COST : OWN_LAYOUT_COST;
  const nearGoals = (NEAR_GOALS[q.goal] ?? []).filter(g => !q.beside || programKind(g) === programKind(q.goal));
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
    if (exact.includes(t) || !t.levels[q.experience] || !knowsTheLifts(t, q) || !fitsBeside(t, q)) continue;
    if (t.focusMuscle && !(priorities.length <= MAX_FOCUS_MUSCLES && priorities.includes(t.focusMuscle))) continue;
    // A rack or a gym also has everything a dumbbell plan needs. Nobody with
    // either is offered the bodyweight plan: they said they have weights.
    const lighterGear = !t.equipment.includes(access);
    if (lighterGear && !(t.only === 'dumbbells' && (access === 'full-gym' || access === 'home-rack'))) continue;
    const nearGoal = t.goals[q.goal] ? null : nearGoals.find(g => t.goals[g]);
    if (nearGoal === undefined) continue;
    const layouts = Object.keys(q.experience === 'beginner' ? t.beginnerLayouts ?? t.layouts : t.layouts).map(Number)
      .filter(d => d - days >= -MAX_FEWER_DAYS && d - days <= MAX_MORE_DAYS && planDays(d, q.experience) === d && fitsTime(t, q, d))
      .sort((a, b) => dayCost(a - days) - dayCost(b - days));
    if (layouts.length === 0) continue;
    const d = layouts[0];
    ranked.push({
      choice: {
        templateId: t.id, daysPerWeek: d === days ? q.daysPerWeek : d,
        note: [
          d === days ? '' : daysNote(d),
          nearGoal ? `Written for ${goalLabel(nearGoal).toLowerCase()} rather than ${goalLabel(q.goal).toLowerCase()}.` : '',
          lighterGear ? 'Only needs dumbbells, so there is no waiting for a machine.' : '',
        ].filter(Boolean).join(' '),
      },
      cost: dayCost(d - days) + (!nearGoal ? 0 : nearGoal === 'strength' && Object.keys(t.goals).length === 1 ? LIFTING_ONLY_COST : GOAL_COST) + (lighterGear ? DUMBBELL_COST : 0),
    });
  }

  ranked.push({
    choice: {
      templateId: null, daysPerWeek: q.daysPerWeek,
      note: exact.length === 0
        ? `No published plan here fits all of your answers, so the coach laid out ${days} days for you.`
        : 'Laid out by the coach from your answers, not taken from a published plan.',
    },
    cost: exact.length === 0 ? -1 : ownCost,
  });
  for (const d of [days - 1, days + 1, days - 2, days + 2]) {
    if (d < 2 || planDays(d, q.experience) !== d) continue;
    ranked.push({
      choice: { templateId: null, daysPerWeek: d, note: `${daysNote(d)} Laid out by the coach from your answers.` },
      cost: OWN_LAYOUT_COST + MOVED_LAYOUT_COST + dayCost(d - days),
    });
  }
  const choices = ranked.sort((a, b) => a.cost - b.cost).slice(0, PLAN_CHOICES).map(r => r.choice);
  const dumbbells = q.experience === 'beginner' ? ranked.find(r => r.choice.templateId === DUMBBELL_PLAN)?.choice : undefined;
  return dumbbells && !choices.includes(dumbbells) ? [...choices, dumbbells] : choices;
}
