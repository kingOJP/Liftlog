import { useState } from 'react';
import type { Exercise } from '../data/program';
import { laterLabel } from '../data/program';
import { parseDose } from '../data/dosage';
import { GRIP_INFO, LIMB_INFO, TECHNIQUE_INFO } from '../data/variations';
import { variationOptionsFor } from '../data/variationOptions';
import './DayEditView.css';

interface Props {
  exercise: Exercise;
  /** the coach's own suggestion for this slot, used when a field is left blank */
  suggested?: { sets: number; repLow?: number; repHigh?: number } | null;
  onChange: (patch: Partial<Exercise>) => void;
}

/**
 * Sets × rep range for one program slot, plus who drives its progression.
 * Shared by the day editor and the quick-workout picker so a lifter who wants
 * 5 × 5 can say so anywhere a slot exists — before this, a slot's dose could
 * only ever come from the plan (or a brand-new exercise's create form).
 * Typed numbers go through parseDose, the one validator, and mark the slot's
 * range as the user's own (`rangeSource: 'user'`).
 */
export default function SlotDoseEditor({ exercise, suggested, onChange }: Props) {
  const [sets, setSets] = useState(String(exercise.sets));
  const [low, setLow] = useState(exercise.repLow == null ? '' : String(exercise.repLow));
  const [high, setHigh] = useState(exercise.repHigh == null ? '' : String(exercise.repHigh));
  const manual = exercise.progression === 'manual';
  // Which variations this exercise can be prescribed with — the same table the
  // workout card reads (grip only where the implement allows it, a side only
  // where one arm or leg can work alone). Extensions (drop sets etc.) are a
  // logging-time decision. A pin the exercise no longer offers stays clearable.
  // A pin becomes part of the slot's name: "Single Arm Seated Cable Row".
  const options = variationOptionsFor(exercise.id, exercise.name, exercise);
  const techniques = options.techniques;
  const grips = options.grips;
  const limbs = options.limbs;
  // Choosing how to do it also calls off the plan's own mid-block change.
  const vary = (v: Pick<Exercise, 'technique' | 'grip' | 'limb'>) => onChange({ ...v, later: undefined });
  const later = laterLabel(exercise);

  function commit(nextSets = sets, nextLow = low, nextHigh = high) {
    const fallback = suggested ? { sets: suggested.sets, repLow: suggested.repLow, repHigh: suggested.repHigh } : null;
    const dose = parseDose(nextSets, nextLow, nextHigh, fallback);
    const typedRange = nextLow.trim() !== '' || nextHigh.trim() !== '';
    onChange({
      sets: dose.sets,
      repLow: dose.repLow,
      repHigh: dose.repHigh,
      ...(typedRange ? { rangeSource: 'user' as const } : {}),
    });
  }

  return (
    <div className="slot-dose">
      <div className="add-exercise-nums">
        <label className="num-label">
          <span>Sets</span>
          <input
            className="day-edit-num-input" type="number" inputMode="numeric" min={1} max={8}
            value={sets}
            onChange={e => setSets(e.target.value)}
            onBlur={() => commit()}
          />
        </label>
        <label className="num-label">
          <span>Rep low</span>
          <input
            className="day-edit-num-input" type="number" inputMode="numeric" min={1}
            value={low}
            placeholder={suggested?.repLow == null ? '—' : String(suggested.repLow)}
            onChange={e => setLow(e.target.value)}
            onBlur={() => commit()}
          />
        </label>
        <label className="num-label">
          <span>Rep high</span>
          <input
            className="day-edit-num-input" type="number" inputMode="numeric" min={1}
            value={high}
            placeholder={suggested?.repHigh == null ? '—' : String(suggested.repHigh)}
            onChange={e => setHigh(e.target.value)}
            onBlur={() => commit()}
          />
        </label>
      </div>
      <div className="slot-progression" role="radiogroup" aria-label="Who drives this slot's progression">
        <button
          type="button"
          className={`setup-chip${!manual ? ' setup-chip--active' : ''}`}
          role="radio"
          aria-checked={!manual}
          onClick={() => onChange({ progression: 'coach' })}
        >
          Coach progression
        </button>
        <button
          type="button"
          className={`setup-chip${manual ? ' setup-chip--active' : ''}`}
          role="radio"
          aria-checked={manual}
          onClick={() => onChange({ progression: 'manual' })}
        >
          My own
        </button>
      </div>
      {(techniques.length > 0 || grips.length > 0 || limbs.length > 0) && (
        <div className="slot-variation">
          {techniques.length > 0 && (
            <div className="slot-variation-row" role="radiogroup" aria-label="Rep style">
              <span className="slot-variation-label">Reps</span>
              <div className="slot-variation-chips">
                <button
                  type="button" role="radio" aria-checked={exercise.technique == null}
                  className={`var-chip${exercise.technique == null ? ' var-chip--on' : ''}`}
                  onClick={() => vary({ technique: undefined })}
                >
                  Straight
                </button>
                {techniques.map(t => (
                  <button
                    key={t} type="button" role="radio" aria-checked={exercise.technique === t}
                    className={`var-chip${exercise.technique === t ? ' var-chip--on' : ''}`}
                    title={TECHNIQUE_INFO[t].blurb}
                    onClick={() => vary({ technique: t })}
                  >
                    {TECHNIQUE_INFO[t].label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {grips.length > 0 && (
            <div className="slot-variation-row" role="radiogroup" aria-label="Grip">
              <span className="slot-variation-label">Grip</span>
              <div className="slot-variation-chips">
                <button
                  type="button" role="radio" aria-checked={exercise.grip == null}
                  className={`var-chip${exercise.grip == null ? ' var-chip--on' : ''}`}
                  onClick={() => vary({ grip: undefined })}
                >
                  Standard
                </button>
                {grips.map(g => (
                  <button
                    key={g} type="button" role="radio" aria-checked={exercise.grip === g}
                    className={`var-chip${exercise.grip === g ? ' var-chip--on' : ''}`}
                    onClick={() => vary({ grip: g })}
                  >
                    {GRIP_INFO[g].label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {limbs.length > 0 && (
            <div className="slot-variation-row" role="radiogroup" aria-label="Side">
              <span className="slot-variation-label">Side</span>
              <div className="slot-variation-chips">
                <button
                  type="button" role="radio" aria-checked={exercise.limb == null}
                  className={`var-chip${exercise.limb == null ? ' var-chip--on' : ''}`}
                  onClick={() => vary({ limb: undefined })}
                >
                  {options.defaultLimb ? LIMB_INFO[options.defaultLimb].label : 'Both'}
                </button>
                {limbs.map(l => (
                  <button
                    key={l} type="button" role="radio" aria-checked={exercise.limb === l}
                    className={`var-chip${exercise.limb === l ? ' var-chip--on' : ''}`}
                    onClick={() => vary({ limb: l })}
                  >
                    {LIMB_INFO[l].label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {later && (
        <div className="slot-later">
          <span>{later}</span>
          <button type="button" className="var-chip" onClick={() => onChange({ later: undefined })}>
            Don't change it
          </button>
        </div>
      )}
      <p className="slot-dose-hint">
        {manual
          ? 'No chip, no targets — last time’s weight is pre-filled and the rest is yours.'
          : 'The coach prescribes each set from your history and this range.'}
        {exercise.technique || exercise.grip || exercise.limb
          ? ' The slot is named for this variation, sets default to it, and the coach reads only sessions done the same way.'
          : ''}
      </p>
    </div>
  );
}
