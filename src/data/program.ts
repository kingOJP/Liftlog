import { getProgramStart } from './settings';
import type { PhaseKind } from './plan';
import type { SetTechnique, Grip, LaterVariation, Limb } from './variations';
import { variationName } from './variations';

/**
 * A programmed exercise — one slot in a workout day. Carries the PRESCRIPTION
 * (sets and rep range) as well as the movement's identity, because that is what
 * a slot is: "conventional deadlift, 3 × 5–8, this Tuesday".
 */
export interface Exercise {
  id: string;
  name: string;
  sets: number;
  /**
   * The rep range to work in. Optional, and genuinely absent for ad-hoc work
   * the coach has nothing to prescribe from — a movement logged in a quick
   * workout by someone with no plan and no history with it. Showing no target
   * is honest there; inventing 8–12 is what this whole change removes.
   */
  repLow?: number;
  repHigh?: number;
  /**
   * The day's heavy anchor (set by the planner from its slot template). Main
   * lifts are protected: the volume caps trim them last and never below three
   * sets, and a strength plan never rotates one for a lighter variant.
   */
  main?: boolean;
  /**
   * Where the rep range came from: the plan's dosage, the user's own numbers,
   * or the lifter's logged history. The prescription engine only re-anchors a
   * load to a range that was CHOSEN (plan or user) — re-anchoring to a range
   * read off the lifter's own log is circular, and it is how a 5×5 lifter was
   * told to drop 20% every session for months.
   */
  rangeSource?: 'plan' | 'user' | 'history';
  /**
   * 'manual' switches the coach off for this slot: no recommendation chip, no
   * rep targets, the weight pre-filled from last time and nothing else. For
   * lifters who run their own progression.
   */
  progression?: 'coach' | 'manual';
  /**
   * The prescribed way to do the sets (data/variations.ts): a rep style such
   * as paused or deficit, a grip, and/or one side at a time (`limb` —
   * "Dumbbell Row · single arm"). Optional — most slots are plain. When
   * set, every set logged on the slot defaults to it, the engine prescribes
   * from sessions done the same way, and the volume accounting reads the
   * shifted muscle emphasis ("paused close-grip bench" is a different slot
   * from "bench", and the coach should know).
   */
  technique?: SetTechnique;
  grip?: Grip;
  limb?: Limb;
  /**
   * The published plan's own loading rule for this lift (an id in
   * data/loading.ts). `sets`/`repLow`/`repHigh` are then the dose the coach
   * uses once the rule has run its course. An id this build doesn't know is
   * ignored, and so is the rule once the lifter edits the dose or takes over
   * the progression.
   */
  loading?: string;
  /** the block weeks (1-based) this slot is trained in; absent = every week */
  weeks?: number[];
  /**
   * A planned change: from this block week (1-based) on, the sets are done this
   * way instead of the slot's own (planVariations.ts sets it, dayForWeek in
   * loading.ts applies it). A variation the lifter picks themselves replaces it.
   */
  later?: LaterVariation;
  archived?: boolean;
}

/**
 * A movement in the user's exercise library — identity only.
 *
 * Deliberately carries NO sets/rep range. A rep range is a property of a
 * prescription, not of a movement: the same deadlift is 3 × 5–8 in a
 * hypertrophy block and 4 × 3–5 in a strength block. Storing a range on the
 * library entry is what let a barbell deadlift wander around the app carrying a
 * default 3 × 8–12 that no goal ever chose. Dosage is resolved at the point of
 * use by `data/dosage.ts`.
 *
 * The sets/repLow/repHigh fields are still accepted on the wire (older clients
 * and the server's exercise tables still send them) but are never read.
 */
export interface LibraryExercise {
  id: string;
  name: string;
  archived?: boolean;
  /**
   * Clock of the last local edit (rename, archive, creation). Sync keeps the
   * newer copy per entry on both ends; absent/0 means "unstamped" (a default
   * library entry, or one from before clocks existed) and yields to any
   * stamped copy.
   */
  updatedAt?: number;
  /** @deprecated wire-compatibility only — never read; see data/dosage.ts */
  sets?: number;
  /** @deprecated wire-compatibility only — never read; see data/dosage.ts */
  repLow?: number;
  /** @deprecated wire-compatibility only — never read; see data/dosage.ts */
  repHigh?: number;
}

export interface WorkoutDay {
  id: number;
  label: string;
  muscleGroups: string;
  exercises: Exercise[];
  /**
   * Weeks this day is programmed for, by block phase. Absent — the case for
   * every day of a normal lifting block — means "every week".
   *
   * This is how a lifting taper is actually enforced rather than merely
   * described: a sport-support block programs three days during its build
   * weeks, drops the short power session once maintenance starts, and runs a
   * single session through the taper and race week. Rides the program document,
   * so it syncs with everything else for free.
   */
  phases?: PhaseKind[];
}

/** Is this day programmed for the given week's phase? */
export function dayInPhase(day: WorkoutDay, phase: PhaseKind | null): boolean {
  if (!day.phases || day.phases.length === 0) return true;
  // No phase resolved (open-ended block, or between blocks) — show everything
  // rather than hiding workouts the user can still choose to run.
  if (phase == null) return true;
  return day.phases.includes(phase);
}

// The original owner's 4-day split. No longer anyone's starting program — new
// accounts begin with a blank slate and build their first program through the
// plan wizard, and the exercise library no longer seeds sets/reps from it
// (dosage is resolved per prescription; see data/dosage.ts). Kept as a
// reference layout and for the tests that exercise a realistic program.
export const PROGRAM: WorkoutDay[] = [
  {
    id: 1,
    label: 'Day 1',
    muscleGroups: 'Chest, Tris, Shoulders',
    exercises: [
      { id: 'incline-barbell-press',    name: 'Incline Barbell Press',          sets: 4, repLow: 6,  repHigh: 8  },
      { id: 'dumbbell-bench-press',     name: 'Dumbbell Bench Press',           sets: 3, repLow: 8,  repHigh: 10 },
      { id: 'seated-db-overhead-press', name: 'Seated Dumbbell Overhead Press', sets: 3, repLow: 8,  repHigh: 10 },
      { id: 'cable-lateral-raises',     name: 'Cable Lateral Raises',           sets: 4, repLow: 16, repHigh: 20 },
      { id: 'overhead-tricep-ext',      name: 'Overhead Tricep Extension',      sets: 3, repLow: 10, repHigh: 12 },
      { id: 'tricep-cable-pushdown',    name: 'Tricep Cable Pushdown',          sets: 3, repLow: 12, repHigh: 15 },
    ],
  },
  {
    id: 2,
    label: 'Day 2',
    muscleGroups: 'Back, Biceps, Delts',
    exercises: [
      { id: 'face-pulls',               name: 'Face Pulls',                     sets: 3, repLow: 15, repHigh: 20 },
      { id: 'straight-arm-pulldowns',   name: 'Straight Arm Pull Downs',        sets: 3, repLow: 10, repHigh: 14 },
      { id: 'lat-pull-down',            name: 'Lat Pull Down',                  sets: 3, repLow: 10, repHigh: 12 },
      { id: 'bent-over-db-row',         name: 'Bent Over Dumbbell Rows', sets: 4, repLow: 8,  repHigh: 10 },
      { id: 'incline-db-curls',         name: 'Incline Dumbbell Curls',         sets: 3, repLow: 10, repHigh: 12 },
      { id: 'hammer-curls',             name: 'Hammer Curls',                   sets: 3, repLow: 12, repHigh: 15 },
    ],
  },
  {
    id: 3,
    label: 'Day 3',
    muscleGroups: 'Legs',
    exercises: [
      { id: 'seated-calf-raises',       name: 'Seated Calf Raises',             sets: 3, repLow: 20, repHigh: 25 },
      { id: 'romanian-deadlifts',       name: 'Romanian Deadlifts',             sets: 4, repLow: 8,  repHigh: 12 },
      { id: 'leg-press',                name: 'Leg Press',                      sets: 4, repLow: 8,  repHigh: 12 },
      { id: 'leg-extension',            name: 'Leg Extension',                  sets: 3, repLow: 12, repHigh: 15 },
      { id: 'hip-thrusts',              name: 'Hip Thrusts',                    sets: 3, repLow: 10, repHigh: 12 },
      { id: 'standing-calf-raises',     name: 'Standing Calf Raises',           sets: 4, repLow: 15, repHigh: 20 },
    ],
  },
  {
    id: 4,
    label: 'Day 4',
    muscleGroups: 'Upper Body',
    exercises: [
      { id: 'cable-fly',                name: 'Cable Fly',                      sets: 3, repLow: 12, repHigh: 15 },
      { id: 'weighted-pull-ups',        name: 'Weighted Pull Ups',              sets: 4, repLow: 6,  repHigh: 10 },
      { id: 'cable-lateral-raises',     name: 'Cable Lateral Raises',           sets: 4, repLow: 16, repHigh: 20 },
      { id: 'tricep-cable-pushdown',    name: 'Tricep Cable Pushdown',          sets: 3, repLow: 12, repHigh: 15 },
      { id: 'back-extensions',          name: 'Back Extensions',                sets: 3, repLow: 15, repHigh: 20 },
      { id: 'reverse-curls',            name: 'Reverse Curls',                  sets: 2, repLow: 12, repHigh: 15 },
      { id: 'face-pulls',               name: 'Face Pulls',                     sets: 3, repLow: 15, repHigh: 20 },
    ],
  },
];

/**
 * "3 × 8–12", or "3 sets" when the slot carries no rep range. Every surface
 * that shows a slot's dose goes through here, so an unprescribed exercise never
 * renders as "3 × undefined–undefined" (or, worse, an invented 8–12).
 */
export function prescriptionLabel(ex: Pick<Exercise, 'sets' | 'repLow' | 'repHigh'>): string {
  return ex.repLow != null && ex.repHigh != null
    ? `${ex.sets} × ${rangeLabel(ex.repLow, ex.repHigh)}`
    : `${ex.sets} set${ex.sets === 1 ? '' : 's'}`;
}

/** "8–12", or "5" when the range is a single number (never "5–5"). */
export function rangeLabel(repLow: number, repHigh: number): string {
  return repLow === repHigh ? `${repLow}` : `${repLow}–${repHigh}`;
}

/**
 * The name a program slot is shown under: the exercise's own name with the
 * variation it prescribes — "Single Arm Close Grip Lat Pull Down - Paused".
 */
export function slotDisplayName(ex: Pick<Exercise, 'name' | 'technique' | 'grip' | 'limb'>): string {
  return variationName(ex.name, { technique: ex.technique, grip: ex.grip, limb: ex.limb });
}

/** "From week 4: Wide Grip Seated Cable Row" — a slot's planned change; null when it has none. */
export function laterLabel(ex: Pick<Exercise, 'name' | 'later'>): string | null {
  return ex.later ? `From week ${ex.later.week}: ${variationName(ex.name, ex.later)}` : null;
}

/**
 * "3 sets · 8–12 reps", or "3 sets" when unprescribed — the long form. A slot
 * A prescribed variation is no longer repeated here: it is in the slot's name
 * (`slotDisplayName`), where it can't be missed.
 */
export function prescriptionDetail(
  ex: Pick<Exercise, 'sets' | 'repLow' | 'repHigh' | 'progression' | 'technique' | 'grip' | 'limb' | 'weeks'>,
): string {
  const sets = `${ex.sets} set${ex.sets === 1 ? '' : 's'}`;
  let base = ex.repLow != null && ex.repHigh != null
    ? `${sets} · ${rangeLabel(ex.repLow, ex.repHigh)} reps`
    : sets;
  if (ex.weeks) base = `${base} · ${weeksLabel(ex.weeks)}`;
  return ex.progression === 'manual' ? `${base} · your own progression` : base;
}

/** "odd weeks", "even weeks" or "weeks 2, 4" — when a slot isn't trained every week. */
export function weeksLabel(weeks: number[]): string {
  if (weeks.length > 2 && weeks.every((w, i) => w === weeks[0] + 2 * i) && weeks[0] <= 2) {
    return weeks[0] === 1 ? 'odd weeks' : 'even weeks';
  }
  return `week${weeks.length === 1 ? '' : 's'} ${weeks.join(', ')}`;
}

// ── Calendar weeks (Monday-anchored) ─────────────────────────────────────────
// The *calendar* week a date falls in, independent of any program anchor. This
// is what every week-bucketed analytic groups by: a session's stored
// `weekNumber` is computed from the week anchor in force when it was logged,
// and that anchor moves (every block activation re-anchors it), so two sessions
// from the same real week can carry different numbers — and two sessions months
// apart can collide on the same one. Wall-clock Mondays never drift.

/** Monday 00:00 local time of the week containing `date`, as a timestamp. */
export function startOfWeek(date: Date | number): number {
  const d = new Date(date);
  const day = d.getDay();
  // Construct the Monday directly rather than via setHours + setDate: in a
  // zone whose DST transition falls at 00:00 (Santiago, Havana, Beirut),
  // setHours(0) on the spring-forward day yields 01:00 and the subsequent
  // setDate lands on Monday 01:00 — a different key from the rest of the week.
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (day === 0 ? 6 : day - 1)).getTime();
}

/** `n` weeks after a week-start timestamp — calendar math, so DST can't drift it. */
export function addWeeks(weekStart: number, n: number): number {
  const d = new Date(weekStart);
  d.setDate(d.getDate() + n * 7);
  return d.getTime();
}

/** Whole weeks between two week starts (b − a). */
export function weeksBetween(a: number, b: number): number {
  return Math.round((b - a) / (7 * 86_400_000));
}

// One formatter, built once. toLocaleDateString constructs a new
// Intl.DateTimeFormat per call — on two years of history that was most of
// the metrics screen's render time (audit M17).
const SHORT_DATE = new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric' });

/** "2026-07-27" — a LOCAL calendar date as the yyyy-mm-dd the date inputs and the plan use. */
export function toLocalDateValue(d: Date | number): string {
  const date = typeof d === 'number' ? new Date(d) : d;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "7/27" — month/day of a timestamp, the label every chart axis uses. */
export function shortDateLabel(ts: number): string {
  return SHORT_DATE.format(ts);
}

/** "7/27" — the Monday that starts the week, how the volume chart labels bars. */
export function weekStartLabel(weekStart: number): string {
  return shortDateLabel(weekStart);
}

// Program week numbering is anchored to the training-block start date (managed
// by the journey). The anchor is snapped back to the Monday of that week so
// week numbers roll over on Monday — matching the Mon–Sun range the dashboard
// displays — even when the start date itself falls mid-week.
export function getWeekNumberForDate(date: Date, programStart = getProgramStart()): number {
  const start = startOfWeek(programStart);
  const current = new Date(date);
  current.setHours(0, 0, 0, 0);

  // Count whole days (rounded, so DST's 23/25-hour days can't drift the boundary)
  const days = Math.round((current.getTime() - start) / 86_400_000);
  return Math.max(1, Math.floor(days / 7) + 1);
}

export function getWeekNumber(): number {
  return getWeekNumberForDate(new Date());
}

export function getWeekDateRange(): string {
  const monday = new Date(startOfWeek(Date.now()));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  // Short months keep it on one line on a phone: "Feb 2–8", "Dec 28 – Jan 3".
  const monthName = (d: Date) => d.toLocaleString('en-US', { month: 'short' });

  if (monday.getMonth() === sunday.getMonth()) {
    return `${monthName(monday)} ${monday.getDate()}–${sunday.getDate()}`;
  }
  return `${monthName(monday)} ${monday.getDate()} – ${monthName(sunday)} ${sunday.getDate()}`;
}
