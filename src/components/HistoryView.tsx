import { useState, useEffect } from 'react';
import type { WorkoutDay } from '../data/program';
import { getExerciseName } from '../data/programStore';
import { unitFor } from '../data/exercises';
import { SHARED_DAY_ID } from '../data/share';
import { isQuickWorkout } from '../data/quickWorkout';
import { isSideDay } from '../data/sidePrograms';
import { loadTrainingSnapshot } from '../data/analytics';
import { fmtWeight } from '../data/units';
import type { Session, SetLog } from '../db/database';
import { TECHNIQUE_INFO, isExtension, variationLabel } from '../data/variations';
import './HistoryView.css';

// "paused · close grip" — how a set was done; an extension's kind is its label already
function setTag(s: SetLog): string | null {
  return variationLabel({ technique: isExtension(s.technique) ? undefined : s.technique, grip: s.grip, limb: s.limb });
}

interface Props {
  program: WorkoutDay[];
  onBack: () => void;
  onEditSession: (sessionId: number, dayId: number) => void;
}

interface HistoryEntry {
  session: Session;
  sets: SetLog[];
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function HistoryView({ program, onBack, onEditSession }: Props) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadTrainingSnapshot().then(snapshot => {
      if (cancelled) return;
      // allSetsBySession so warm-ups show in history (they're excluded from
      // metrics, but the user logged them and wants to see them here).
      setEntries(snapshot.sessions.map(session => ({
        session,
        sets: snapshot.allSetsBySession.get(session.id!) ?? [],
      })));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="history-view">
      <header className="history-header">
        <button className="back-btn" onClick={onBack} aria-label="Back to dashboard">&#8592;</button>
        <span className="history-title">History</span>
      </header>

      <div className="history-list">
        {loading && <p className="history-empty">Loading…</p>}

        {!loading && entries.length === 0 && (
          <p className="history-empty">No workouts logged yet.</p>
        )}

        {entries.map(({ session, sets }) => {
          const day = program.find(d => d.id === session.dayId);
          const isExpanded = expandedId === session.id;

          const exerciseOrder = day?.exercises.map(e => e.id) ?? [];
          const grouped = sets.reduce<Record<string, SetLog[]>>((acc, s) => {
            (acc[s.exerciseId] ??= []).push(s);
            return acc;
          }, {});
          const orderedExercises = [
            ...exerciseOrder.filter(id => grouped[id]),
            ...Object.keys(grouped).filter(id => !exerciseOrder.includes(id)),
          ];

          const toggle = () => setExpandedId(isExpanded ? null : (session.id ?? null));

          // The header is the one real button; the detail (with its own Edit
          // button) sits beside it rather than inside a role="button" container.
          return (
            <div key={session.id} className={`history-card${isExpanded ? ' expanded' : ''}`}>
              <button
                type="button"
                className="history-card-header"
                aria-expanded={isExpanded}
                onClick={toggle}
              >
                <div className="history-card-left">
                  <span className="history-date">{formatDate(session.completedAt ?? session.startedAt)}</span>
                  <span className="history-day-label">
                    {day
                      ? [day.label, day.muscleGroups].filter(Boolean).join(' — ')
                      : isQuickWorkout(session.dayId)
                        ? 'Quick workout'
                        : session.dayId === SHARED_DAY_ID
                          ? 'Shared workout'
                          : isSideDay(session.dayId) ? 'Workout' : `Day ${session.dayId}`}
                  </span>
                  <span className="history-summary">
                    {orderedExercises.length} exercise{orderedExercises.length !== 1 ? 's' : ''} · {sets.filter(s => !s.warmup).length} sets
                    {session.note ? ' · 📝' : ''}
                  </span>
                </div>
                <span className="history-chevron" aria-hidden="true">{isExpanded ? '▲' : '▼'}</span>
              </button>

              {isExpanded && (
                <div className="history-detail">
                  {session.note && <p className="history-note">{session.note}</p>}
                  {orderedExercises.map(exId => (
                    <div key={exId} className="history-exercise">
                      <span className="history-ex-name">{getExerciseName(exId)}</span>
                      <div className="history-sets">
                        {(grouped[exId] ?? []).map((s, i) => (
                          <div key={i} className={`history-set-row${s.warmup ? ' history-set-row--warmup' : ''}${isExtension(s.technique) ? ' history-set-row--ext' : ''}`}>
                            <span className="history-set-num">
                              {isExtension(s.technique) ? `↳ ${TECHNIQUE_INFO[s.technique!].short}` : `Set ${s.setNumber}`}
                            </span>
                            {unitFor(exId) === 'seconds' ? (
                              <span className="history-set-reps">{s.reps} sec</span>
                            ) : (
                              <>
                                <span className="history-set-weight">{fmtWeight(s.weight)}</span>
                                <span className="history-set-reps">{s.reps} reps</span>
                              </>
                            )}
                            {s.warmup && <span className="history-set-warmup">warm-up</span>}
                            {setTag(s) && <span className="history-set-tag">{setTag(s)}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  <button
                    className="edit-session-btn"
                    onClick={() => onEditSession(session.id!, session.dayId)}
                  >
                    Edit Session
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
