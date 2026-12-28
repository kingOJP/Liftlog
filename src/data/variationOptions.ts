// Which set variations an exercise offers, read from its resolved identity
// (user metadata override → catalog → name match). The one place every screen
// asks — the workout card, the set editor, the day editor's slot pinning — so
// a dumbbell bench can never offer a grip in one place and not another.

import { resolveExerciseIdentity } from './analytics';
import { unitFor } from './exercises';
import {
  defaultLimbFor, extensionOptionsFor, isRepStyle, gripOptionsFor, limbOptionsFor, techniqueOptionsFor,
} from './variations';
import type { Grip, Limb, SetTechnique, SetVariation } from './variations';

export interface VariationOptions {
  techniques: SetTechnique[];
  extensions: SetTechnique[];
  grips: Grip[];
  limbs: Limb[];
  /** the side an unmarked set is (one arm for a bent-over dumbbell row), else null */
  defaultLimb: Limb | null;
}

/**
 * Options for an exercise. A value already chosen (`current` — the slot's pin
 * or a logged set) stays listed even where the exercise no longer offers it,
 * so it can always be cleared.
 */
export function variationOptionsFor(id: string, name: string, current?: SetVariation): VariationOptions {
  const identity = resolveExerciseIdentity(id, name);
  const pattern = identity.workoutType;
  const unit = unitFor(id);
  const keep = <T,>(list: T[], value: T | undefined): T[] =>
    value != null && !list.includes(value) ? [...list, value] : list;
  return {
    techniques: keep(techniqueOptionsFor(pattern, unit), isRepStyle(current?.technique) ? current?.technique : undefined),
    extensions: extensionOptionsFor(unit),
    grips: keep(gripOptionsFor(pattern, identity.weightType, identity.equipment, id), current?.grip),
    limbs: keep(limbOptionsFor(pattern, identity.weightType, name, id), current?.limb),
    defaultLimb: defaultLimbFor(id),
  };
}
