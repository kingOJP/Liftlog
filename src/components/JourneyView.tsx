import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { loadTrainingSnapshot } from '../data/analytics';
import type { TrainingSnapshot } from '../data/analytics';
import {
  PHASE_INFO, blockEndTs, blockEnded, blockTitle, blockWeekIndex, currentPhase, goalLabel, nextBlockStart, parsePlanDate,
} from '../data/plan';
import type { BlockRetrospective, TrainingBlock, TrainingPlan } from '../data/plan';
import {
  canDeferActiveBlock, completeActiveBlock, deferActiveBlockToNextWeek, getPlanState,
  getProfileOrDefault, getStrengthState, getTrainingGoal, getTrainingProfile,
  saveTrainingProfile, startPendingActivation, cancelPendingActivation, planHasChosenGoal, renameActiveBlock,
} from '../data/planStore';
import { computeBlockRetrospective } from '../data/retrospective';
import { effectiveExperience, experienceSuggestion, experienceSuggestionText } from '../data/experience';
import { bestLoggedMax, currentMax, etaLabel, goalProgress, projectGoal, strengthTrend } from '../data/strength';
import { getSidePrograms } from '../data/sidePrograms';
import { getExerciseLibrary, getExerciseName, getStoredProgram } from '../data/programStore';
import { fmtWeight, toDisplay } from '../data/units';
import './JourneyView.css';

interface Props {
  onBack: () => void;
  /** open the plan wizard; `replaceCurrent` = start now instead of after the running block */
  onPlanNew: (replaceCurrent?: boolean) => void;
  /** open the Strength screen (1RMs + goals), optionally on one lift */
  onViewStrength: (exerciseId?: string) => void;
  /** plan a second program to run beside the main one */
  onPlanSecond: () => void;
  /** open a program that runs beside the main one */
  onOpenSideProgram: (id: string) => void;
  /** called after any stored change (so the app can push a sync) */
  onChanged: () => void;
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function blockDateRange(block: TrainingBlock): string {
  const start = new Date(`${block.startDate}T00:00:00`).getTime();
  const end = block.status === 'completed'
    ? (block.retrospective?.to ?? block.completedAt ?? null)
    : blockEndTs(block);
  return end ? `${fmtDate(start)} – ${fmtDate(end)}` : `since ${fmtDate(start)}`;
}

function Retro({ retro }: { retro: BlockRetrospective }) {
  const gains = retro.strength.filter(s => s.changePct > 0).slice(0, 3);
  return (
    <div className="retro">
      <div className="retro-stats">
        <div className="retro-stat">
          <span className="retro-stat-value">{retro.sessionsCompleted}</span>
          <span className="retro-stat-label">workouts</span>
        </div>
        {retro.adherencePct != null && (
          <div className="retro-stat">
            <span className="retro-stat-value">{retro.adherencePct}%</span>
            <span className="retro-stat-label">adherence</span>
          </div>
        )}
        {retro.avgSessionMinutes != null && (
          <div className="retro-stat">
            <span className="retro-stat-value">{retro.avgSessionMinutes}m</span>
            <span className="retro-stat-label">avg session</span>
          </div>
        )}
      </div>
      {retro.summary.map((line, i) => (
        <p className="retro-line" key={i}>{line}</p>
      ))}
      {gains.length > 0 && (
        <div className="retro-lifts">
          {gains.map(g => (
            <div className="retro-lift" key={g.exerciseId}>
              <span className="retro-lift-name">{g.name}</span>
              <span className="retro-lift-change">+{g.changePct.toFixed(1)}% e1RM</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function JourneyView({ onBack, onPlanNew, onPlanSecond, onViewStrength, onOpenSideProgram, onChanged }: Props) {
  const [refresh, setRefresh] = useState(0);
  const [snapshot, setSnapshot] = useState<TrainingSnapshot | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [justWrapped, setJustWrapped] = useState<BlockRetrospective | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadTrainingSnapshot().then(s => { if (!cancelled) setSnapshot(s); });
    return () => { cancelled = true; };
  }, []);

  const state = useMemo(() => getPlanState(), [refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const activePlan = state.plans.find(p => p.status === 'active') ?? null;
  const activeBlock = activePlan?.blocks.find(b => b.status === 'active') ?? null;
  const pending = state.pendingActivation ?? null;
  const canDefer = canDeferActiveBlock();

  async function startPendingNow() {
    if (!window.confirm('Start the new block today instead of waiting for its start date?')) return;
    await startPendingActivation(Date.now(), { force: true });
    setRefresh(r => r + 1);
    onChanged();
  }

  function cancelPending() {
    if (!window.confirm('Cancel the scheduled block? Nothing has been installed yet — your current training stays as it is, and you can plan a new block any time.')) return;
    if (cancelPendingActivation()) {
      setRefresh(r => r + 1);
      onChanged();
    }
  }

  function deferToNextWeek() {
    if (!window.confirm('Restore your previous workouts for the rest of this week? The new block will start next Monday instead.')) return;
    if (deferActiveBlockToNextWeek()) {
      setRefresh(r => r + 1);
      onChanged();
    }
  }

  const completedBlocks: { plan: TrainingPlan; block: TrainingBlock }[] = state.plans
    .flatMap(plan => plan.blocks.filter(b => b.status === 'completed').map(block => ({ plan, block })))
    .sort((a, b) => (b.block.completedAt ?? 0) - (a.block.completedAt ?? 0));

  function toggle(id: string) {
    setExpanded(prev => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function wrapUpBlock() {
    if (!activeBlock || !snapshot) return;
    const ended = blockEnded(activeBlock);
    if (!ended && !window.confirm('End this block early? The coach will review it and you can plan the next one.')) return;
    const retro = computeBlockRetrospective(activeBlock, snapshot);
    completeActiveBlock(retro);
    setJustWrapped(retro);
    setRefresh(r => r + 1);
    onChanged();
  }

  // Experience is self-reported at onboarding but keeps learning from data.
  // When logged training clearly outranks the stored level, offer the bump.
  const profile = useMemo(() => getTrainingProfile(), [refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const expSuggestion = useMemo(
    () => (profile ? experienceSuggestion(profile, snapshot) : null),
    [profile, snapshot],
  );

  function acceptExperienceBump() {
    if (!profile || !expSuggestion) return;
    saveTrainingProfile({ ...profile, experience: expSuggestion.to });
    setRefresh(r => r + 1);
    onChanged();
  }

  const ended = activeBlock ? blockEnded(activeBlock) : false;
  const phase = activeBlock ? currentPhase(activeBlock) : null;
  const week = activeBlock ? Math.max(0, blockWeekIndex(activeBlock)) + 1 : 0;

  // One program beside the main one, and only beside one
  const sidePrograms = getSidePrograms().filter(p => p.status !== 'removed');
  const canAddProgram = getStoredProgram().length > 0 && !sidePrograms.some(p => p.status === 'active');

  // The program's name while it is being typed; null = not editing
  const [newTitle, setNewTitle] = useState<string | null>(null);
  function saveTitle(e: FormEvent) {
    e.preventDefault();
    if (newTitle == null) return;
    renameActiveBlock(newTitle);
    setNewTitle(null);
    setRefresh(r => r + 1);
    onChanged();
  }

  // Strength targets: every 1RM goal with where the lifter stands against it.
  const strength = useMemo(() => getStrengthState(), [refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const targets = useMemo(() => {
    const experience = effectiveExperience(getProfileOrDefault(), snapshot);
    const trainingGoal = getTrainingGoal();
    return strength.goals.map(goal => {
      const stored = strength.maxes.find(m => m.exerciseId === goal.exerciseId) ?? null;
      const logged = snapshot ? bestLoggedMax(snapshot, goal.exerciseId) : null;
      const current = currentMax(stored, logged);
      const projection = current
        ? projectGoal({
            current: current.value, target: goal.targetWeight, experience, goal: trainingGoal,
            trend: snapshot ? strengthTrend(snapshot, goal.exerciseId) : null,
          })
        : null;
      return {
        goal,
        name: getExerciseLibrary().find(e => e.id === goal.exerciseId)?.name ?? getExerciseName(goal.exerciseId),
        current,
        projection,
        progress: current ? goalProgress(stored?.weight ?? current.value, current.value, goal.targetWeight) : 0,
      };
    });
  }, [strength, snapshot]);

  return (
    <div className="journey-view">
      <header className="journey-header">
        <button className="back-btn" onClick={onBack} aria-label="Back">&#8592;</button>
        <span className="journey-title">Training Journey</span>
      </header>

      <div className="journey-body">
        {expSuggestion && (
          <section className="journey-section journey-nudge">
            <span className="journey-label">Level up</span>
            <p className="journey-nudge-text">{experienceSuggestionText(expSuggestion)}</p>
            <div className="journey-actions">
              <button className="journey-primary-btn" onClick={acceptExperienceBump}>
                Update to {expSuggestion.to.charAt(0).toUpperCase() + expSuggestion.to.slice(1)}
              </button>
            </div>
          </section>
        )}

        {pending && (
          <section className="journey-section journey-section--accent">
            <span className="journey-label">Up next</span>
            <div className="journey-block-name">{pending.block.title || `${goalLabel(pending.goal)} block`}</div>
            <div className="journey-block-dates">
              Starts {new Date(`${pending.block.startDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              {' '}· {pending.block.phases.length} weeks
            </div>
            <p className="journey-hint">
              {activeBlock
                ? 'Your current training keeps running until then — the new workouts install on the start date, and the outgoing block gets its review at the same time.'
                : 'The workouts install on the start date. Changed your mind? Cancel it and plan again — nothing has been installed yet.'}
            </p>
            <div className="journey-actions">
              <button className="journey-secondary-btn" onClick={startPendingNow}>
                Start it today instead
              </button>
              <button className="journey-secondary-btn journey-secondary-btn--muted" onClick={cancelPending}>
                Cancel this block
              </button>
            </div>
          </section>
        )}

        {justWrapped && (
          <section className="journey-section journey-section--accent">
            <span className="journey-label">Block review</span>
            <Retro retro={justWrapped} />
            <button className="journey-primary-btn" onClick={() => onPlanNew()}>
              Plan the next block
            </button>
          </section>
        )}

        {activePlan && activeBlock && !justWrapped ? (
          <section className="journey-section">
            <span className="journey-label">{planHasChosenGoal(activePlan) ? `${goalLabel(activePlan.goal)} · active block` : 'Your training so far'}</span>
            {newTitle == null ? (
              <div className="journey-name-row">
                <div className="journey-block-name">{blockTitle(activeBlock)}</div>
                <button className="journey-rename" onClick={() => setNewTitle(activeBlock.title ?? '')}>
                  {activeBlock.title ? 'Rename' : 'Name it'}
                </button>
              </div>
            ) : (
              <form className="journey-name-row" onSubmit={saveTitle}>
                <input className="journey-name-input" type="text" aria-label="Program name" autoFocus
                  value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder={activeBlock.name} />
                <button className="journey-rename" type="submit">Save</button>
              </form>
            )}
            <div className="journey-block-dates">{blockDateRange(activeBlock)}</div>

            {activeBlock.openEnded ? (
              <p className="journey-hint">
                Open-ended training — week {week}. Plan your first structured block to get
                phased progression, scheduled deloads and end-of-block reviews.
              </p>
            ) : (
              <>
                <div className="journey-week-row">
                  {activeBlock.phases.map((p, i) => (
                    <div
                      className={`journey-week journey-week--${p}${i === week - 1 && !ended ? ' journey-week--now' : ''}`}
                      key={i}
                    >
                      <span className="journey-week-num">W{i + 1}</span>
                      <span className="journey-week-phase">{PHASE_INFO[p].label}</span>
                    </div>
                  ))}
                </div>
                {phase && !ended && (
                  <p className="journey-hint">{PHASE_INFO[phase].blurb}.</p>
                )}
              </>
            )}

            <div className="journey-intent">
              <span className="journey-intent-label">Coaching intent</span>
              <p>{activeBlock.intent}</p>
              <span className="journey-intent-label">Progression</span>
              <p>{activeBlock.progression}</p>
              {activePlan.goalNotes && (
                <>
                  <span className="journey-intent-label">Your notes</span>
                  <p>{activePlan.goalNotes}</p>
                </>
              )}
            </div>

            {ended ? (
              <button className="journey-primary-btn" onClick={wrapUpBlock} disabled={!snapshot}>
                Block complete — review it
              </button>
            ) : (
              <div className="journey-actions">
                <button className="journey-primary-btn" onClick={() => onPlanNew()}>
                  {activeBlock.openEnded ? 'Plan my first block'
                    : pending ? 'Plan a different next block' : 'Plan the next block'}
                </button>
                {!activeBlock.openEnded && (
                  <>
                    {!pending && (
                      <p className="journey-hint">
                        Starts {fmtDate(parsePlanDate(nextBlockStart(activeBlock))!.getTime())}, once this
                        block is done. Your current workouts don't change until then.
                      </p>
                    )}
                    <button className="journey-secondary-btn journey-secondary-btn--muted" onClick={() => onPlanNew(true)}>
                      Replace this block
                    </button>
                    <button className="journey-secondary-btn journey-secondary-btn--muted" onClick={wrapUpBlock} disabled={!snapshot}>
                      End early &amp; review
                    </button>
                  </>
                )}
              </div>
            )}

            {!ended && canDefer && (
              <button className="journey-text-btn" onClick={deferToNextWeek}>
                Started this too early? Finish the week on your previous workouts
              </button>
            )}
          </section>
        ) : !justWrapped && (
          <section className="journey-section">
            <span className="journey-label">No active block</span>
            <p className="journey-hint">
              {pending
                ? 'A block is scheduled above. Planning again replaces it with the new one.'
                : state.plans.length === 0
                  ? 'Tell the coach your goal and it designs a complete training plan around your history — you review and adjust everything before it starts.'
                  : 'Your last block is wrapped up. Everything it taught the coach feeds the next one.'}
            </p>
            <button className="journey-primary-btn" onClick={() => onPlanNew()}>
              {pending ? 'Plan a different block' : state.plans.length === 0 ? 'Create my training plan' : 'Plan the next block'}
            </button>
          </section>
        )}

        {(canAddProgram || sidePrograms.length > 0) && <section className="journey-section">
          <span className="journey-label">Running alongside</span>
          {sidePrograms.length > 0 ? (
            <div className="journey-targets">
              {sidePrograms.map(p => (
                <button className="journey-target" key={p.id} onClick={() => onOpenSideProgram(p.id)}>
                  <div className="journey-target-head">
                    <span className="journey-target-name">{p.name}</span>
                    <span className="journey-target-nums">
                      {p.status === 'active' ? `${p.days.length} day${p.days.length === 1 ? '' : 's'} a week` : 'Stopped'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="journey-hint">
              Run a second program next to this one, on its own days. It does a different job from your main
              program, and it keeps going when a block ends.
            </p>
          )}
          {canAddProgram && (
            <button className="journey-secondary-btn" onClick={onPlanSecond}>
              Add a program
            </button>
          )}
        </section>}

        <section className="journey-section">
          <span className="journey-label">Strength targets</span>
          {targets.length > 0 ? (
            <div className="journey-targets">
              {targets.map(t => (
                <button className="journey-target" key={t.goal.exerciseId} onClick={() => onViewStrength(t.goal.exerciseId)}>
                  <div className="journey-target-head">
                    <span className="journey-target-name">{t.name}</span>
                    <span className="journey-target-nums">
                      {t.current ? `${toDisplay(t.current.value)} → ` : ''}{fmtWeight(t.goal.targetWeight)}
                    </span>
                  </div>
                  <div className="journey-target-track">
                    <div className="journey-target-fill" style={{ width: `${Math.round(t.progress * 100)}%` }} />
                  </div>
                  <span className="journey-target-eta">
                    {t.projection
                      ? t.projection.feasibility === 'reached'
                        ? 'Reached — test it and log the single'
                        : `${etaLabel(t.projection)} at ${t.projection.basis === 'observed' ? 'your recent pace' : 'a typical pace'}`
                      : 'Enter a 1RM to get an estimate'}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="journey-hint">
              Know your maxes? Enter a 1RM and the coach prescribes your working weights as a percentage of
              it. Set a target and it estimates how long the climb will take.
            </p>
          )}
          <button className="journey-secondary-btn" onClick={() => onViewStrength()}>
            {targets.length > 0 || strength.maxes.length > 0 ? '1RMs & goals' : 'Enter a 1RM or set a goal'}
          </button>
        </section>

        {completedBlocks.length > 0 && (
          <section className="journey-section">
            <span className="journey-label">Completed blocks</span>
            <div className="journey-past-list">
              {completedBlocks.map(({ plan, block }) => (
                <div className="journey-past" key={block.id}>
                  <button className="journey-past-head" onClick={() => toggle(block.id)}>
                    <div className="journey-past-title">
                      <span className="journey-past-name">{blockTitle(block)}</span>
                      <span className="journey-past-dates">{goalLabel(plan.goal)} · {blockDateRange(block)}</span>
                    </div>
                    <span className="journey-past-chevron">{expanded.has(block.id) ? '▾' : '▸'}</span>
                  </button>
                  {expanded.has(block.id) && (
                    block.retrospective
                      ? <Retro retro={block.retrospective} />
                      : <p className="journey-hint">No review was recorded for this block.</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
