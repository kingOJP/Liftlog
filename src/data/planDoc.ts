// The stored journey document itself: its shape and the one key it lives under.
// Lifecycle rules live in planStore.ts, the programs that run beside the main
// one in sidePrograms.ts. Both read and write through here. Types only from the
// rest of the app, so anything can import it without a cycle.

import type { Goal, TrainingBlock, TrainingPlan, TrainingProfile } from './plan';
import type { StrengthState } from './strength';
import type { SideProgram } from './sidePrograms';

const PLAN_KEY = 'liftlog_plan';

// An approved block that hasn't reached its start date yet. The current block
// keeps running (this week's workouts stay put); the new program installs on
// the pending block's start Monday.
export interface PendingActivation {
  goal: Goal;
  goalNotes?: string;
  block: TrainingBlock; // status 'pending'
  createdAt: number;
}

export interface PlanState {
  version: 1;
  /** every plan, oldest first; at most one with status 'active' */
  plans: TrainingPlan[];
  pendingActivation?: PendingActivation;
  /** the athlete profile (Tier 1/2 onboarding inputs) — rides the same LWW sync */
  profile?: TrainingProfile;
  /** one-rep maxes + 1RM goals (strength.ts) — rides the same LWW sync */
  strength?: StrengthState;
  /**
   * Programs running beside the main one (sidePrograms.ts). Each carries its
   * own clock and merges on its own (worker/planMerge.ts); saving one never
   * bumps the document's.
   */
  sidePrograms?: SideProgram[];
  updatedAt: number;
}

// Always a fresh object — callers (activateProposal etc.) mutate the returned
// document before saving it back.
function emptyState(): PlanState {
  return { version: 1, plans: [], updatedAt: 0 };
}

export function getPlanState(): PlanState {
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as PlanState;
    if (parsed?.version !== 1 || !Array.isArray(parsed.plans)) return emptyState();
    return parsed;
  } catch {
    return emptyState();
  }
}

export function savePlanState(state: PlanState): void {
  localStorage.setItem(PLAN_KEY, JSON.stringify(state));
}

export function clearPlanState(): void {
  localStorage.removeItem(PLAN_KEY);
}
