import type { SetVariation } from './variations';

// Legacy exercise IDs from old builds (the -d1/-d2/-d4 per-day suffixes) mapped
// to their canonical, unified IDs. This is the single source of truth for that
// remap — used both to migrate set logs in IndexedDB (database.ts) and to
// canonicalize the stored workout program (programStore.ts). Keeping the program
// and the logs on the same IDs is what stops finished workouts from creating
// duplicate, unclassified "-d2" exercises.
export const LEGACY_ID_MAP: Record<string, string> = {
  'cable-lateral-raises-d1': 'cable-lateral-raises',
  'face-pulls-d2':           'face-pulls',
  'face-pulls-d4':           'face-pulls',
  'lat-pulldown-d2':         'lat-pull-down',
  'cable-pull-down-d2':      'straight-arm-pulldowns',
  'tricep-pushdowns-d4':     'tricep-cable-pushdown',
};

export function canonicalizeId(id: string): string {
  return LEGACY_ID_MAP[id] ?? id;
}

// Exercises folded into another exercise AS A VARIATION of it. A close-grip
// bench press is the bench press with the hands moved in, so its history
// belongs to the bench press, tagged close grip, where the like-for-like
// engines keep it apart from the wide-grip work. The retired catalog entry
// stays defined so an old id still resolves (a past block's program, a device
// on an older build that keeps logging it — remapped on its next arrival), but
// it is never offered again.
export interface VariationMerge {
  to: string;
  variation: SetVariation;
}

export const VARIATION_MERGES: Record<string, VariationMerge> = {
  'close-grip-bench-press': { to: 'flat-barbell-bench-press', variation: { grip: 'close' } },
};

/**
 * Catalog names that changed. A program slot or library entry still carrying
 * the old name takes the new one on read; a name the user typed themselves
 * (anything else) is left alone.
 */
export const RENAMED_EXERCISES: Record<string, string> = {
  'bent-over-db-row': 'Bent Over One Arm Dumbbell Row',
  'kettlebell-single-arm-press': 'Kettlebell Single-Arm Overhead Press',
  'kettlebell-single-arm-row': 'Kettlebell Single-Arm Row',
  'kettlebell-suitcase-carry': 'Kettlebell Suitcase Carry',
};

/** Retired catalog exercise — resolvable, never offered in a picker or by the planner. */
export function isRetiredExercise(id: string): boolean {
  return VARIATION_MERGES[id] != null;
}
