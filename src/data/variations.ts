// Set variations: HOW a set was done, as opposed to WHICH movement it was.
//
// Two independent dimensions ride on every logged set (and, optionally, on a
// program slot as the prescribed default):
//
//   technique — a rep STYLE that applies to the whole set (paused, tempo,
//               deficit), or an EXTENSION tacked onto the end of a set (a drop,
//               a rest-pause burst, partials after full reps run out)
//   grip      — hand position: close / wide / neutral / underhand / overhand /
//               mixed
//   limb      — one side at a time: single arm / single leg. Absent means the
//               exercise's own default — both sides for most, one arm for the
//               few that are normally done one arm at a time (a bent-over
//               dumbbell row, a kettlebell press), where `two-arm` is the
//               departure
//
// Why they matter to the engines, in three sentences. A paused 225 × 5 and a
// touch-and-go 225 × 5 are not the same number, so progression has to compare
// like with like. A drop set is one extended set, not three new ones, so it
// cannot count as three hard sets of weekly volume. And a close-grip bench is
// half a triceps exercise, a wide-grip pulldown is less of a biceps exercise
// and a deficit deadlift starts as a quarter-squat — small, well-known
// emphasis shifts the volume accounting should see rather than ignore.
//
// Everything here is compiled catalog data and pure arithmetic — no stores,
// no DOM — on the same footing as difficulty and muscle heads. The shift table
// is keyed by MOVEMENT PATTERN, not exercise, because a grip changes a row the
// same way whichever row it is.

import type { Equipment, MovementPattern, MuscleGroup, MeasureUnit, WeightType } from './taxonomy';

export type SetTechnique = 'paused' | 'tempo' | 'deficit' | 'drop' | 'rest-pause' | 'partials';
export type Grip = 'close' | 'wide' | 'neutral' | 'underhand' | 'overhand' | 'mixed';
/**
 * One side at a time. Its own dimension, not a rep style, because a set can be
 * paused AND single-arm. The value names the limb so a logged set reads right
 * without looking up the movement ("single arm" on a row, "single leg" on a
 * leg extension).
 */
export type Limb = 'single-arm' | 'single-leg' | 'two-arm';

/** Styles that change how every rep of a numbered set is performed. */
export const REP_STYLES: SetTechnique[] = ['paused', 'tempo', 'deficit'];
/**
 * Continuations of the set before them. An extension row is never a numbered
 * working set: it doesn't consume a prescribed set, it counts for half a set
 * of volume, and the progression and e1RM engines don't read it — the work
 * was done on muscles that had already failed once.
 */
export const SET_EXTENSIONS: SetTechnique[] = ['drop', 'rest-pause', 'partials'];
export const SET_TECHNIQUES: SetTechnique[] = [...REP_STYLES, ...SET_EXTENSIONS];
export const GRIPS: Grip[] = ['close', 'wide', 'neutral', 'underhand', 'overhand', 'mixed'];
export const LIMBS: Limb[] = ['single-arm', 'single-leg', 'two-arm'];

export interface SetVariation {
  technique?: SetTechnique;
  grip?: Grip;
  limb?: Limb;
}

export const TECHNIQUE_INFO: Record<SetTechnique, { label: string; short: string; blurb: string }> = {
  paused:       { label: 'Paused',     short: 'paused',     blurb: 'A dead stop at the bottom — no stretch reflex, so the same load buys fewer reps.' },
  tempo:        { label: 'Tempo',      short: 'tempo',      blurb: 'A slow, controlled lowering (3–4 s down) — more time under tension per rep.' },
  deficit:      { label: 'Deficit',    short: 'deficit',    blurb: 'From a plate or block — a longer range of motion and a harder start.' },
  drop:         { label: 'Drop set',   short: 'drop',       blurb: 'Straight into a lighter weight with no rest — a continuation of the set before it.' },
  'rest-pause': { label: 'Rest-pause', short: 'rest-pause', blurb: 'A short breath (10–20 s) and more reps at the same weight.' },
  partials:     { label: 'Partials',   short: 'partials',   blurb: 'Reps through part of the range, usually once full reps run out.' },
};

export const GRIP_INFO: Record<Grip, { label: string; short: string }> = {
  close:     { label: 'Close',     short: 'close grip' },
  wide:      { label: 'Wide',      short: 'wide grip' },
  neutral:   { label: 'Neutral',   short: 'neutral grip' },
  underhand: { label: 'Underhand', short: 'underhand' },
  overhand:  { label: 'Overhand',  short: 'overhand' },
  mixed:     { label: 'Mixed',     short: 'mixed grip' },
};

export const LIMB_INFO: Record<Limb, { label: string; short: string }> = {
  'single-arm': { label: 'Single arm', short: 'single arm' },
  'single-leg': { label: 'Single leg', short: 'single leg' },
  'two-arm':    { label: 'Two arm',    short: 'two arm' },
};

/** A change a plan makes partway through a block: the block week (1-based) it starts, and the new way. */
export interface LaterVariation extends SetVariation { week: number }

export function isExtension(technique: SetTechnique | null | undefined): boolean {
  return technique != null && SET_EXTENSIONS.includes(technique);
}

export function isRepStyle(technique: SetTechnique | null | undefined): boolean {
  return technique != null && REP_STYLES.includes(technique);
}

export function isSetTechnique(v: unknown): v is SetTechnique {
  return typeof v === 'string' && (SET_TECHNIQUES as string[]).includes(v);
}

export function isGrip(v: unknown): v is Grip {
  return typeof v === 'string' && (GRIPS as string[]).includes(v);
}

export function isLimb(v: unknown): v is Limb {
  return typeof v === 'string' && (LIMBS as string[]).includes(v);
}

/**
 * The rep-style part of a logged set's variation — what the prescription and
 * progress engines compare on. Extensions are stripped (they are not a style
 * of doing the set; they are more set), unknown strings from a newer client
 * are dropped rather than trusted.
 */
export function styleOf(set: { technique?: string; grip?: string; limb?: string } | SetVariation): SetVariation {
  const technique = isSetTechnique(set.technique) && isRepStyle(set.technique) ? set.technique : undefined;
  const grip = isGrip(set.grip) ? set.grip : undefined;
  const limb = isLimb(set.limb) ? set.limb : undefined;
  return { ...(technique ? { technique } : {}), ...(grip ? { grip } : {}), ...(limb ? { limb } : {}) };
}

/**
 * "paused|close" — a stable cache / comparison key; "" for a plain straight
 * set. A one-sided set appends its limb ("||single-arm", "paused||single-arm")
 * — appended rather than always present so every key that existed before the
 * limb dimension is unchanged.
 */
export function variationKey(v: SetVariation | null | undefined): string {
  if (!v) return '';
  const base = `${v.technique ?? ''}|${v.grip ?? ''}`;
  if (v.limb) return `${base}|${v.limb}`;
  return base === '|' ? '' : base;
}

export function sameVariation(a: SetVariation | null | undefined, b: SetVariation | null | undefined): boolean {
  return variationKey(styleOf(a ?? {})) === variationKey(styleOf(b ?? {}));
}

export function hasVariation(v: SetVariation | null | undefined): boolean {
  return !!v && (v.technique != null || v.grip != null || v.limb != null);
}

/** "paused · close grip" — the tag shown on a logged set; null for a plain set. */
export function variationLabel(v: SetVariation | null | undefined): string | null {
  if (!v) return null;
  const parts: string[] = [];
  if (v.technique) parts.push(TECHNIQUE_INFO[v.technique].short);
  if (v.grip) parts.push(GRIP_INFO[v.grip].short);
  if (v.limb) parts.push(LIMB_INFO[v.limb].short);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** What to actually do, for the first time a plan asks for this; null when the name says it all. */
export function variationHowTo(v: SetVariation | null | undefined): string | null {
  const parts: string[] = [];
  if (v?.technique) parts.push(`${TECHNIQUE_INFO[v.technique].label}: ${lowerFirst(TECHNIQUE_INFO[v.technique].blurb)}`);
  if (v?.limb && v.limb !== 'two-arm') parts.push('Do one side, then the other: the weight and reps are for each side.');
  return parts.length > 0 ? parts.join(' ') : null;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

// ── The name of a varied slot ────────────────────────────────────────────────
// A variation pinned on a program slot is part of what the lifter is asked to
// do, so it is part of the name — "Close Grip Lat Pull Down" on the day, not a
// tag found only inside the card. Order: side, grip, exercise, then the rep
// style after a dash ("Single Arm Close Grip Lat Pull Down - Paused").
// Extensions are logging-time decisions and never name a slot.

const GRIP_NAME: Record<Grip, string> = {
  close: 'Close Grip', wide: 'Wide Grip', neutral: 'Neutral Grip',
  underhand: 'Underhand Grip', overhand: 'Overhand Grip', mixed: 'Mixed Grip',
};
const LIMB_NAME: Record<Limb, string> = {
  'single-arm': 'Single Arm', 'single-leg': 'Single Leg', 'two-arm': 'Two Arm',
};

export function variationName(name: string, v: SetVariation | null | undefined): string {
  if (!v) return name;
  const prefix: string[] = [];
  if (isLimb(v.limb)) prefix.push(LIMB_NAME[v.limb]);
  if (isGrip(v.grip)) prefix.push(GRIP_NAME[v.grip]);
  const style = isSetTechnique(v.technique) && isRepStyle(v.technique) ? TECHNIQUE_INFO[v.technique].label : null;
  const base = prefix.length > 0 ? `${prefix.join(' ')} ${name}` : name;
  return style ? `${base} - ${style}` : base;
}

// ── Volume accounting ────────────────────────────────────────────────────────

/**
 * How much of a hard set an extension row is worth. A drop set is one long set
 * with the load reduced partway, not a fresh set from a rested muscle; the
 * drop-set literature finds hypertrophy per *set-equivalent* in the same
 * range as straight sets, and counts a drop set as one set with several drops.
 * Crediting each drop as a whole set would turn 3 sets + 3 drops into six hard
 * sets of weekly volume and send the coach trimming a program that was fine.
 * Half splits the difference honestly: the extra work is real, it just isn't
 * a new set.
 */
export const EXTENSION_SET_CREDIT = 0.5;

export function setCredit(technique: SetTechnique | string | null | undefined): number {
  return isSetTechnique(technique) && isExtension(technique) ? EXTENSION_SET_CREDIT : 1;
}

/**
 * Whether a set's reps can anchor a strength estimate. Extensions are
 * performed on a muscle that has already failed once (a drop, a rest-pause
 * burst) or through part of the range (partials — a heavy partial would
 * overstate a 1RM badly), so none of them is read for e1RM. Paused and tempo
 * reps ARE read: they give a lower estimate, which is a conservative one.
 */
export function countsForStrength(technique: SetTechnique | string | null | undefined): boolean {
  return !(isSetTechnique(technique) && isExtension(technique));
}

// ── Which options make sense where ───────────────────────────────────────────

// Grip is a variable only where the implement lets the hands move: a straight
// bar (barbell, EZ bar, Smith machine) can be held closer or wider, a cable or
// machine takes different handles, a pull-up bar can be gripped any way. A
// dumbbell or kettlebell has no width, and its hand orientation is either the
// exercise itself (hammer curls) or not worth tracking, so it gets no grip at
// all. Each list holds DEPARTURES from the lift's normal grip — "overhand" on a
// pulldown is just a pulldown. An overhand curl is not a grip either: it is
// Reverse Curls, its own exercise.

type GripImplement = 'bar' | 'handles' | 'bodyweight';

function gripImplementFor(weightType: WeightType | null | undefined, equipment: Equipment | null | undefined): GripImplement | null {
  if (weightType === 'Barbell' || weightType === 'EZ Bar' || equipment === 'Smith Machine') return 'bar';
  if (weightType === 'Machine') return 'handles';
  if (weightType === 'Bodyweight') return 'bodyweight';
  return null;
}

const GRIP_OPTIONS: Partial<Record<MovementPattern, Partial<Record<GripImplement, Grip[]>>>> = {
  'Horizontal Press': { bar: ['close', 'wide'] },
  // Barbell: narrow shifts toward triceps/front delts, wide toward side delts.
  // Shoulder-press machines come with pronated or neutral handles.
  'Vertical Press':   { bar: ['close', 'wide'], handles: ['neutral', 'overhand'] },
  // A straight bar can't be held neutral (palms facing needs handles).
  Row:                { bar: ['close', 'wide', 'underhand'], handles: ['close', 'wide', 'neutral', 'underhand'], bodyweight: ['close', 'wide', 'underhand'] },
  'Pull Down':        { handles: ['close', 'wide', 'neutral', 'underhand'] },
  // Underhand is Chin Ups, its own exercise.
  'Pull Up':          { bar: ['close', 'wide', 'neutral'], handles: ['close', 'wide', 'neutral'], bodyweight: ['close', 'wide', 'neutral'] },
  Curl:               { bar: ['close', 'wide'] },
  'Hip Hinge':        { bar: ['mixed'] },
};

/**
 * Exercises the implement rule gets wrong. A T-bar row is a barbell lift
 * pulled with handles; the landmine lifts, a trap-bar deadlift and good mornings
 * use a bar the hands don't choose a width on, and a one-hand cable row has none; a reverse-grip pushdown is the
 * one triceps grip worth telling apart.
 */
const GRIP_OVERRIDES: Record<string, Grip[]> = {
  't-bar-row': ['close', 'wide', 'neutral'],
  'landmine-press': [],
  'single-arm-landmine-row': [],
  'landmine-single-leg-rdl': [],
  'split-stance-cable-row': [],
  'trap-bar-deadlift': [],
  'good-mornings': [],
  'tricep-cable-pushdown': ['underhand'],
  'cable-pushdown': ['underhand'],
};

/** Grips worth offering for an exercise — empty when grip is not a variable for it. */
export function gripOptionsFor(
  pattern: MovementPattern | null | undefined,
  weightType: WeightType | null | undefined,
  equipment: Equipment | null | undefined,
  id?: string | null,
): Grip[] {
  if (id && GRIP_OVERRIDES[id]) return [...GRIP_OVERRIDES[id]];
  const implement = gripImplementFor(weightType, equipment);
  if (!pattern || !implement) return [];
  return [...(GRIP_OPTIONS[pattern]?.[implement] ?? [])];
}

const DEFICIT_PATTERNS: MovementPattern[] = ['Hip Hinge', 'Lunge', 'Horizontal Press'];

/**
 * Rep styles worth offering: paused and tempo for any rep-counted movement,
 * deficit only where standing on a block changes the lift (deadlifts, lunges,
 * push-ups). A timed hold has no reps to pause or slow, so it gets none.
 */
export function techniqueOptionsFor(pattern: MovementPattern | null | undefined, unit: MeasureUnit = 'reps'): SetTechnique[] {
  if (unit === 'seconds') return [];
  const out: SetTechnique[] = ['paused', 'tempo'];
  if (pattern && DEFICIT_PATTERNS.includes(pattern)) out.push('deficit');
  return out;
}

/** Extensions worth offering — none for timed work (there is no "drop" on a plank). */
export function extensionOptionsFor(unit: MeasureUnit = 'reps'): SetTechnique[] {
  return unit === 'seconds' ? [] : [...SET_EXTENSIONS];
}

// ── One side at a time ───────────────────────────────────────────────────────
// Single-arm and single-leg work is the SAME movement done one side at a time,
// so it is a variation of the exercise rather than a new one: the history stays
// connected (one exercise, its sets told apart by how they were done) and the
// engines compare like for like. Offered only where the implement allows it —
// a dumbbell, kettlebell, cable or machine, never a barbell or EZ bar — and
// never on an exercise whose name already says it is one-sided. A few lifts are
// normally done one arm at a time (`DEFAULT_LIMB`: the bent-over dumbbell row,
// the kettlebell press and row) — for those an unmarked set IS one arm, and the
// option offered is two arms. A one-limb version that is a genuinely different
// movement (Bulgarian split squat, single-leg RDL, pistol squat) stays its own
// exercise, and one that can't be done any other way (a concentration curl)
// offers nothing.

const ARM_PATTERNS: MovementPattern[] = [
  'Curl', 'Fly', 'Horizontal Press', 'Lateral Raise', 'Pull Down', 'Reverse Fly', 'Row', 'Tricep Extension', 'Vertical Press',
];
const LEG_PATTERNS: MovementPattern[] = ['Leg Curl', 'Leg Extension', 'Leg Press'];
const LIMB_IMPLEMENTS: WeightType[] = ['Dumbbell', 'Kettlebell', 'Machine', 'Resistance Band'];
const ONE_SIDED_NAMES = ['single arm', 'single-arm', 'one arm', 'one-arm', 'single leg', 'single-leg', 'one leg', 'one-leg', 'unilateral'];

/** Exercises whose normal form is one side at a time: an unmarked set is this. */
export const DEFAULT_LIMB: Record<string, Limb> = {
  'bent-over-db-row': 'single-arm',
  'kettlebell-single-arm-press': 'single-arm',
  'kettlebell-single-arm-row': 'single-arm',
};
/** One-sided by construction — there is no other way to do them. */
const ONLY_ONE_SIDED = new Set(['concentration-curl', 'renegade-row', 'kettlebell-bottoms-up-press']);
/**
 * Lifts with a well-known one-sided version that the pattern rule misses: most
 * hinges and hip thrusts are done on both legs or with a barbell.
 */
const ALSO_ONE_SIDED: Record<string, Limb> = {
  'kettlebell-swing': 'single-arm',
  'glute-bridge': 'single-leg',
  'dumbbell-hip-thrust': 'single-leg',
};

/** The exercise's own side when a set carries no limb; null for both sides. */
export function defaultLimbFor(id: string | null | undefined): Limb | null {
  return id ? DEFAULT_LIMB[id] ?? null : null;
}

/**
 * What a set's side actually was, reading an unmarked set through the
 * exercise's default: a plain bent-over dumbbell row set is single-arm, a
 * `two-arm` one is both sides (null).
 */
export function effectiveLimb(id: string | null | undefined, limb: Limb | string | null | undefined): Limb | null {
  if (limb === 'two-arm') return null;
  if (isLimb(limb)) return limb;
  return defaultLimbFor(id);
}

/** The one-sided option worth offering for a movement — empty when there is none. */
export function limbOptionsFor(
  pattern: MovementPattern | null | undefined,
  weightType: WeightType | null | undefined,
  name?: string | null,
  id?: string | null,
): Limb[] {
  if (id && DEFAULT_LIMB[id]) return ['two-arm'];
  if (id && ONLY_ONE_SIDED.has(id)) return [];
  if (id && ALSO_ONE_SIDED[id]) return [ALSO_ONE_SIDED[id]];
  if (!pattern || !weightType || !LIMB_IMPLEMENTS.includes(weightType)) return [];
  if (name) {
    const lower = name.toLowerCase();
    if (ONE_SIDED_NAMES.some(n => lower.includes(n))) return [];
  }
  if (ARM_PATTERNS.includes(pattern)) return ['single-arm'];
  if (LEG_PATTERNS.includes(pattern)) return ['single-leg'];
  return [];
}

/**
 * Implements whose logged weight is what ONE hand holds — a dumbbell row is
 * logged as the dumbbell, whether one or two of them are in use. Everything
 * else (a cable stack, a machine, a band) is logged as the whole load, which
 * one side then moves alone.
 */
const PER_HAND_IMPLEMENTS: WeightType[] = ['Dumbbell', 'Kettlebell'];

/**
 * The first time an exercise is done one side at a time, the prescription has
 * only two-sided sets to start from. What one side can move relative to both
 * is individual — the bilateral deficit (one limb at a time summed out-produces
 * both together, by roughly 5–20% in the literature) varies by lifter and lift
 * — so no constant is right; these are starting points on the SAFE side, and
 * the lifter's own single-arm sessions take over from the next workout.
 *
 *   per-hand (dumbbell, kettlebell): ×0.9 — the same dumbbell, less stable
 *     with nothing to mirror it
 *   whole load (cable, machine, band): ×0.5 — one side moves the stack alone;
 *     the bilateral deficit puts the honest figure a little above half
 */
export const PER_HAND_BORROW = 0.9;
export const SHARED_LOAD_BORROW = 0.5;

/**
 * A two-sided set's load, read as a starting point for the one-sided version.
 * Snapped DOWN to a weight that exists (dumbbells in 5s, anything else in
 * 2.5s), never below one step — a first single-arm set starts light, not at
 * nothing. Unloaded work (0) stays 0.
 */
export function oneSidedLoad(weight: number, weightType: WeightType | null | undefined): number {
  if (weight <= 0) return weight;
  const perHand = weightType != null && PER_HAND_IMPLEMENTS.includes(weightType);
  const step = perHand ? 5 : 2.5;
  const raw = weight * (perHand ? PER_HAND_BORROW : SHARED_LOAD_BORROW);
  return Math.max(step, Math.floor(raw / step + 1e-9) * step);
}

// ── Muscle emphasis shifts ───────────────────────────────────────────────────
// Deltas to a muscle's fractional set weight (1 = primary, 0.5 = secondary).
// Rules of the table, so it stays a *shift* and never a reclassification:
//
//   • The primary muscle is never touched. A close-grip bench is still a chest
//     press; the lifter chose the exercise for its prime mover.
//   • A secondary can climb to at most SHIFT_CAP (0.75 — "nearly direct") and
//     fall to 0 (dropped). Weight 1 stays the unique marker of the primary,
//     which the coach planner and the unmapped-exercise check rely on.
//   • A muscle the base classification doesn't list can be added (deficit
//     deadlift → quads) and enters at its delta.
//
// Grounding, briefly: narrowing a press grip shifts load from pec to triceps
// (and widening does the reverse); supinating or narrowing a pull lets the
// biceps and lats contribute more while a wide pronated grip isolates the
// upper back / lats and takes the biceps out; a hammer (neutral) curl is a
// brachioradialis exercise; a double-overhand pull is grip-limited; a deficit
// pull starts from more knee flexion with a longer lever on the lower back.

interface Shift { muscle: MuscleGroup; delta: number }

const SHIFT_CAP = 0.75;

const GRIP_SHIFTS: Partial<Record<MovementPattern, Partial<Record<Grip, Shift[]>>>> = {
  'Horizontal Press': {
    close:   [{ muscle: 'Triceps', delta: +0.25 }],
    neutral: [{ muscle: 'Triceps', delta: +0.25 }],
    wide:    [{ muscle: 'Triceps', delta: -0.25 }],
  },
  'Vertical Press': {
    close:   [{ muscle: 'Triceps', delta: +0.25 }],
    neutral: [{ muscle: 'Triceps', delta: +0.25 }],
    wide:    [{ muscle: 'Triceps', delta: -0.25 }],
  },
  Row: {
    underhand: [{ muscle: 'Lats', delta: +0.25 }, { muscle: 'Biceps', delta: +0.25 }],
    close:     [{ muscle: 'Lats', delta: +0.25 }],
    neutral:   [{ muscle: 'Lats', delta: +0.25 }],
    wide:      [{ muscle: 'Lats', delta: -0.25 }, { muscle: 'Delts', delta: +0.25 }],
  },
  'Pull Down': {
    wide:      [{ muscle: 'Biceps', delta: -0.25 }],
    close:     [{ muscle: 'Biceps', delta: +0.25 }],
    neutral:   [{ muscle: 'Biceps', delta: +0.25 }],
    underhand: [{ muscle: 'Biceps', delta: +0.25 }],
  },
  'Pull Up': {
    wide:      [{ muscle: 'Biceps', delta: -0.25 }],
    close:     [{ muscle: 'Biceps', delta: +0.25 }],
    neutral:   [{ muscle: 'Biceps', delta: +0.25 }],
    underhand: [{ muscle: 'Biceps', delta: +0.25 }],
  },
  Curl: {
    neutral:  [{ muscle: 'Forearms', delta: +0.5 }],
    overhand: [{ muscle: 'Forearms', delta: +0.5 }],
  },
  'Hip Hinge': {
    overhand: [{ muscle: 'Forearms', delta: +0.5 }],
  },
  Shrug: {
    wide: [{ muscle: 'Upper Back', delta: +0.25 }],
  },
};

const TECHNIQUE_SHIFTS: Partial<Record<MovementPattern, Partial<Record<SetTechnique, Shift[]>>>> = {
  'Hip Hinge': {
    deficit: [{ muscle: 'Quads', delta: +0.5 }, { muscle: 'Lower Back', delta: +0.25 }],
  },
  Lunge: {
    deficit: [{ muscle: 'Glutes', delta: +0.25 }],
  },
};

// Pressing or rowing one side at a time asks the trunk to stop the body
// twisting toward the loaded side — unilateral dumbbell pressing measurably
// raises oblique activity over the bilateral press — so the obliques join in
// at a quarter set. A one-arm swing asks the same of it (the only hinge that
// offers one arm). The prime mover is unchanged and nothing else moves.
const LIMB_SHIFTS: Partial<Record<MovementPattern, Partial<Record<Limb, Shift[]>>>> = {
  'Horizontal Press': { 'single-arm': [{ muscle: 'Obliques', delta: +0.25 }] },
  'Vertical Press':   { 'single-arm': [{ muscle: 'Obliques', delta: +0.25 }] },
  Row:                { 'single-arm': [{ muscle: 'Obliques', delta: +0.25 }] },
  'Hip Hinge':        { 'single-arm': [{ muscle: 'Obliques', delta: +0.25 }] },
};

export interface Involvement { muscle: MuscleGroup; weight: number }

/**
 * Apply a variation's emphasis shift to an exercise's base muscle
 * involvement. Pure: the base array is never mutated, and with no applicable
 * shift the result is the base as given (same order, same weights).
 */
export function adjustInvolvement<T extends Involvement>(
  base: T[],
  pattern: MovementPattern | null | undefined,
  variation: SetVariation | null | undefined,
): Involvement[] {
  if (!pattern || !variation) return base;
  const shifts: Shift[] = [
    ...(variation.grip ? GRIP_SHIFTS[pattern]?.[variation.grip] ?? [] : []),
    ...(variation.technique ? TECHNIQUE_SHIFTS[pattern]?.[variation.technique] ?? [] : []),
    ...(variation.limb ? LIMB_SHIFTS[pattern]?.[variation.limb] ?? [] : []),
  ];
  if (shifts.length === 0) return base;

  const primary = base.find(m => m.weight === 1)?.muscle ?? null;
  const out: Involvement[] = base.map(m => ({ muscle: m.muscle, weight: m.weight }));
  for (const { muscle, delta } of shifts) {
    if (muscle === primary) continue; // the prime mover is what the exercise IS
    const existing = out.find(m => m.muscle === muscle);
    if (existing) {
      existing.weight = Math.min(SHIFT_CAP, Math.max(0, existing.weight + delta));
    } else if (delta > 0) {
      out.push({ muscle, weight: Math.min(SHIFT_CAP, delta) });
    }
  }
  return out.filter(m => m.weight > 0);
}
