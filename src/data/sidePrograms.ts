// Programs that run beside the main one: a couple of mobility days next to a
// strength block, say.
//
// The main program keeps every rule it had: liftlog_program is still the active
// block's program, and starting a block still replaces it. A side program is a
// separate record on the journey document, so nothing that happens to a block
// can touch it. It has no weeks, phases or review. It runs until it is stopped.
//
// What makes the two tell apart everywhere is the day id. A side day's id is
// the moment it was created (epoch ms), so it is unique across devices, never
// reused, and `isSideDay(dayId)` works on any logged session without a lookup,
// even years after the day itself is gone.
//
// One runs beside the main program at a time. That is a rule of the screens and of
// startSideProgram, not of the data: two devices that each start one offline end
// up with two, and both are kept.
//
// Nothing here is ever deleted. A stopped or removed program keeps its days, and
// a removed day leaves its name behind, so history can always say what a
// workout was.
//
// How to plug a designed plan in: docs/side-programs.md.

import { getPlanState, savePlanState } from './planDoc';
import { programKind } from './plan';
import type { EquipmentAccess, Goal, ProgramKind } from './plan';
import type { WorkoutDay } from './program';
import { canonicalizeProgram, getDeletedExerciseIds } from './programStore';

export interface SideProgram {
  /** immutable guid — what sync merges by */
  id: string;
  name: string;
  /** what its exercises are dosed and judged for */
  goal: Goal;
  days: WorkoutDay[];
  /**
   * Easy work, such as mobility: its sets are left out of weekly muscle volume,
   * so the coach never trims lifting sets to make room for them.
   */
  light?: boolean;
  /** 'removed' is hidden from every list but kept for history */
  status: 'active' | 'stopped' | 'removed';
  /** the published plan it was built from (planTemplates.ts) */
  templateId?: string;
  /** what the athlete said they have for it; absent on a program built by hand */
  equipment?: EquipmentAccess;
  /** days taken out of the program, kept so their workouts still have a name */
  pastDays?: Array<{ id: number; label: string }>;
  createdAt: number;
  updatedAt: number;
}

// ── Day ids ───────────────────────────────────────────────────────────────────

/** Main program days count up from 1 and one-off workouts are negative, so nothing else reaches this. */
const SIDE_DAY_MIN = 1_000_000_000_000;

/** Is this a day of a program running beside the main one? */
export const isSideDay = (dayId: number): boolean => dayId >= SIDE_DAY_MIN;

function nextDayId(programs: SideProgram[], now: number): number {
  const used = programs.flatMap(p => [...dayIdsOf(p)]);
  return Math.max(now, SIDE_DAY_MIN, ...used.map(id => id + 1));
}

/** Every day the program has now or ever had. */
export function dayIdsOf(p: Pick<SideProgram, 'days' | 'pastDays'>): Set<number> {
  return new Set([...p.days, ...(p.pastDays ?? [])].map(d => d.id));
}

// ── Reading ───────────────────────────────────────────────────────────────────

/**
 * Every record, oldest first, stopped and removed ones included. Exercises the
 * user has deleted are left out on read (as the library does), so a deletion
 * synced from another device needs no edit here to take hold.
 */
export function getSidePrograms(): SideProgram[] {
  const programs = getPlanState().sidePrograms ?? [];
  if (programs.length === 0) return [];
  const deleted = getDeletedExerciseIds();
  return programs.map(p => ({
    ...p,
    days: canonicalizeProgram(p.days).program
      .map(d => ({ ...d, exercises: d.exercises.filter(e => !deleted.has(e.id)) })),
  }));
}

/** The ones being trained now. */
export function getRunningSidePrograms(): SideProgram[] {
  return getSidePrograms().filter(p => p.status === 'active');
}

/** Building or supporting; null for one built by hand, which has no goal to go by and never rules anything out. */
export const sideProgramKind = (p: Pick<SideProgram, 'goal' | 'equipment'>): ProgramKind | null =>
  (p.equipment ? programKind(p.goal) : null);

/** The side program a workout day belongs (or belonged) to; null for every other day. */
export function sideProgramOf(dayId: number, programs = getSidePrograms()): SideProgram | null {
  if (!isSideDay(dayId)) return null;
  return programs.find(p => dayIdsOf(p).has(dayId)) ?? null;
}

/** Days whose sets stay out of weekly muscle volume (see SideProgram.light). */
export function lightDayIds(): Set<number> {
  return new Set((getPlanState().sidePrograms ?? []).filter(p => p.light).flatMap(p => [...dayIdsOf(p)]));
}

/** "Mobility · Day 1": two programs can both have a Day 1. */
export const sideDayLabel = (p: Pick<SideProgram, 'name'>, label: string): string => `${p.name} · ${label}`;

/**
 * Every side day there has been, named for display, for screens that look up
 * what a past workout was. A removed day has a name and nothing else.
 */
export function namedSideDays(programs = getSidePrograms()): WorkoutDay[] {
  return programs.flatMap(p => [
    ...p.days.map(d => ({ ...d, label: sideDayLabel(p, d.label) })),
    ...(p.pastDays ?? []).map(d => ({ id: d.id, label: sideDayLabel(p, d.label), muscleGroups: '', exercises: [] })),
  ]);
}

// ── Writing ───────────────────────────────────────────────────────────────────
// Each write stamps only the program it touched. The document's own clock stays
// put: renaming a mobility day offline must not outrank a block started on
// another device (the same reason the athlete profile has its own clock).

function write(change: (programs: SideProgram[]) => SideProgram[]): void {
  const state = getPlanState();
  state.sidePrograms = change(state.sidePrograms ?? []);
  savePlanState(state);
}

export interface NewSideProgram {
  name: string;
  /** their ids are ignored: side days get their own */
  days?: WorkoutDay[];
  goal?: Goal;
  light?: boolean;
  templateId?: string;
  equipment?: EquipmentAccess;
}

/**
 * Start a program beside the main one. THE way in for a designed plan: hand it
 * the days a planner built and it runs next to whatever block is active. Null
 * when one is already running: the main program and one more is the limit.
 */
export function startSideProgram(input: NewSideProgram, now = Date.now()): SideProgram | null {
  if (getRunningSidePrograms().length > 0) return null;
  const first = nextDayId(getPlanState().sidePrograms ?? [], now);
  const program: SideProgram = {
    id: crypto.randomUUID(),
    name: input.name.trim() || 'Second program',
    goal: input.goal ?? 'general',
    days: (input.days ?? []).map((d, i) => ({ ...d, id: first + i })),
    ...(input.light ? { light: true } : {}),
    status: 'active',
    ...(input.templateId ? { templateId: input.templateId } : {}),
    ...(input.equipment ? { equipment: input.equipment } : {}),
    createdAt: now,
    updatedAt: now,
  };
  write(programs => [...programs, program]);
  return program;
}

/** Change a program's name, purpose or status (stop it, start it again, remove it). */
export function updateSideProgram(
  id: string, patch: Partial<Pick<SideProgram, 'name' | 'goal' | 'light' | 'status'>>, now = Date.now(),
): void {
  write(programs => programs.map(p => (p.id === id ? { ...p, ...patch, updatedAt: now } : p)));
}

/** A blank day for the program, not stored until it is saved. */
export function newSideDay(p: SideProgram, now = Date.now()): WorkoutDay {
  return {
    id: nextDayId(getPlanState().sidePrograms ?? [], now),
    label: `Day ${p.days.length + 1}`, muscleGroups: '', exercises: [],
  };
}

/** `edit` returns null when there is nothing to change: that must not look like a newer copy to sync. */
function editDays(id: string, edit: (p: SideProgram) => Partial<SideProgram> | null, now: number): void {
  const current = getSidePrograms().find(p => p.id === id);
  const next = current && edit(current);
  if (!next) return;
  write(programs => programs.map(p => (p.id === id ? { ...p, ...next, updatedAt: now } : p)));
}

/** Save an edited day, or add a new one at the end. */
export function saveSideDay(id: string, day: WorkoutDay, now = Date.now()): void {
  editDays(id, p => ({
    days: p.days.some(d => d.id === day.id) ? p.days.map(d => (d.id === day.id ? day : d)) : [...p.days, day],
  }), now);
}

export function moveSideDay(id: string, dayId: number, dir: -1 | 1, now = Date.now()): void {
  editDays(id, p => {
    const from = p.days.findIndex(d => d.id === dayId);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= p.days.length) return null;
    const days = [...p.days];
    [days[from], days[to]] = [days[to], days[from]];
    return { days };
  }, now);
}

/** Take a day out of the program. Its workouts stay, and so does its name. */
export function removeSideDay(id: string, dayId: number, now = Date.now()): void {
  editDays(id, p => {
    const day = p.days.find(d => d.id === dayId);
    if (!day) return null;
    return {
      days: p.days.filter(d => d.id !== dayId),
      pastDays: [...(p.pastDays ?? []), { id: day.id, label: day.label }],
    };
  }, now);
}

/** Rewrite the exercises of every side program (an admin merge, an archived lift). Stamps only what changed. */
export function mapSideProgramDays(
  change: (days: WorkoutDay[]) => { program: WorkoutDay[]; changed: boolean }, now = Date.now(),
): boolean {
  let any = false;
  const next = (getPlanState().sidePrograms ?? []).map(p => {
    const { program, changed } = change(p.days);
    if (!changed) return p;
    any = true;
    return { ...p, days: program, updatedAt: now };
  });
  if (any) write(() => next);
  return any;
}

export function removeExerciseFromSidePrograms(exerciseId: string, now = Date.now()): void {
  mapSideProgramDays(days => ({
    changed: days.some(d => d.exercises.some(e => e.id === exerciseId)),
    program: days.map(d => ({ ...d, exercises: d.exercises.filter(e => e.id !== exerciseId) })),
  }), now);
}
