// Training-journey domain model — the planning layer above individual workouts.
//
// Two levels, deliberately not more:
//   TrainingPlan  — a "goal era" (Muscle Growth, Strength, …). Owns a sequence
//                   of blocks. One plan is active at a time; history is
//                   unlimited. A goal transition completes the old plan and
//                   starts a new one.
//   TrainingBlock — a mesocycle: a start date, one phase tag per week, the
//                   program designed for it, and (once finished) its
//                   retrospective. Blocks are the unit of planning, review and
//                   comparison.
//
// Phases are week *tags inside a block*, not separate entities: the coach
// reasons in phases (accumulation → intensification → deload) while the user
// keeps thinking in weeks, and one array bridges both mental models. Annual
// planning, peaking blocks, rehab and return-to-training all reduce to
// "another block with a different focus and phase layout" — no new objects.
//
// Everything here is types + pure date/validation math. Persistence lives in
// planStore.ts; generation in planner.ts; review in retrospective.ts.

import type { MuscleGroup } from './taxonomy';
import type { WorkoutDay } from './program';
import { startOfWeek, addWeeks, toLocalDateValue } from './program';

// ── Goals ─────────────────────────────────────────────────────────────────────

export type Goal = 'hypertrophy' | 'strength' | 'fat-loss' | 'athletic' | 'general' | 'sport-support';

// The goals offered in the wizard. 'athletic' was "Athletic Performance" and was
// taken out because it built the same plans as General Fitness. It is back as
// Functional Strength now that it has plans of its own (planTemplates.ts): the
// id stays, because stored plans and every client already know it.
export const GOALS: { id: Goal; label: string; blurb: string }[] = [
  { id: 'hypertrophy',   label: 'Muscle Growth',        blurb: 'Build size with high-quality volume and double progression' },
  { id: 'strength',      label: 'Strength',             blurb: 'Move more weight on the big lifts — lower reps, longer rests' },
  { id: 'athletic',      label: 'Functional Strength',  blurb: 'Strong in every direction: one side at a time, sideways, turning and carrying' },
  { id: 'fat-loss',      label: 'Fat Loss',             blurb: 'Hold onto muscle while dieting — training defends what you built' },
  { id: 'sport-support', label: 'Support Another Sport', blurb: 'Lifting that makes you better at your sport — without stealing its recovery' },
  { id: 'general',       label: 'General Fitness',      blurb: 'Balanced full-body training you can sustain for years' },
];

export function goalLabel(goal: Goal): string {
  return GOALS.find(g => g.id === goal)?.label ?? goal;
}

/**
 * What a program is for: building muscle and strength, or supporting something
 * else. Two programs that run side by side can't both be the same kind: two
 * building programs spend the same recovery twice.
 */
export type ProgramKind = 'building' | 'supporting';

export function programKind(goal: Goal): ProgramKind {
  return goal === 'athletic' || goal === 'sport-support' ? 'supporting' : 'building';
}

// ── Training profile (the athlete, not the plan) ──────────────────────────────
// Everything the coach needs to know about *the person* to design a safe,
// appropriate plan — collected once at onboarding, pre-filled on every replan,
// and refined from logged data over time. Split into the tiers the request
// laid out: hard constraints that directly gate exercise selection, and
// calibration inputs that tune volume, loading and movement choice.

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export const EXPERIENCE_LEVELS: { id: ExperienceLevel; label: string }[] = [
  { id: 'beginner',     label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced',     label: 'Advanced' },
];

export function experienceLabel(x: ExperienceLevel): string {
  return EXPERIENCE_LEVELS.find(e => e.id === x)?.label ?? x;
}

// The wizard's one experience question, asked about the goal being planned: years
// of powerlifting say little about single-leg work, jumps and carries. The time
// bands sit close to the ones the log is judged by (inferExperience).
export interface ExperienceQuestion {
  title: string;
  subtitle: string;
  blurbs: Record<ExperienceLevel, string>;
}

// The two goals that are about functional movement rather than lifting itself
const FUNCTIONAL_GOALS: Goal[] = ['athletic', 'sport-support'];

const FUNCTIONAL_BLURBS: ExperienceQuestion['blurbs'] = {
  beginner: 'Less than 6 months of regular functional work, or back after a long break',
  intermediate: 'About 6 months to 2 years of regular functional work',
  advanced: 'More than 2 years of regular functional work',
};

const ANY_LIFTING_QUESTION: ExperienceQuestion = {
  title: 'How long have you been lifting weights?',
  subtitle: 'Any style counts, as long as it was regular.',
  blurbs: {
    beginner: 'Less than 6 months of regular lifting, or back after a long break',
    intermediate: 'About 6 months to 2 years of regular lifting',
    advanced: 'More than 2 years of regular lifting',
  },
};

export const EXPERIENCE_QUESTIONS: Record<Goal, ExperienceQuestion> = {
  strength: {
    title: 'How long have you trained for strength?',
    subtitle: 'Heavy sets of 1 to 6 reps on lifts like the squat, bench press and deadlift. Powerlifting counts. Bodybuilding and general gym work don’t.',
    blurbs: {
      beginner: 'Less than 6 months of regular heavy lifting, or back after a long break',
      intermediate: 'About 6 months to 2 years of regular heavy lifting',
      advanced: 'More than 2 years of regular heavy lifting, and new weight comes slowly',
    },
  },
  hypertrophy: {
    title: 'How long have you trained to build muscle?',
    subtitle: 'Sets of about 6 to 15 reps taken close to failure, for every muscle. Bodybuilding counts.',
    blurbs: {
      beginner: 'Less than 6 months of regular training, or back after a long break',
      intermediate: 'About 6 months to 2 years of regular training',
      advanced: 'More than 2 years of regular training, and new muscle comes slowly',
    },
  },
  'sport-support': {
    title: 'How long have you done strength work for your sport?',
    subtitle: 'Functional strength: single-leg lifts, jumps, carries and core work. Time in the sport itself doesn’t count, and neither does powerlifting or bodybuilding.',
    blurbs: FUNCTIONAL_BLURBS,
  },
  athletic: {
    title: 'How long have you done functional training?',
    subtitle: 'Single-leg lifts, kettlebells, carries, and sideways or turning work. Powerlifting and bodybuilding don’t count.',
    blurbs: FUNCTIONAL_BLURBS,
  },
  'fat-loss': ANY_LIFTING_QUESTION,
  general: ANY_LIFTING_QUESTION,
};

export type EquipmentAccess = 'full-gym' | 'home-rack' | 'dumbbells-only' | 'minimal';

export const EQUIPMENT_ACCESS: { id: EquipmentAccess; label: string; blurb: string }[] = [
  { id: 'full-gym',       label: 'Full gym',        blurb: 'Barbells, machines, cables, dumbbells — the works' },
  { id: 'home-rack',      label: 'Home gym',        blurb: 'A rack, barbell and some plates; maybe a few dumbbells' },
  { id: 'dumbbells-only', label: 'Dumbbells only',  blurb: 'A pair (or a set) of dumbbells and a bench' },
  { id: 'minimal',        label: 'Minimal / bands', blurb: 'Bodyweight, bands, the odd dumbbell — travel or home light' },
];

// ── Sport context (the 'sport-support' goal) ──────────────────────────────────
// When lifting exists to serve another sport, the sport itself becomes a hard
// constraint: it sets the volume ceiling, the movement emphases and the
// periodization (which runs off a race date, not a generic build-to-peak arc).
// The vocabulary lives here with the rest of the athlete model; the
// research-backed prescriptions keyed off it live in sports.ts.

export type SportId = 'triathlon' | 'running';

/**
 * Format within the sport — a sprint tri and an Ironman are different jobs, and
 * so are a 5k and a marathon. Ids are sport-prefixed because "half" means two
 * different distances depending on the sport.
 */
export type SportEvent =
  | 'tri-sprint' | 'tri-olympic' | 'tri-half' | 'tri-full'
  | 'run-5k' | 'run-10k' | 'run-half' | 'run-full';

/**
 * How close the A race is. Deliberately coarse: the app has no exact race-date
 * input yet, so the plan shifts the build-to-maintain ratio rather than
 * pretending to know which week the start line falls in.
 */
export type RaceProximity = 'none' | 'soon' | 'mid' | 'far';

export const RACE_PROXIMITY: { id: RaceProximity; label: string; blurb: string }[] = [
  { id: 'none', label: 'No date yet',    blurb: 'Base training — the best window for heavier strength work' },
  { id: 'soon', label: 'Within 8 weeks', blurb: 'Race-specific: strength holds, volume comes down, the block ends easy' },
  { id: 'mid',  label: '3–4 months',     blurb: 'Build first, then hold while your sport takes priority' },
  { id: 'far',  label: '5–6 months',     blurb: 'Plenty of runway — this block is all build' },
];

export function proximityLabel(p: RaceProximity): string {
  return RACE_PROXIMITY.find(x => x.id === p)?.label ?? p;
}

/** Self-reported weekly hours of the sport itself — the interference input. */
export type EnduranceLoad = 'low' | 'moderate' | 'high' | 'very-high';

export type Discipline = 'swim' | 'bike' | 'run' | 'even';

export const ENDURANCE_LOADS: { id: EnduranceLoad; label: string; blurb: string; hours: number }[] = [
  { id: 'low',       label: 'Under 4 hours', blurb: 'Low interference — room for 2–3 lifting days and heavier loading', hours: 3 },
  { id: 'moderate',  label: '4–7 hours',     blurb: 'Moderate — two lifting days at a controlled dose is the sweet spot', hours: 5.5 },
  { id: 'high',      label: '8–11 hours',    blurb: 'High — lifting caps at two short sessions and stops growing', hours: 9.5 },
  { id: 'very-high', label: '12+ hours',     blurb: 'Very high — minimum effective dose purely to hold what you have', hours: 13 },
];

export function enduranceHours(load: EnduranceLoad): number {
  return ENDURANCE_LOADS.find(l => l.id === load)?.hours ?? 5.5;
}

export const DISCIPLINES: { id: Discipline; label: string; blurb: string }[] = [
  { id: 'swim', label: 'Swim', blurb: 'Biases toward lat/upper-back pulling strength and posterior-shoulder balance' },
  { id: 'bike', label: 'Bike', blurb: 'Biases toward hip-extension force — heavier squat/hinge and single-leg work' },
  { id: 'run',  label: 'Run',  blurb: 'Biases toward tendon stiffness, pelvic stability and eccentric control' },
  { id: 'even', label: 'Fairly even', blurb: 'Balanced template — no discipline gets extra slots' },
];

export interface SportContext {
  sport: SportId;
  event: SportEvent;
  proximity: RaceProximity;
  load: EnduranceLoad;
  /** triathlon only — which discipline to bias toward; 'even' for single sports */
  weakLink: Discipline;
  /** recurring sport niggles, as ids from sports.ts NIGGLES */
  niggles: string[];
}

export function defaultSportContext(): SportContext {
  return {
    sport: 'triathlon',
    event: 'tri-olympic',
    proximity: 'none',
    load: 'moderate',
    weakLink: 'even',
    niggles: [],
  };
}

export interface TrainingProfile {
  // ── Tier 1: hard constraints (gate exercise selection) ──
  /** free-text injuries / limitations, parsed conservatively by the planner */
  injuries: string;
  equipment: EquipmentAccess;
  daysPerWeek: number;
  // ── Tier 2: calibration ──
  /** the main program's latest answer, and the level for a goal nobody asked about. Read a level through experienceFor() */
  experience: ExperienceLevel;
  /** the answer for each goal the athlete has planned */
  experienceByGoal?: Partial<Record<Goal, ExperienceLevel>>;
  /** @deprecated no longer asked and never read; kept so stored profiles lose nothing */
  trainingAgeMonths?: number;
  /** weak points / muscles to bias volume toward */
  priorityMuscles: MuscleGroup[];
  /**
   * Structured injury areas picked in the wizard (knee, shoulder, lower-back,
   * …) — the hard-constraint path the planner can act on without parsing
   * prose. The free-text `injuries` is a supplement, parsed conservatively.
   */
  injuryAreas?: InjuryArea[];
  /** a beginner who already knows the barbell lifts; opens up the barbell plans */
  barbell?: boolean;
  /** how long a workout may take, in minutes; absent = never asked */
  sessionMinutes?: number;
  /** present once the athlete has planned a 'sport-support' block */
  sport?: SportContext;
  updatedAt: number;
}

export type InjuryArea = 'knee' | 'shoulder' | 'lower-back' | 'hip' | 'elbow' | 'wrist';

export const INJURY_AREAS: { id: InjuryArea; label: string; blurb: string }[] = [
  { id: 'knee',       label: 'Knee',       blurb: 'No squats, lunges or leg extensions; pressing and hinging carry the legs' },
  { id: 'shoulder',   label: 'Shoulder',   blurb: 'No overhead pressing or dips; horizontal pressing and raises stay' },
  { id: 'lower-back', label: 'Lower back', blurb: 'No barbell hinges or squats; supported machine work covers the posterior chain' },
  { id: 'hip',        label: 'Hip',        blurb: 'No deep lunging or heavy hinging; machines and hip thrusts carry it' },
  { id: 'elbow',      label: 'Elbow',      blurb: 'No skull-crushers or dips; cable pressdowns and neutral-grip pulls stay' },
  { id: 'wrist',      label: 'Wrist',      blurb: 'No barbell pressing or wrist curls; neutral-grip and machine work instead' },
];

export function defaultTrainingProfile(): TrainingProfile {
  return {
    injuries: '',
    equipment: 'full-gym',
    daysPerWeek: 3,
    experience: 'beginner',
    priorityMuscles: [],
    updatedAt: 0,
  };
}

/** The level to train someone at for a goal; the latest answer when that goal was never asked about. */
export function experienceFor(profile: TrainingProfile, goal: Goal | null): ExperienceLevel {
  return (goal && profile.experienceByGoal?.[goal]) || profile.experience;
}

/**
 * Every goal's answer. A profile saved before the question was asked per goal
 * holds one answer. It belongs to the goals being trained for (`goals`: the main
 * program's and that of one beside it), and to General Fitness, whose question
 * is still worded the way that one was.
 */
export function experienceAnswers(
  profile: TrainingProfile | null, goals: Goal[],
): Partial<Record<Goal, ExperienceLevel>> {
  return profile?.experienceByGoal
    ?? (profile ? Object.fromEntries(['general', ...goals].map(g => [g, profile.experience])) : {});
}

/** Their best answer among the goals that are about lifting itself; undefined when none was asked. */
export function liftingExperience(answers: Partial<Record<Goal, ExperienceLevel>>): ExperienceLevel | undefined {
  const levels = (Object.keys(answers) as Goal[]).filter(g => !FUNCTIONAL_GOALS.includes(g)).map(g => answers[g]);
  return (['advanced', 'intermediate', 'beginner'] as const).find(x => levels.includes(x));
}

// ── Phases ────────────────────────────────────────────────────────────────────

export type PhaseKind =
  | 'intro' | 'recovery' | 'accumulation' | 'intensification' | 'peak' | 'deload'
  | 'maintenance' | 'race-week';

export const PHASE_INFO: Record<PhaseKind, { label: string; blurb: string }> = {
  intro:           { label: 'Intro',      blurb: 'Learn the movements at easy loads — this week is practice, not a test' },
  recovery:        { label: 'Recovery',   blurb: 'Easy re-entry week — lighter loads, groove the movements' },
  accumulation:    { label: 'Build',      blurb: 'Add reps and sets — accumulate productive volume' },
  intensification: { label: 'Push',       blurb: 'Loads climb, effort climbs — chase the top of every rep range' },
  peak:            { label: 'Peak',       blurb: 'Heaviest work of the block — low reps, full recovery between sets' },
  deload:          { label: 'Deload',     blurb: 'Planned easy week — ~10% lighter so you rebound stronger' },
  maintenance:     { label: 'Maintain',   blurb: 'Loads held, volume trimmed — your sport takes priority this week' },
  // Kept for blocks stored by a build that emitted it. The planner no longer
  // does: without an exact race date it cannot know which week the start line
  // falls in, and labelling the wrong week "race week" is worse than silence.
  'race-week':     { label: 'Race week',  blurb: 'One short session early in the week, then nothing. Show up fresh' },
};

/** Weeks where the plan deliberately backs off rather than trying to build. */
export function isEasyPhase(phase: PhaseKind | null): boolean {
  return phase === 'deload' || phase === 'recovery' || phase === 'race-week'
    || phase === 'intro';
}

/** Opening weeks that ease an athlete into a block rather than training them hard. */
export function isOpenerPhase(phase: PhaseKind): boolean {
  return phase === 'intro' || phase === 'recovery';
}

// ── Domain objects ────────────────────────────────────────────────────────────

export interface TrainingBlock {
  id: string;                    // immutable guid
  /** the automatic name ("Block 2 · Strength"); show blockTitle() */
  name: string;
  /** what the athlete called it, if anything ('' = they cleared it) */
  title?: string;
  /** the title's own clock: it merges on its own (worker/planMerge.ts) */
  titleAt?: number;
  focus: Goal;                   // usually the plan's goal; peaking/rehab blocks may differ
  startDate: string;             // yyyy-mm-dd, local
  /** one phase per week; empty for open-ended (migrated legacy) blocks */
  phases: PhaseKind[];
  /** migrated pre-journey training — no scheduled end, no deload planning */
  openEnded?: boolean;
  /** the program as designed at activation (the live copy is liftlog_program) */
  program: WorkoutDay[];
  /** high-level coaching intent, in plain language */
  intent: string;
  /** progression philosophy for the block */
  progression: string;
  /** pending = approved but not started; its workouts install on the start date */
  status: 'pending' | 'active' | 'completed';
  activatedAt: number;
  completedAt?: number;
  /**
   * How the block ended: closed automatically because another block was
   * activated over it, or wrapped up by the user. Only an 'activation' close
   * may be undone by "finish the week on the previous workouts".
   */
  completedBy?: 'activation' | 'user';
  /** the block this one replaced when it was activated (for the undo path) */
  replacedBlockId?: string;
  /** the LIVE program at activation time — what the undo path restores (it may
   *  carry edits the replaced block's own snapshot does not) */
  replacedProgram?: WorkoutDay[];
  /** the experience level the block was planned at (sets its volume band) */
  experience?: ExperienceLevel;
  /** the published plan it was built from (planTemplates.ts) */
  templateId?: string;
  retrospective?: BlockRetrospective;
  /**
   * The user's answers to the in-block coach's set adjustments, keyed by
   * `${dayId}:${exerciseId}:${kind}`. Accepted ones keep applying; declined ones
   * stop being proposed for the rest of the block. The stored program itself is
   * never mutated — this is the overlay's memory, synced with the journey.
   */
  coachDecisions?: CoachDecision[];
}

/** The athlete's own name for a block, or its automatic one. */
export const blockTitle = (block: Pick<TrainingBlock, 'name' | 'title'>): string => block.title || block.name;

export interface CoachDecision {
  key: string;
  accepted: boolean;
  at: number;
}

export interface TrainingPlan {
  id: string;
  goal: Goal;
  goalNotes?: string;            // the user's open-ended guidance, kept verbatim
  origin: 'planned' | 'migrated';
  status: 'active' | 'completed';
  createdAt: number;
  completedAt?: number;
  blocks: TrainingBlock[];       // oldest first
}

// ── Retrospective (stored on a completed block) ──────────────────────────────

export interface ExerciseOutcome {
  exerciseId: string;
  name: string;
  startE1rm: number;
  endE1rm: number;
  /** e1RM change across the block (total-rep change for bodyweight work) */
  changePct: number;
  sessions: number;
  /** multi-signal verdict (progress.ts); absent on retros stored by old builds */
  status?: 'progressing' | 'steady' | 'stalled' | 'declining';
  volumeChangePct?: number | null;
  /** PR events (weight + rep) inside the block */
  prCount?: number;
}

export interface MuscleOutcome {
  muscle: MuscleGroup;
  weeklySets: number;
  status: 'low' | 'optimal' | 'high';
}

export interface BlockRetrospective {
  blockId: string;
  from: number;
  to: number;
  sessionsCompleted: number;
  /** null for open-ended blocks (no planned schedule to compare against) */
  sessionsPlanned: number | null;
  adherencePct: number | null;
  avgSessionMinutes: number | null;
  /** per-exercise e1RM change across the block, best first */
  strength: ExerciseOutcome[];
  muscles: MuscleOutcome[];
  /** coach-voice paragraphs, ready to render */
  summary: string[];
  /** signals the next planning cycle consumes */
  carryover: {
    keepExerciseIds: string[];    // progressing — earned their spot
    reviewExerciseIds: string[];  // plateaued/declining — rotation candidates
    underMuscles: MuscleGroup[];
    overMuscles: MuscleGroup[];
  };
}

// ── Date math ─────────────────────────────────────────────────────────────────
// Week boundaries snap to Monday, matching program.ts week numbering, and use
// whole-day rounding so DST's 23/25-hour days can't drift a boundary.

const DAY_MS = 86_400_000;

// Parse yyyy-mm-dd as local time (UTC parsing would shift the week boundary
// for anyone west of Greenwich).
export function parsePlanDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  const valid = d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
  return valid ? d : null;
}

export function toPlanDate(d: Date): string {
  return toLocalDateValue(d);
}

/** Monday 00:00 of the week containing `date` — one definition, in program.ts. */
export function mondayOf(date: Date): Date {
  return new Date(startOfWeek(date));
}

/** The Monday starting the block's first week. */
export function blockAnchor(block: Pick<TrainingBlock, 'startDate'>): Date {
  return mondayOf(parsePlanDate(block.startDate) ?? new Date());
}

/** yyyy-mm-dd of the next Monday (default start for a new block). */
export function nextMonday(now = new Date()): string {
  const monday = mondayOf(now);
  monday.setDate(monday.getDate() + 7);
  return toPlanDate(monday);
}

/**
 * 0-based week index of `now` within the block. Negative before the block
 * starts; for scheduled blocks an index >= phases.length means it has ended.
 */
export function blockWeekIndex(block: TrainingBlock, now = Date.now()): number {
  const anchor = blockAnchor(block).getTime();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - anchor) / DAY_MS);
  return Math.floor(days / 7);
}

export function blockLengthWeeks(block: TrainingBlock): number | null {
  return block.openEnded ? null : block.phases.length;
}

export function blockEnded(block: TrainingBlock, now = Date.now()): boolean {
  if (block.openEnded) return false;
  return blockWeekIndex(block, now) >= block.phases.length;
}

/** Exclusive end timestamp of a scheduled block (start of the week after). */
export function blockEndTs(block: TrainingBlock): number | null {
  if (block.openEnded) return null;
  // Calendar weeks, not n × 7 × 24 h — a DST change inside the block would
  // otherwise put the boundary an hour off the Monday midnight it means.
  return addWeeks(blockAnchor(block).getTime(), block.phases.length);
}

/**
 * When a newly planned block should start by default: the Monday after the
 * running block's last week, so planning ahead never cuts it short. With
 * nothing scheduled to finish first (no block, an open-ended one, or one that
 * is already over) that is simply next Monday.
 */
export function nextBlockStart(running: TrainingBlock | null, now = Date.now()): string {
  const soonest = nextMonday(new Date(now));
  const end = running ? blockEndTs(running) : null;
  return end != null && end > parsePlanDate(soonest)!.getTime() ? toPlanDate(new Date(end)) : soonest;
}

/**
 * How many weeks of the running block a new one starting on `startDate` would
 * cut off. 0 = the running block gets to finish.
 */
export function weeksCutShort(running: TrainingBlock | null, startDate: string, now = Date.now()): number {
  if (!running || running.openEnded || blockEnded(running, now)) return 0;
  const from = Math.max(0, blockWeekIndex(running, blockAnchor({ startDate }).getTime()));
  return Math.max(0, running.phases.length - from);
}

/** How long after a block ends an easy re-entry week still makes sense. */
const RECOVERY_WINDOW_MS = 21 * DAY_MS;

/**
 * Should a block starting on `startDate` open with a recovery week? Only when
 * it follows a block that will have ENDED by then: a replan that cuts into the
 * running block is a continuation, not a return from a break. And never after
 * a block that closes on its deload — two easy weeks back to back, each backing
 * off from the last, is 20% off by the time training resumes.
 */
export function opensWithRecovery(
  running: TrainingBlock | null,
  lastCompleted: TrainingBlock | null,
  /** end of the training the latest retrospective covers */
  lastReviewedTo: number | null,
  startDate: string,
  now = Date.now(),
): boolean {
  if (running && !running.openEnded) {
    const gap = blockAnchor({ startDate }).getTime() - blockEndTs(running)!;
    return gap >= 0 && gap < RECOVERY_WINDOW_MS && running.phases.at(-1) !== 'deload';
  }
  const previous = running ?? lastCompleted;
  return lastReviewedTo != null && now - lastReviewedTo < RECOVERY_WINDOW_MS && previous?.phases.at(-1) !== 'deload';
}

/** Answers "which planned phase governed this moment?" for any timestamp. */
export type PhaseResolver = (ts: number) => PhaseKind | null;

/**
 * The phase in force at `ts` inside one block, or null when `ts` falls outside
 * it. Open-ended (migrated) blocks are perpetual accumulation.
 */
export function blockPhaseAt(block: TrainingBlock, ts: number): PhaseKind | null {
  if (block.status === 'pending') return null;
  const start = blockAnchor(block).getTime();
  if (ts < start) return null;
  if (block.openEnded) {
    return block.completedAt != null && ts > block.completedAt ? null : 'accumulation';
  }
  const week = blockWeekIndex(block, ts);
  return week >= 0 && week < block.phases.length ? block.phases[week] : null;
}

/**
 * Which block a moment falls in, over a whole journey. The newest block
 * containing `ts` wins (one started mid-week over the one it replaced).
 */
export function blockResolverFor(plans: TrainingPlan[]): (ts: number) => TrainingBlock | null {
  const blocks = plans.flatMap(p => p.blocks)
    .filter(b => b.status !== 'pending')
    .sort((a, b) => blockAnchor(b).getTime() - blockAnchor(a).getTime());
  return (ts: number) => blocks.find(b => blockPhaseAt(b, ts) != null) ?? null;
}

/**
 * A resolver over a whole journey: which phase was planned for the week a
 * session was logged in. This is how the progress engine knows that a session
 * in a deload, recovery or intro week was deliberately lighter — and must not
 * be read as the lifter getting weaker.
 */
export function phaseResolverFor(plans: TrainingPlan[]): PhaseResolver {
  const blockOf = blockResolverFor(plans);
  return (ts: number) => {
    const block = blockOf(ts);
    return block && blockPhaseAt(block, ts);
  };
}

/** A resolver scoped to one block — what a retrospective reviews itself with. */
export function blockPhaseResolver(block: TrainingBlock): PhaseResolver {
  return (ts: number) => blockPhaseAt(block, ts);
}

/**
 * The phase governing this week's training, or null when the block hasn't
 * started / has ended. Open-ended blocks are perpetual accumulation — the
 * reactive engines (stall-triggered deloads) carry the load there.
 */
export function currentPhase(block: TrainingBlock, now = Date.now()): PhaseKind | null {
  const week = blockWeekIndex(block, now);
  if (week < 0) return null;
  if (block.openEnded) return 'accumulation';
  return week < block.phases.length ? block.phases[week] : null;
}

// ── Phase-layout validation ───────────────────────────────────────────────────
// Guardrails from the deload-planning rules: a recovery week may only open a
// block (after a completed prior block), and a deload has to be *earned* —
// at least three productive weeks of training before it, and nothing after it.

export const MIN_PRODUCTIVE_WEEKS_BEFORE_DELOAD = 3;
export const MAX_BLOCK_WEEKS = 12;
export const MAX_OPENER_WEEKS = 2;
/**
 * Easy weeks a block may close on. One is the classic deload. Two is a race
 * taper: strength survives a fortnight of reduced volume comfortably, so the
 * second quiet week costs almost nothing and buys fresh legs for the start
 * line. Three would be detraining.
 */
export const MAX_TAPER_WEEKS = 2;

export function productiveWeeks(phases: PhaseKind[]): number {
  return phases.filter(p => !isEasyPhase(p)).length;
}

/** Returns a plain-language problem, or null when the layout is sound. */
export function validatePhases(phases: PhaseKind[]): string | null {
  if (phases.length === 0) return 'A block needs at least one week.';
  if (phases.length > MAX_BLOCK_WEEKS) {
    return `Blocks longer than ${MAX_BLOCK_WEEKS} weeks outrun any plan — split this into two blocks.`;
  }
  // Openers (intro, recovery) only make sense at the front of a block, and they
  // have to be contiguous — an easy week in the middle is just a lost week.
  const firstHard = phases.findIndex(p => !isOpenerPhase(p));
  if (firstHard === -1) {
    return 'A block needs at least one week of real training.';
  }
  if (phases.slice(firstHard).some(isOpenerPhase)) {
    return 'Intro and recovery weeks only make sense at the start of a block, before the training proper.';
  }
  if (firstHard > MAX_OPENER_WEEKS) {
    return `More than ${MAX_OPENER_WEEKS} easy opening weeks stops being an introduction and starts being the block.`;
  }

  // A race week closes the block and there is only ever one — everything after
  // the start line belongs to the next block.
  const raceWeeks = phases.filter(p => p === 'race-week').length;
  if (raceWeeks > 1) return 'One race week per block — a second race needs its own block.';
  if (raceWeeks === 1 && phases[phases.length - 1] !== 'race-week') {
    return 'Race week is the last week of the block — nothing gets programmed past the start line.';
  }

  const deloads = phases.filter(p => p === 'deload').length;
  if (deloads > MAX_TAPER_WEEKS) {
    return `More than ${MAX_TAPER_WEEKS} easy weeks in a row stops being a taper and starts being detraining.`;
  }
  if (deloads > 0) {
    const at = phases.indexOf('deload');
    // Deload weeks are contiguous and close the block — a hard week sandwiched
    // between two easy ones wastes all three. The one exception is a race week
    // after them, which is easier still.
    const tail = phases.slice(at);
    const raceTail = raceWeeks === 1 && tail[tail.length - 1] === 'race-week';
    const shouldBeDeload = raceTail ? tail.slice(0, -1) : tail;
    if (!shouldBeDeload.every(p => p === 'deload')) {
      return 'Deload weeks close the block — training on tired legs after an easy week wastes both.';
    }
    if (productiveWeeks(phases.slice(0, at)) < MIN_PRODUCTIVE_WEEKS_BEFORE_DELOAD) {
      return `A deload needs at least ${MIN_PRODUCTIVE_WEEKS_BEFORE_DELOAD} productive weeks before it — there's no fatigue to shed yet.`;
    }
  }
  return null;
}

export function generatePlanId(): string {
  return crypto.randomUUID();
}
