import { useState } from 'react';
import { estimatedMinutesFor } from '../data/coach';
import {
  getSidePrograms, moveSideDay, startSideProgram, updateSideProgram,
} from '../data/sidePrograms';
import type { SideProgram } from '../data/sidePrograms';
import { restartBlocker } from '../data/planStore';
import Icon from './Icon';
import './JourneyView.css';
import './SideProgramView.css';

interface Props {
  /** the program to manage, or null to put a new one together by hand */
  programId: string | null;
  onBack: () => void;
  onCreated: (id: string) => void;
  onAddDay: (program: SideProgram) => void;
  onEditDay: (dayId: number) => void;
  /** called after a stored change (so the app can refresh and push a sync) */
  onChanged: () => void;
}

/** A program that runs beside the main one: its name, its days, and stopping it. */
export default function SideProgramView({ programId, onBack, onCreated, onAddDay, onEditDay, onChanged }: Props) {
  // Every write goes straight to the store, so a render reads it back from there.
  const [, setRevision] = useState(0);
  const program = programId ? getSidePrograms().find(p => p.id === programId) ?? null : null;
  const [name, setName] = useState(program?.name ?? '');
  const [light, setLight] = useState(program?.light ?? false);
  const blocker = program?.status === 'stopped' ? restartBlocker(program) : null;

  function changed() {
    setRevision(r => r + 1);
    onChanged();
  }

  function handleName(value: string) {
    setName(value);
    // Stored as it is typed: iOS doesn't blur the field when Back is tapped.
    if (program && value.trim()) updateSideProgram(program.id, { name: value.trim() });
  }

  function handleLight(value: boolean) {
    setLight(value);
    if (program) { updateSideProgram(program.id, { light: value }); changed(); }
  }

  function handleCreate() {
    // Null when another device's second program arrived meanwhile: Journey shows it
    const created = startSideProgram({ name, light });
    if (!created) { onBack(); return; }
    onChanged();
    onCreated(created.id);
  }

  function setStatus(status: SideProgram['status']) {
    if (!program) return;
    if (status === 'removed' && !window.confirm(`Remove ${program.name}? Your logged workouts are kept.`)) return;
    updateSideProgram(program.id, { status });
    changed();
    if (status === 'removed') onBack();
  }

  function handleBack() {
    if (program) onChanged(); // the name is stored per keystroke but synced once, here
    onBack();
  }

  return (
    <div className="journey-view">
      <header className="journey-header">
        <button className="back-btn" onClick={handleBack} aria-label="Back">&#8592;</button>
        <span className="journey-title">{program ? program.name : 'Second program'}</span>
      </header>

      <div className="journey-body">
        <section className="journey-section">
          {!program && (
            <p className="journey-hint">
              Runs next to your main program with its own days, for example two mobility days beside a
              strength block. Starting or finishing a block doesn't change it.
            </p>
          )}
          <label className="journey-label" htmlFor="side-name">Name</label>
          <input
            id="side-name"
            className="side-name-input"
            type="text"
            value={name}
            onChange={e => handleName(e.target.value)}
            placeholder="e.g. Mobility"
          />
          <label className="side-light">
            <input type="checkbox" checked={light} onChange={e => handleLight(e.target.checked)} />
            <span>
              <span className="side-light-title">Easy or mobility work</span>
              <span className="journey-hint">
                Leaves these sets out of your weekly muscle volume, so the coach doesn't trim lifting to make room for them.
              </span>
            </span>
          </label>
          {!program && (
            <button className="journey-primary-btn" onClick={handleCreate} disabled={!name.trim()}>
              Create program
            </button>
          )}
        </section>

        {program && (
          <>
            <section className="journey-section">
              <span className="journey-label">Days</span>
              {program.days.length === 0 && (
                <p className="journey-hint">No days yet. Add one and it shows up next to your main workouts.</p>
              )}
              {program.days.map((day, i) => (
                <div className="side-day" key={day.id}>
                  <button className="side-day-main" onClick={() => onEditDay(day.id)} aria-label={`Edit ${day.label}`}>
                    <span className="side-day-name">{day.label}{day.muscleGroups && ` — ${day.muscleGroups}`}</span>
                    <span className="journey-hint">
                      {day.exercises.length} exercise{day.exercises.length === 1 ? '' : 's'} · ~{estimatedMinutesFor(day)} min
                    </span>
                  </button>
                  <button className="side-day-move" disabled={i === 0} aria-label={`Move ${day.label} earlier`}
                    onClick={() => { moveSideDay(program.id, day.id, -1); changed(); }}>▲</button>
                  <button className="side-day-move" disabled={i === program.days.length - 1} aria-label={`Move ${day.label} later`}
                    onClick={() => { moveSideDay(program.id, day.id, 1); changed(); }}>▼</button>
                </div>
              ))}
              <button className="journey-secondary-btn side-add-day" onClick={() => onAddDay(program)}>
                <Icon name="plus" size={16} strokeWidth={2} /> Add a day
              </button>
            </section>

            <section className="journey-section">
              {program.status === 'active' ? (
                <>
                  <p className="journey-hint">It runs until you stop it. You can start it again any time.</p>
                  <button className="journey-secondary-btn" onClick={() => setStatus('stopped')}>Stop this program</button>
                </>
              ) : (
                <>
                  <p className="journey-hint">Stopped. Its days are off your dashboard and your logged workouts are kept.</p>
                  {blocker && <p className="journey-hint">{blocker}</p>}
                  <div className="journey-actions">
                    <button className="journey-primary-btn" disabled={blocker != null} onClick={() => setStatus('active')}>Start it again</button>
                    <button className="journey-secondary-btn journey-secondary-btn--muted" onClick={() => setStatus('removed')}>Remove</button>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
