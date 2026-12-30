import { deleteExerciseMeta, getAllExerciseMeta, saveExerciseMeta } from './exercises';
import type { Exercise, LibraryExercise, WorkoutDay } from './program';
import {
  getExerciseLibrary, saveExerciseLibrary,
  getStoredProgram, saveStoredProgram, getExerciseName,
  getDeletedExerciseIds, liftExerciseTombstones,
} from './programStore';
import { getSidePrograms, mapSideProgramDays } from './sidePrograms';
import { remapSetLogExerciseIds } from '../db/database';

// ── Exercise merges ──────────────────────────────────────────────────────────
// An admin can merge one exercise into another ("Incline DB Press-1782…" was a
// duplicate of "Incline Dumbbell Press"): the merge is recorded server-side as
// a from→to id mapping (D1 exercise_merges, audited) and served to every
// client on pull, exactly like the compiled-in LEGACY_ID_MAP but dynamic.
// Each client applies the map to ITS OWN data — set logs (history), the
// program, the library — so all history lands under the surviving id and the
// remap propagates through the normal merge sync. The map itself is
// application-owned: replaced wholesale on every pull, never edited locally.

const MERGES_KEY = 'liftlog_exercise_merges';

/** fromId → toId. May chain (a→b, b→c); resolve transitively. */
export type MergeMap = Record<string, string>;

export function getExerciseMerges(): MergeMap {
  try {
    const raw = localStorage.getItem(MERGES_KEY);
    return raw ? JSON.parse(raw) as MergeMap : {};
  } catch {
    return {};
  }
}

/** Store the server's map; true when it differs from what was stored. */
export function saveExerciseMerges(map: MergeMap): boolean {
  const next = JSON.stringify(map);
  if (localStorage.getItem(MERGES_KEY) === next) return false;
  localStorage.setItem(MERGES_KEY, next);
  return true;
}

/** Follow the merge chain to the surviving id (cycle-guarded). */
export function resolveMergedId(id: string, map: MergeMap): string {
  const seen = new Set<string>();
  let cur = id;
  while (map[cur] && map[cur] !== cur && !seen.has(cur)) {
    seen.add(cur);
    cur = map[cur];
  }
  return cur;
}

/**
 * Reduce a (possibly chained) merge map to direct from→final-id entries,
 * dropping self-loops. Every consumer works off this flattened view.
 */
export function flattenMerges(map: MergeMap): MergeMap {
  const flat: MergeMap = {};
  for (const from of Object.keys(map)) {
    const to = resolveMergedId(from, map);
    if (to !== from) flat[from] = to;
  }
  return flat;
}

/**
 * Remap merged-away exercise ids in a program, collapsing a slot into an
 * existing sibling when the remap would duplicate it within the same day.
 * Pure — mirrors programStore's legacy-id canonicalization.
 */
export function mergeProgramIds(
  program: WorkoutDay[],
  flat: MergeMap,
  nameFor: (id: string) => string,
): { program: WorkoutDay[]; changed: boolean } {
  let changed = false;
  const next = program.map(day => {
    const seen = new Set<string>();
    const exercises: Exercise[] = [];
    for (const ex of day.exercises) {
      const id = flat[ex.id] ?? ex.id;
      if (id !== ex.id) changed = true;
      if (seen.has(id)) { changed = true; continue; }
      seen.add(id);
      exercises.push(id === ex.id ? ex : { ...ex, id, name: nameFor(id) });
    }
    return { ...day, exercises };
  });
  return { program: next, changed };
}

/**
 * Remap a library: merged-from entries disappear; the surviving id is ensured
 * present (carrying over the merged entry's sets/rep-range when it wasn't).
 * Pure.
 */
export function mergeLibraryIds(
  library: LibraryExercise[],
  flat: MergeMap,
  nameFor: (id: string) => string,
): { library: LibraryExercise[]; changed: boolean } {
  let changed = false;
  const byId = new Map(library.map(e => [e.id, e]));
  const out: LibraryExercise[] = [];
  const emitted = new Set<string>();
  for (const e of library) {
    const id = flat[e.id] ?? e.id;
    if (emitted.has(id)) { changed = true; continue; }
    emitted.add(id);
    if (id === e.id) { out.push(e); continue; }
    changed = true;
    // Survivor already in the library elsewhere — keep that copy, drop this one
    const survivor = byId.get(id);
    out.push(survivor ?? { ...e, id, name: nameFor(id) });
  }
  return { library: out, changed };
}

/**
 * Apply the stored merge map to everything on this device: set-log history
 * (bumping affected sessions so the remap syncs), the stored program, the
 * exercise library, and metadata overrides for merged-away ids (the
 * survivor's metadata wins). Returns true if anything changed.
 */
export async function applyExerciseMerges(): Promise<boolean> {
  const flat = flattenMerges(getExerciseMerges());
  if (Object.keys(flat).length === 0) return false;

  const logs = await remapSetLogExerciseIds(flat);
  let changed = logs.remapped > 0;

  const program = getStoredProgram();
  const library = getExerciseLibrary();

  // The merged-from ids this device actually holds data under. Only those
  // merges touch anything here; the rest of the map is for other accounts.
  const inUse = new Set(logs.fromIds);
  for (const day of [...program, ...getSidePrograms().flatMap(p => p.days)]) {
    for (const ex of day.exercises) if (flat[ex.id]) inUse.add(ex.id);
  }
  for (const e of library) if (flat[e.id]) inUse.add(e.id);

  // Audit H3: the likeliest duplicate is "deleted the catalog exercise, made
  // my own". Remapping onto a tombstoned survivor left the program slot
  // pointing at an id every read filtered out and the next pull scrubbed it
  // from the day. The survivor comes back to life when data moves onto it.
  const deleted = getDeletedExerciseIds();
  const revive = [...new Set([...inUse].map(from => flat[from]))].filter(to => deleted.has(to));
  if (revive.length > 0) { liftExerciseTombstones(revive); changed = true; }

  // Audit M12: a survivor with no override of its own inherits the merged
  // exercise's — otherwise a classified custom lift merged into an
  // unclassified one came out unclassified.
  const overrides = getAllExerciseMeta();
  for (const from of inUse) {
    const to = flat[from];
    if (overrides[from] && !overrides[to]) { saveExerciseMeta(to, overrides[from]); changed = true; }
  }

  const prog = mergeProgramIds(program, flat, getExerciseName);
  if (prog.changed) { saveStoredProgram(prog.program); changed = true; }
  if (mapSideProgramDays(days => mergeProgramIds(days, flat, getExerciseName))) changed = true;

  const lib = mergeLibraryIds(getExerciseLibrary(), flat, getExerciseName);
  if (lib.changed) { saveExerciseLibrary(lib.library); changed = true; }

  for (const from of Object.keys(flat)) deleteExerciseMeta(from);

  return changed;
}
