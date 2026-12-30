import { describe, it, expect, beforeEach } from 'vitest';
import { getRunningSidePrograms, isSideDay, startSideProgram } from './sidePrograms';
import { getStoredProgram, saveStoredProgram } from './programStore';
import { getProgramStartValue, saveProgramStart } from './settings';
import { buildSnapshot } from './analytics';
import type { BlockRetrospective } from './plan';
import type { PlanProposal } from './planner';

// Stub loader — these tests exercise lifecycle, not history (no IDB in jsdom)
const emptySnapshot = () => Promise.resolve(buildSnapshot([], []));
import {
  activateProposal,
  canDeferActiveBlock,
  completeActiveBlock,
  deferActiveBlockToNextWeek,
  ensureWeekAnchor,
  getActiveBlockInfo,
  getActivePhase,
  getActivePlan,
  getLatestRetrospective,
  getPendingActivation,
  getPlanState,
  getOneRepMax,
  getProfileOrDefault,
  getStrengthGoal,
  getStrengthState,
  getExperience,
  getLiftingExperience,
  getTrainedGoals,
  getTrainingProfile,
  hasOnboarded,
  mergeServerPlanState,
  planStateHasContent,
  reconcileActiveProgram,
  removeOneRepMax,
  removeStrengthGoal,
  saveExperience,
  saveOneRepMax,
  saveStrengthGoal,
  saveTrainingProfile,
  getActiveWeek, getLatestTemplateId, getLoadingContext,
  startPendingActivation, cancelPendingActivation, getPlannedGoal, getTrainingGoal, ensureJourneyMigrated, renameActiveBlock,
} from './planStore';
import { blockTitle, defaultTrainingProfile } from './plan';
import 'fake-indexeddb/auto';
import { createSession, addSetLog, completeSession, clearIDB } from '../db/database';

beforeEach(() => localStorage.clear());

// Noon on the start Monday — blockAnchor is midnight that day, so a proposal
// activated at this instant starts immediately (not deferred to pending).
const JUN1 = new Date('2026-06-01T12:00:00').getTime();
const JUL6 = new Date('2026-07-06T12:00:00').getTime();

function makeProposal(overrides: Partial<PlanProposal['input']> = {}): PlanProposal {
  return {
    input: {
      goal: 'hypertrophy', daysPerWeek: 1, weeks: 4, includeDeload: true,
      openWithRecovery: false, startDate: '2026-06-01', notes: '', experience: 'intermediate',
      ...overrides,
    },
    confidence: { level: 'low', sessions: 0, detail: '' },
    splitName: 'Test', splitReason: '',
    phases: ['accumulation', 'accumulation', 'accumulation', 'deload'],
    phaseNotes: [],
    longestWorkout: 0,
    days: [{
      id: 1, label: 'Day 1', muscleGroups: 'Legs',
      exercises: [{ id: 'leg-press', name: 'Leg Press', sets: 3, repLow: 8, repHigh: 12 }],
    }],
    decisions: [], guidanceNotes: [], muscleWeeklySets: [],
    intent: 'intent', progression: 'progression', warnings: [],
  };
}

function makeRetro(blockId: string): BlockRetrospective {
  return {
    blockId, from: 0, to: 1, sessionsCompleted: 0, sessionsPlanned: null,
    adherencePct: null, avgSessionMinutes: null, strength: [], muscles: [],
    summary: [], carryover: { keepExerciseIds: [], reviewExerciseIds: [], underMuscles: [], overMuscles: [] },
  };
}

describe('activateProposal (immediate — start date is today or nothing running)', () => {
  it('creates an active plan and block, and installs the program', () => {
    const { started, plan } = activateProposal(makeProposal(), null, JUN1);
    expect(started).toBe(true);
    expect(plan!.status).toBe('active');
    expect(plan!.blocks).toHaveLength(1);
    expect(plan!.blocks[0].status).toBe('active');
    // The block's program is now the live program, weeks anchor to its start
    expect(getStoredProgram()[0].exercises[0].id).toBe('leg-press');
    expect(getProgramStartValue()).toBe('2026-06-01');
  });

  it('appends a block to the active plan when the goal is unchanged', () => {
    activateProposal(makeProposal(), null, JUN1);
    const info = getActiveBlockInfo()!;
    const { started, plan } = activateProposal(
      makeProposal({ startDate: '2026-07-06' }), makeRetro(info.block.id), JUL6,
    );

    expect(started).toBe(true);
    expect(getPlanState().plans).toHaveLength(1);
    expect(plan!.blocks).toHaveLength(2);
    expect(plan!.blocks[0].status).toBe('completed');
    expect(plan!.blocks[0].retrospective?.blockId).toBe(info.block.id);
    expect(plan!.blocks[1].status).toBe('active');
  });

  it('starts a new plan on a goal transition, completing the old one', () => {
    activateProposal(makeProposal(), null, JUN1);
    activateProposal(makeProposal({ goal: 'strength', startDate: '2026-07-06' }), null, JUL6);

    const state = getPlanState();
    expect(state.plans).toHaveLength(2);
    expect(state.plans[0].status).toBe('completed');
    expect(state.plans[0].blocks[0].status).toBe('completed');
    expect(getActivePlan()?.goal).toBe('strength');
  });

  it('never touches a program running beside the main one, whatever happens to the block', () => {
    const side = startSideProgram({ name: 'Mobility', days: makeProposal().days, light: true }, JUN1)!;
    activateProposal(makeProposal(), null, JUN1);
    activateProposal(makeProposal({ goal: 'strength', startDate: '2026-07-06' }), null, JUL6);
    completeActiveBlock(makeRetro(getActiveBlockInfo()!.block.id), JUL6);
    expect(getRunningSidePrograms()).toEqual([side]);
    expect(getStoredProgram().some(d => isSideDay(d.id))).toBe(false);
  });
});

describe('naming the main program', () => {
  it('is optional, survives a queued start, and goes back to the automatic name when cleared', async () => {
    activateProposal(makeProposal(), null, JUN1);
    expect(blockTitle(getActiveBlockInfo()!.block)).toBe('Block 1 · Muscle Growth');
    activateProposal({ ...makeProposal({ startDate: '2026-07-06' }), title: 'Summer' }, null, JUN1);
    await startPendingActivation(JUL6, { loadSnapshot: emptySnapshot });
    expect(blockTitle(getActiveBlockInfo()!.block)).toBe('Summer');

    const clock = getPlanState().updatedAt;
    renameActiveBlock('  Autumn ', JUL6 + 5);
    expect(getActiveBlockInfo()!.block).toMatchObject({ title: 'Autumn', titleAt: JUL6 + 5, name: 'Block 2 · Muscle Growth' });
    renameActiveBlock('', JUL6 + 6);
    expect(blockTitle(getActiveBlockInfo()!.block)).toBe('Block 2 · Muscle Growth');
    expect(getPlanState().updatedAt).toBe(clock);
  });
});

describe('activateProposal (scheduled — future start while a block runs)', () => {
  it('defers the new block to a pending activation, leaving the current program in place', () => {
    activateProposal(makeProposal(), null, JUN1);
    const running = getActiveBlockInfo()!.block;

    // Approve a block for a future Monday, "now" still inside the running block
    const midBlock = new Date('2026-06-10T12:00:00').getTime();
    const { started, plan } = activateProposal(
      makeProposal({ startDate: '2026-06-29' }), null, midBlock,
    );

    expect(started).toBe(false);
    expect(plan).toBeNull();
    // Current block still active, program unchanged
    expect(getActiveBlockInfo()!.block.id).toBe(running.id);
    const pending = getPendingActivation();
    expect(pending).not.toBeNull();
    expect(pending!.block.status).toBe('pending');
    expect(pending!.block.startDate).toBe('2026-06-29');
  });

  it('commits the pending block once its start date arrives, reviewing the outgoing block', async () => {
    activateProposal(makeProposal(), null, JUN1);
    const midBlock = new Date('2026-06-10T12:00:00').getTime();
    activateProposal(makeProposal({ startDate: '2026-06-29' }), null, midBlock);

    // Before the start date: nothing happens
    expect(await startPendingActivation(new Date('2026-06-20T12:00:00').getTime(), { loadSnapshot: emptySnapshot })).toBe(false);
    expect(getPendingActivation()).not.toBeNull();

    // On/after the start date: commits, installs the new program
    const afterStart = new Date('2026-06-29T12:00:00').getTime();
    expect(await startPendingActivation(afterStart, { loadSnapshot: emptySnapshot })).toBe(true);
    expect(getPendingActivation()).toBeNull();
    expect(getActiveBlockInfo()!.block.startDate).toBe('2026-06-29');
    expect(getProgramStartValue()).toBe('2026-06-29');
  });

  it('starts a block today when asked early, so it is not left waiting for its own date', async () => {
    activateProposal(makeProposal(), null, JUN1);
    const midBlock = new Date('2026-06-10T12:00:00').getTime();
    activateProposal(makeProposal({ startDate: '2026-06-29' }), null, midBlock);

    expect(await startPendingActivation(midBlock, { force: true, loadSnapshot: emptySnapshot })).toBe(true);
    expect(getActiveBlockInfo()!.block.startDate).toBe('2026-06-10');
    expect(getProgramStartValue()).toBe('2026-06-10');
    expect(getActivePhase(midBlock)).toBe('accumulation');
  });

  it('cancels an un-started pending block, leaving the running block and its program untouched', () => {
    activateProposal(makeProposal(), null, JUN1);
    const running = getActiveBlockInfo()!.block;
    const programBefore = getStoredProgram();
    const midBlock = new Date('2026-06-10T12:00:00').getTime();
    activateProposal(makeProposal({ startDate: '2026-06-29' }), null, midBlock);
    expect(getPendingActivation()).not.toBeNull();

    const cancelledAt = new Date('2026-06-11T12:00:00').getTime();
    expect(cancelPendingActivation(cancelledAt)).toBe(true);
    expect(getPendingActivation()).toBeNull();
    expect(getActiveBlockInfo()!.block.id).toBe(running.id);
    expect(getStoredProgram()).toEqual(programBefore);
    // The clock moves so the cancellation outranks a stale copy elsewhere
    expect(getPlanState().updatedAt).toBe(cancelledAt);
    // Its start date arriving no longer installs anything
    expect(getPlanState().plans[0].blocks).toHaveLength(1);
  });

  it('cancelling a scheduled first block returns the account to a blank journey', () => {
    // Nothing running: the first-ever plan is approved for next Monday
    const now = new Date('2026-06-10T12:00:00').getTime();
    const { started } = activateProposal(makeProposal({ startDate: '2026-06-15' }), null, now);
    expect(started).toBe(false);
    expect(getPendingActivation()).not.toBeNull();

    expect(cancelPendingActivation(now + 1000)).toBe(true);
    expect(getPendingActivation()).toBeNull();
    expect(getPlanState().plans).toHaveLength(0);
    expect(getPlannedGoal()).toBeNull();
    // Nothing queued → nothing to cancel
    expect(cancelPendingActivation()).toBe(false);
  });

  it('replaces an un-started pending block when the user re-plans', () => {
    activateProposal(makeProposal(), null, JUN1);
    const midBlock = new Date('2026-06-10T12:00:00').getTime();
    activateProposal(makeProposal({ startDate: '2026-06-29' }), null, midBlock);
    activateProposal(makeProposal({ startDate: '2026-07-06' }), null, midBlock);

    const pending = getPendingActivation();
    expect(pending!.block.startDate).toBe('2026-07-06');
    // Only one pending block, and still just one active plan/block
    expect(getPlanState().plans[0].blocks.filter(b => b.status === 'active')).toHaveLength(1);
  });
});

describe('deferActiveBlockToNextWeek (finish the week on the previous program)', () => {
  it('restores the previous program and reschedules the new block for next Monday', () => {
    // Block 1 (leg-press) activated, then Block 2 (bench) activated immediately.
    activateProposal(makeProposal(), null, JUN1);
    const block1 = getActiveBlockInfo()!.block;
    activateProposal(
      makeProposal({ startDate: '2026-07-06' }),
      makeRetro(block1.id), JUL6,
    );
    // Now Block 2 is live; change its program marker so we can tell them apart
    // (makeProposal always uses leg-press, so assert via block identity instead).
    const block2 = getActiveBlockInfo()!.block;
    expect(block2.id).not.toBe(block1.id);

    expect(canDeferActiveBlock()).toBe(true);
    const now = new Date('2026-07-08T12:00:00').getTime(); // mid-week
    expect(deferActiveBlockToNextWeek(now)).toBe(true);

    // Block 1 is active again; Block 2 is pending for next Monday (Jul 13)
    expect(getActiveBlockInfo()!.block.id).toBe(block1.id);
    const pending = getPendingActivation();
    expect(pending!.block.id).toBe(block2.id);
    expect(pending!.block.status).toBe('pending');
    expect(pending!.block.startDate).toBe('2026-07-13');
    // The restored block's retrospective (auto-made on activation) is cleared
    expect(getActiveBlockInfo()!.block.retrospective).toBeUndefined();
  });

  it('is unavailable when the only block is open-ended (nothing to fall back to)', () => {
    // Simulate a migrated foundation block
    activateProposal(makeProposal(), null, JUN1);
    // Only one block, no previous completed block → cannot defer
    expect(canDeferActiveBlock()).toBe(false);
    expect(deferActiveBlockToNextWeek()).toBe(false);
  });
});

describe('phase resolution', () => {
  it('reports the active phase for the current week', () => {
    activateProposal(makeProposal(), null, JUN1); // starts Mon 2026-06-01
    expect(getActivePhase(new Date('2026-06-03T12:00:00').getTime())).toBe('accumulation');
    expect(getActivePhase(new Date('2026-06-25T12:00:00').getTime())).toBe('deload');
    expect(getActivePhase(new Date('2026-08-01T12:00:00').getTime())).toBeNull(); // ended
  });

  it('returns null with no plan at all', () => {
    expect(getActivePhase()).toBeNull();
  });
});

describe('completeActiveBlock', () => {
  it('stores the retrospective and leaves the plan active', () => {
    activateProposal(makeProposal(), null, JUN1);
    const block = getActiveBlockInfo()!.block;
    completeActiveBlock(makeRetro(block.id), 5000);

    expect(getActiveBlockInfo()).toBeNull();
    expect(getActivePlan()).not.toBeNull();
    expect(getLatestRetrospective()?.blockId).toBe(block.id);
  });
});

describe('mergeServerPlanState', () => {
  it('takes a newer server document and ignores an older one', () => {
    // Activation now happens at a clock AFTER the block's start date — a
    // future-dated block waits as a pending activation (audit M16).
    activateProposal(makeProposal(), null, JUL6);
    const local = getPlanState();

    const older = { ...local, updatedAt: local.updatedAt - 1, plans: [] };
    expect(mergeServerPlanState(older)).toBe(false);
    expect(getPlanState().plans).toHaveLength(1);

    const newer = { ...local, updatedAt: local.updatedAt + 1, plans: [] };
    expect(mergeServerPlanState(newer)).toBe(true);
    expect(getPlanState().plans).toHaveLength(0);
  });

  it('rejects malformed documents', () => {
    expect(mergeServerPlanState(null)).toBe(false);
    expect(mergeServerPlanState({ version: 2, plans: [], updatedAt: 1 })).toBe(false);
    expect(mergeServerPlanState({ version: 1, plans: 'junk', updatedAt: 1 })).toBe(false);
  });
});

describe('automatic week anchor (no manual setting)', () => {
  it('re-anchors weeks to the block end when a block wraps up', () => {
    activateProposal(makeProposal(), null, JUN1);
    const wrapAt = new Date('2026-06-28T18:00:00').getTime();
    completeActiveBlock(makeRetro('x'), wrapAt);
    expect(getProgramStartValue()).toBe('2026-06-28');
  });

  it('ensureWeekAnchor follows the synced journey on a fresh device', () => {
    // Simulate a device that pulled the journey but never ran activation:
    // plan doc says a block is active from 2026-06-01, local anchor differs.
    activateProposal(makeProposal(), null, JUN1);
    saveProgramStart('2026-01-05'); // stale local anchor
    expect(ensureWeekAnchor()).toBe(true);
    expect(getProgramStartValue()).toBe('2026-06-01');
    // Already consistent → no-op
    expect(ensureWeekAnchor()).toBe(false);
  });

  it('ensureWeekAnchor uses the last block end between blocks', () => {
    activateProposal(makeProposal(), null, JUN1);
    completeActiveBlock(makeRetro('x'), new Date('2026-06-28T18:00:00').getTime());
    saveProgramStart('2026-01-05'); // drift it
    expect(ensureWeekAnchor()).toBe(true);
    expect(getProgramStartValue()).toBe('2026-06-28');
  });

  it('ensureWeekAnchor leaves the first-use stamp alone with no journey', () => {
    expect(ensureWeekAnchor()).toBe(false);
  });
});

describe('training profile persistence', () => {
  it('reports not-onboarded until a profile is saved, then persists it', () => {
    expect(hasOnboarded()).toBe(false);
    expect(getTrainingProfile()).toBeNull();
    expect(getProfileOrDefault().experience).toBe('beginner'); // sane default

    const p = { ...defaultTrainingProfile(), experience: 'intermediate' as const, daysPerWeek: 4, equipment: 'home-rack' as const, priorityMuscles: ['Chest' as const] };
    saveTrainingProfile(p, 5000);

    expect(hasOnboarded()).toBe(true);
    const stored = getTrainingProfile()!;
    expect(stored.experience).toBe('intermediate');
    expect(stored.daysPerWeek).toBe(4);
    expect(stored.equipment).toBe('home-rack');
    expect(stored.priorityMuscles).toEqual(['Chest']);
    expect(stored.updatedAt).toBe(5000);
    // The profile has its own clock and leaves the document's alone — a
    // profile tap must not outrank a block activation made elsewhere (H4).
    expect(getPlanState().updatedAt).toBe(0);
  });

  it('trains each goal at its own answer, and keeps the others', () => {
    saveTrainingProfile({ ...defaultTrainingProfile(), experience: 'beginner', experienceByGoal: { hypertrophy: 'advanced', 'sport-support': 'beginner' } }, 100);
    activateProposal(makeProposal(), null, JUN1); // a muscle-growth block
    expect(getExperience()).toBe('advanced');

    saveExperience('sport-support', 'intermediate', 200);
    expect(getExperience()).toBe('advanced');
    expect(getTrainingProfile()?.experienceByGoal).toEqual({ hypertrophy: 'advanced', 'sport-support': 'intermediate' });
  });

  it('gives an answer from before the question was per goal to the goal being trained', () => {
    saveTrainingProfile({ ...defaultTrainingProfile(), experience: 'advanced' }, 100);
    activateProposal(makeProposal(), null, JUN1);
    expect(getExperience()).toBe('advanced');

    // Planning a strength block ahead as a beginner leaves the running block's level alone
    saveExperience('strength', 'beginner', 200);
    expect(getExperience()).toBe('advanced');
    expect(getLiftingExperience()).toBe('advanced');
  });

  it('trains a second program at the answer for its own goal, and never moves the main one', () => {
    saveTrainingProfile({ ...defaultTrainingProfile(), experience: 'advanced', experienceByGoal: { hypertrophy: 'advanced', athletic: 'beginner' } }, 100);
    activateProposal(makeProposal(), null, JUN1);
    const side = startSideProgram({ name: 'Movement', goal: 'athletic', equipment: 'full-gym' }, JUN1)!;
    expect(getExperience(side)).toBe('beginner');
    expect(getExperience()).toBe('advanced');
    expect(getTrainedGoals()).toEqual(['hypertrophy', 'athletic']);

    // Its level-up raises that goal and nothing else, on an older client too
    saveExperience('athletic', 'intermediate', 200);
    expect(getExperience(side)).toBe('intermediate');
    expect(getExperience()).toBe('advanced');
    expect(getTrainingProfile()?.experience).toBe('advanced');
  });

  it('gives an older answer to a second program that was already running, so planning on can’t change its level', () => {
    saveTrainingProfile({ ...defaultTrainingProfile(), experience: 'advanced' }, 100);
    activateProposal(makeProposal(), null, JUN1);
    const side = startSideProgram({ name: 'Movement', goal: 'athletic', equipment: 'full-gym' }, JUN1)!;
    saveExperience('hypertrophy', 'intermediate', 200);
    expect(getExperience()).toBe('intermediate');
    expect(getExperience(side)).toBe('advanced');
  });

  it('a second program built by hand has no goal of its own to level up', () => {
    startSideProgram({ name: 'Mobility' }, JUN1);
    expect(getTrainedGoals()).toEqual([]);
  });

  it('merges a newer server profile into a newer local plans document, and vice versa', () => {
    activateProposal(makeProposal(), null, JUL6);
    const local = getPlanState();
    saveTrainingProfile({ ...defaultTrainingProfile(), experience: 'beginner' }, 100);

    // Another device edited only the profile, later, on an older plans doc.
    const profileOnly = { ...local, plans: [], updatedAt: local.updatedAt - 1,
      profile: { ...defaultTrainingProfile(), experience: 'advanced' as const, updatedAt: 200 } };
    expect(mergeServerPlanState(profileOnly)).toBe(true);
    expect(getPlanState().plans).toHaveLength(1);
    expect(getTrainingProfile()?.experience).toBe('advanced');

    // And a newer plans doc carrying an older profile keeps the local profile.
    const plansOnly = { ...getPlanState(), plans: [], updatedAt: local.updatedAt + 1,
      profile: { ...defaultTrainingProfile(), experience: 'beginner' as const, updatedAt: 50 } };
    expect(mergeServerPlanState(plansOnly)).toBe(true);
    expect(getPlanState().plans).toHaveLength(0);
    expect(getTrainingProfile()?.experience).toBe('advanced');
  });

  it('survives round-trips through the whole-document sync merge', () => {
    saveTrainingProfile({ ...defaultTrainingProfile(), experience: 'advanced' }, 1000);
    const doc = getPlanState();
    localStorage.clear();
    // a newer server document (carrying the profile) replaces local
    expect(mergeServerPlanState({ ...doc, updatedAt: 2000 })).toBe(true);
    expect(getTrainingProfile()?.experience).toBe('advanced');
  });
});

describe('reconcileActiveProgram (self-heal a wiped live program)', () => {
  it('restores the live program from the active block when it was wiped', async () => {
    activateProposal(makeProposal(), null, JUN1); // installs a 1-day program
    expect(getStoredProgram()).toHaveLength(1);

    // Simulate the wipe (bad sync / corrupted server row) — journey intact
    saveStoredProgram([]);
    expect(getStoredProgram()).toHaveLength(0);

    expect(reconcileActiveProgram()).toBe(true);
    expect(getStoredProgram()).toHaveLength(1);
    expect(getStoredProgram()[0].exercises[0].id).toBe('leg-press');
  });

  it('never touches a non-empty live program (can not undo real edits)', () => {
    activateProposal(makeProposal(), null, JUN1);
    saveStoredProgram([{ id: 9, label: 'Custom', muscleGroups: 'X', exercises: [] }]);
    expect(reconcileActiveProgram()).toBe(false);
    expect(getStoredProgram()[0].id).toBe(9);
  });

  it('is a no-op with no active block', () => {
    expect(reconcileActiveProgram()).toBe(false);
    expect(getStoredProgram()).toHaveLength(0);
  });
});


// ── Phase 3: block provenance, pending rule, coach decisions (audit H2, M16) ──

import { getCoachDecisions, recordCoachDecision, getLatestCompletedBlock } from './planStore';

describe('finishing the week on the previous workouts — only undoes an activation', () => {
  it('never reactivates a block the user wrapped up deliberately', () => {
    activateProposal(makeProposal({ startDate: '2026-06-01' }), null, JUL6 - 30 * 86_400_000);
    completeActiveBlock(makeRetro('x'), JUL6 - 10 * 86_400_000);       // user wrap-up
    activateProposal(makeProposal({ startDate: '2026-07-06' }), null, JUL6 + 2 * 86_400_000);
    expect(canDeferActiveBlock()).toBe(false);
    expect(deferActiveBlockToNextWeek(JUL6 + 2 * 86_400_000)).toBe(false);
    const wrapped = getPlanState().plans.flatMap(p => p.blocks).find(b => b.completedBy === 'user')!;
    expect(wrapped.status).toBe('completed');
    expect(wrapped.retrospective).toBeDefined();
  });

  it('refuses while another block is already queued, instead of overwriting it', () => {
    activateProposal(makeProposal({ startDate: '2026-06-01' }), null, JUL6 - 30 * 86_400_000);
    activateProposal(makeProposal({ startDate: '2026-07-06' }), null, JUL6 + 2 * 86_400_000); // closes B1 by activation
    activateProposal(makeProposal({ startDate: '2026-08-03' }), null, JUL6 + 3 * 86_400_000); // queued
    expect(getPlanState().pendingActivation).toBeDefined();
    expect(canDeferActiveBlock()).toBe(false);
  });

  it('restores the LIVE program the activation replaced, edits included', () => {
    activateProposal(makeProposal({ startDate: '2026-06-01' }), null, JUL6 - 30 * 86_400_000);
    const edited = [...getStoredProgram(), { id: 99, label: 'My extra day', muscleGroups: 'Arms', exercises: [{ id: 'hammer-curls', name: 'Hammer Curls', sets: 3, repLow: 10, repHigh: 12 }] }];
    saveStoredProgram(edited);
    activateProposal(makeProposal({ startDate: '2026-07-06' }), null, JUL6 + 2 * 86_400_000);
    expect(canDeferActiveBlock()).toBe(true);
    expect(deferActiveBlockToNextWeek(JUL6 + 2 * 86_400_000)).toBe(true);
    expect(getStoredProgram().some(d => d.id === 99)).toBe(true);
    expect(getPlanState().pendingActivation?.block.startDate).toBe('2026-07-13');
  });
});

describe('activation is one-directional: a future start always waits', () => {
  it('queues a future-dated block even when nothing is running', () => {
    const r = activateProposal(makeProposal({ startDate: '2026-07-13' }), null, JUL6);
    expect(r.started).toBe(false);
    expect(getActiveBlockInfo()).toBeNull();
    expect(getPlanState().pendingActivation?.block.startDate).toBe('2026-07-13');
    expect(getActivePhase(JUL6)).toBeNull();
  });

  it('installs immediately when the start date is today or past', () => {
    const r = activateProposal(makeProposal({ startDate: '2026-07-06' }), null, JUL6);
    expect(r.started).toBe(true);
    expect(getActiveBlockInfo()).not.toBeNull();
  });
});

describe('coach decisions live on the active block', () => {
  it('records accept/decline per adjustment, latest answer wins, and resets with the block', () => {
    activateProposal(makeProposal({ startDate: '2026-07-06' }), null, JUL6);
    expect(getCoachDecisions()).toEqual([]);
    recordCoachDecision('1:bench:add-set', false, JUL6 + 1);
    recordCoachDecision('1:bench:add-set', true, JUL6 + 2);
    expect(getCoachDecisions()).toEqual([{ key: '1:bench:add-set', accepted: true, at: JUL6 + 2 }]);
    completeActiveBlock(makeRetro('x'), JUL6 + 10);
    expect(getCoachDecisions()).toEqual([]);
    expect(getLatestCompletedBlock()?.coachDecisions).toHaveLength(1);
  });
});


describe('a goal nobody chose is not a prescription source (audit F2)', () => {
  it('a migrated plan has no planned goal until a wizard block joins it', () => {
    const now = JUL6;
    localStorage.setItem('liftlog_plan', JSON.stringify({
      version: 1, updatedAt: now,
      plans: [{ id: 'm', goal: 'hypertrophy', origin: 'migrated', status: 'active', createdAt: now,
        blocks: [{ id: 'f', name: 'Foundation training', focus: 'hypertrophy', startDate: '2026-06-01', phases: [], openEnded: true, program: [], intent: '', progression: '', status: 'active', activatedAt: now }] }],
    }));
    expect(getPlannedGoal()).toBeNull();
    expect(getTrainingGoal()).toBe('general');
    // Activating a wizard block with the same goal appends it to the migrated
    // plan — and THAT is the choice.
    activateProposal(makeProposal({ goal: 'hypertrophy', startDate: '2026-07-06' }), null, JUL6);
    expect(getPlannedGoal()).toBe('hypertrophy');
  });

  it('a migrated plan is built around a neutral placeholder goal', async () => {
    await clearIDB();
    const id = await createSession(1, 1, JUL6 - 86_400_000);
    await addSetLog(id, 'leg-press', 1, 100, 10);
    await completeSession(id, JUL6 - 86_400_000 + 3_600_000);
    expect(await ensureJourneyMigrated()).toBe(true);
    expect(getActivePlan()?.goal).toBe('general');
    expect(getPlannedGoal()).toBeNull();
  });
});

describe('strength records (1RMs + goals)', () => {
  it('starts empty and reports nothing to sync', () => {
    expect(getStrengthState()).toEqual({ maxes: [], goals: [] });
    expect(getOneRepMax('bench')).toBeNull();
    expect(planStateHasContent(getPlanState())).toBe(false);
  });

  it('stores one max per exercise and bumps the document clock so it syncs', () => {
    const before = getPlanState().updatedAt;
    saveOneRepMax({ exerciseId: 'bench', weight: 225, source: 'tested', date: '2026-06-01' }, JUN1);
    expect(getOneRepMax('bench')).toMatchObject({ weight: 225, source: 'tested', updatedAt: JUN1 });
    expect(getPlanState().updatedAt).toBeGreaterThan(before);
    expect(planStateHasContent(getPlanState())).toBe(true);

    // a re-entry replaces, never duplicates
    saveOneRepMax({ exerciseId: 'bench', weight: 235, source: 'estimated', date: '2026-07-06' }, JUL6);
    expect(getStrengthState().maxes).toHaveLength(1);
    expect(getOneRepMax('bench')!.weight).toBe(235);

    removeOneRepMax('bench');
    expect(getOneRepMax('bench')).toBeNull();
  });

  it('keeps a goal\'s creation date across retargets', () => {
    saveStrengthGoal('bench', 275, JUN1);
    saveStrengthGoal('bench', 300, JUL6);
    expect(getStrengthGoal('bench')).toEqual({ exerciseId: 'bench', targetWeight: 300, createdAt: JUN1 });
    expect(getStrengthState().goals).toHaveLength(1);
    removeStrengthGoal('bench');
    expect(getStrengthGoal('bench')).toBeNull();
  });

  it('rides the LWW document merge like the profile does', () => {
    saveOneRepMax({ exerciseId: 'bench', weight: 225, source: 'tested', date: '2026-06-01' }, JUN1);
    const server = { ...getPlanState(), strength: { maxes: [], goals: [{ exerciseId: 'squat', targetWeight: 405, createdAt: JUL6 }] }, updatedAt: JUL6 };
    expect(mergeServerPlanState(server)).toBe(true);
    expect(getOneRepMax('bench')).toBeNull();
    expect(getStrengthGoal('squat')!.targetWeight).toBe(405);
  });
});

describe('what a published plan\'s loading rules read', () => {
  const NOW = JUN1 + 8 * 86_400_000;
  const snapshot = buildSnapshot([], []);

  it('replays every started block, the running one last', () => {
    activateProposal(makeProposal({ templateId: 'barbell-basics' }), null, JUN1);
    activateProposal(makeProposal({ startDate: '2026-07-06', templateId: 'tiered-strength' }), null, JUL6);
    const ctx = getLoadingContext(snapshot, getStoredProgram(), 1, JUL6)!;
    expect(ctx.blocks.map(b => b.startDate)).toEqual(['2026-06-01', '2026-07-06']);
    expect(getLatestTemplateId()).toBe('tiered-strength');
  });

  it('knows which week it is, and says nothing outside a scheduled block', () => {
    expect(getActiveWeek(NOW)).toBeNull();
    expect(getLoadingContext(snapshot, [], 1, NOW)).toBeNull();
    activateProposal(makeProposal(), null, JUN1);
    expect(getActiveWeek(NOW)).toBe(1);
    expect(getActiveWeek(JUN1 + 40 * 86_400_000)).toBeNull();
  });
});
