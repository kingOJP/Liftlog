// ── Gear ──────────────────────────────────────────────────────────────────────
// What an athlete can be asked to train with: the equipment they said they have,
// narrowed by the plan they are on. A bodyweight plan is bodyweight for someone
// who also owns dumbbells, whatever they trained last block.
//
// One rule for the whole coach: the planner fills slots inside it, and the
// replacement picks and "consider adding…" suggestions stay inside it too. It
// limits what the app suggests, never what the pickers allow.

import type { Equipment, WeightType } from './taxonomy';
import type { EquipmentAccess } from './plan';

/** A plan that is one kind of training by definition (PlanTemplate.only). */
export type PlanGear = 'bodyweight' | 'dumbbells' | 'kettlebells';

export interface Gear {
  /** the athlete's own answer; absent = a full gym */
  access?: EquipmentAccess;
  /** the plan's own limit */
  only?: PlanGear;
}

const MACHINES: Equipment[] = ['Cable Machine', 'Machine', 'Smith Machine'];

const MISSING: Record<EquipmentAccess, { weightTypes: WeightType[]; equipment: Equipment[] }> = {
  'full-gym': { weightTypes: [], equipment: [] },
  // Rack + barbell + some plates, but no selectorized machines or cables.
  'home-rack': { weightTypes: [], equipment: MACHINES },
  'dumbbells-only': {
    weightTypes: ['Barbell', 'EZ Bar', 'Machine', 'Kettlebell'],
    equipment: [...MACHINES, 'Squat Rack', 'Pull Up Bar', 'Dip Station'],
  },
  minimal: { weightTypes: ['Barbell', 'EZ Bar', 'Machine'], equipment: [...MACHINES, 'Squat Rack'] },
};

const PLAN_USES: Record<PlanGear, WeightType[]> = {
  bodyweight: ['Bodyweight', 'Resistance Band'],
  dumbbells: ['Dumbbell', 'Bodyweight'],
  // A dumbbell stands in for a kettlebell in most of these lifts, so the plan
  // works for someone who has either.
  kettlebells: ['Kettlebell', 'Dumbbell', 'Bodyweight', 'Resistance Band'],
};

/** The rack and the machines around a gym are off a dumbbell or kettlebell plan too. */
const PLAN_KIT: Partial<Record<PlanGear, EquipmentAccess>> = { dumbbells: 'dumbbells-only', kettlebells: 'minimal' };

/** Can this exercise be done with that gear? */
export function fitsGear(p: { weightType?: WeightType | null; equipment?: Equipment | null }, gear: Gear | null | undefined): boolean {
  if (!gear) return true;
  const missing = [MISSING[gear.access ?? 'full-gym'], MISSING[(gear.only && PLAN_KIT[gear.only]) ?? 'full-gym']];
  for (const m of missing) {
    if (p.weightType && m.weightTypes.includes(p.weightType)) return false;
    if (p.equipment && m.equipment.includes(p.equipment)) return false;
  }
  // The plan's own limit has to be met, not just not broken: a custom exercise
  // nobody has classified can't be assumed to need nothing.
  return !gear.only || (p.weightType != null && PLAN_USES[gear.only].includes(p.weightType));
}
