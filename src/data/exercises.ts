import type { MuscleGroup, MuscleHead, MovementPattern, Equipment, WeightType, MeasureUnit } from './taxonomy';

export interface ExerciseDef {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup | null;
  secondaryMuscles: [MuscleGroup | null, MuscleGroup | null, MuscleGroup | null];
  /** movement family (see taxonomy.ts MovementPattern) — field name kept as
   *  `workoutType` for wire/schema compatibility. */
  workoutType: MovementPattern | null;
  equipment: Equipment | null;
  weightType: WeightType | null;
  /** how a set is counted — omitted means 'reps' (the case for all barbell,
   *  dumbbell and machine work). Only isometric holds and carries set this. */
  unit?: MeasureUnit;
}

export const EXERCISES: ExerciseDef[] = [
  // Chest
  { id: 'incline-barbell-press',    name: 'Incline Barbell Press',            primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press',            equipment: 'Bench',             weightType: 'Barbell'    },
  { id: 'dumbbell-bench-press',     name: 'Dumbbell Bench Press',             primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press',            equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'cable-fly',                name: 'Cable Fly',                        primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', null, null],            workoutType: 'Fly',              equipment: 'Cable Machine',     weightType: 'Machine'    },

  // Delts
  { id: 'seated-db-overhead-press', name: 'Seated Dumbbell Overhead Press',   primaryMuscle: 'Delts',       secondaryMuscles: ['Triceps', null, null],          workoutType: 'Vertical Press',            equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'barbell-overhead-press',   name: 'Barbell Overhead Press',           primaryMuscle: 'Delts',       secondaryMuscles: ['Triceps', null, null],          workoutType: 'Vertical Press',            equipment: 'Squat Rack',        weightType: 'Barbell'    },
  { id: 'cable-lateral-raises',     name: 'Cable Lateral Raises',             primaryMuscle: 'Delts',       secondaryMuscles: [null, null, null],               workoutType: 'Lateral Raise',    equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'dumbbell-lateral-raises',  name: 'Dumbbell Lateral Raises',          primaryMuscle: 'Delts',       secondaryMuscles: [null, null, null],               workoutType: 'Lateral Raise',    equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'face-pulls',               name: 'Face Pulls',                       primaryMuscle: 'Delts',       secondaryMuscles: ['Upper Back', 'Traps', null],    workoutType: 'Face Pull',        equipment: 'Cable Machine',     weightType: 'Machine'    },

  // Upper Back
  { id: 'bent-over-db-row',         name: 'Bent Over Dumbbell Rows',         primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Delts', 'Biceps'],      workoutType: 'Row',              equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'barbell-rows',             name: 'Barbell Rows',                     primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Biceps', null],         workoutType: 'Row',              equipment: 'None',              weightType: 'Barbell'    },

  // Lats
  { id: 'lat-pull-down',            name: 'Lat Pull Down',                    primaryMuscle: 'Lats',        secondaryMuscles: ['Upper Back', 'Biceps', null],   workoutType: 'Pull Down',        equipment: 'Cable Machine',     weightType: 'Machine'    },
  // 'Pull Over', not 'Pull Down' — the joint action (straight-elbow shoulder
  // extension) matches Dumbbell Pullover exactly; the cable vs. dumbbell
  // difference is equipment, not movement. No elbow flexion means no biceps
  // assist, unlike a true (bent-elbow) pulldown.
  { id: 'straight-arm-pulldowns',   name: 'Straight Arm Pull Downs',          primaryMuscle: 'Lats',        secondaryMuscles: ['Upper Back', null, null],       workoutType: 'Pull Over',        equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'weighted-pull-ups',        name: 'Weighted Pull Ups',                primaryMuscle: 'Lats',        secondaryMuscles: ['Upper Back', 'Biceps', null],   workoutType: 'Pull Up',          equipment: 'Pull Up Bar',       weightType: 'Bodyweight' },

  // Lower Back
  { id: 'back-extensions',          name: 'Back Extensions',                  primaryMuscle: 'Lower Back',  secondaryMuscles: ['Glutes', null, null],           workoutType: 'Hip Hinge',        equipment: 'None',              weightType: 'Bodyweight' },

  // Triceps
  { id: 'overhead-tricep-ext',      name: 'Overhead Tricep Extension',        primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'tricep-cable-pushdown',    name: 'Tricep Cable Pushdown',            primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'cable-pushdown',           name: 'Cable Pushdown',                   primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'cable-kick-backs',         name: 'Cable Kick Backs',                 primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Cable Machine',     weightType: 'Machine'    },

  // Biceps
  { id: 'incline-db-curls',         name: 'Incline Dumbbell Curls',           primaryMuscle: 'Biceps',      secondaryMuscles: [null, null, null],               workoutType: 'Curl',             equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'hammer-curls',             name: 'Hammer Curls',                     primaryMuscle: 'Biceps',      secondaryMuscles: ['Forearms', null, null],         workoutType: 'Curl',             equipment: 'None',              weightType: 'Dumbbell'   },

  // Forearms
  { id: 'reverse-curls',            name: 'Reverse Curls',                    primaryMuscle: 'Forearms',    secondaryMuscles: ['Biceps', null, null],           workoutType: 'Curl',             equipment: 'None',              weightType: 'EZ Bar'     },

  // Quads
  { id: 'leg-press',                name: 'Leg Press',                        primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Leg Press',        equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'leg-extension',            name: 'Leg Extension',                    primaryMuscle: 'Quads',       secondaryMuscles: [null, null, null],               workoutType: 'Leg Extension',    equipment: 'Machine',           weightType: 'Machine'    },

  // Hamstrings
  { id: 'romanian-deadlifts',       name: 'Romanian Deadlifts',               primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Glutes', 'Lower Back', null],   workoutType: 'Hip Hinge',        equipment: 'None',              weightType: 'Barbell'    },

  // Glutes
  { id: 'hip-thrusts',              name: 'Hip Thrusts',                      primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', null, null],       workoutType: 'Hip Thrust',       equipment: 'Bench',             weightType: 'Barbell'    },

  // Calves
  { id: 'seated-calf-raises',       name: 'Seated Calf Raises',               primaryMuscle: 'Calves',      secondaryMuscles: [null, null, null],               workoutType: 'Calf Raise',       equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'standing-calf-raises',     name: 'Standing Calf Raises',             primaryMuscle: 'Calves',      secondaryMuscles: [null, null, null],               workoutType: 'Calf Raise',       equipment: 'None',              weightType: 'Barbell'    },

  // ── Catalog expansion ────────────────────────────────────────────────────────
  // Curated additions vetted through the same ExerciseDef pipeline as the
  // originals: canonical slug IDs, normalized names, full muscle/pattern/
  // equipment classification, deduped against everything above. They exist
  // primarily to give the substitution engine (data/substitution.ts) a deep
  // candidate pool; an exercise only joins the user's library when it is
  // actually swapped into the program (addToExerciseLibrary).

  // Chest
  { id: 'flat-barbell-bench-press', name: 'Flat Barbell Bench Press',         primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press',            equipment: 'Bench',             weightType: 'Barbell'    },
  { id: 'incline-dumbbell-press',   name: 'Incline Dumbbell Press',           primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press',            equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'machine-chest-press',      name: 'Machine Chest Press',              primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press',            equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'pec-deck-fly',             name: 'Pec Deck Fly',                     primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', null, null],            workoutType: 'Fly',              equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'dumbbell-fly',             name: 'Dumbbell Fly',                     primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', null, null],            workoutType: 'Fly',              equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'weighted-dips',            name: 'Weighted Dips',                    primaryMuscle: 'Chest',       secondaryMuscles: ['Triceps', 'Delts', null],       workoutType: 'Dip',              equipment: 'Dip Station',       weightType: 'Bodyweight' },
  { id: 'push-ups',                 name: 'Push Ups',                         primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press',            equipment: 'None',              weightType: 'Bodyweight' },

  // Delts
  { id: 'machine-shoulder-press',   name: 'Machine Shoulder Press',           primaryMuscle: 'Delts',       secondaryMuscles: ['Triceps', null, null],          workoutType: 'Vertical Press',            equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'machine-lateral-raise',    name: 'Machine Lateral Raise',            primaryMuscle: 'Delts',       secondaryMuscles: [null, null, null],               workoutType: 'Lateral Raise',    equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'reverse-pec-deck',         name: 'Reverse Pec Deck',                 primaryMuscle: 'Delts',       secondaryMuscles: ['Upper Back', 'Traps', null],    workoutType: 'Reverse Fly',      equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'dumbbell-rear-delt-fly',   name: 'Dumbbell Rear Delt Fly',           primaryMuscle: 'Delts',       secondaryMuscles: ['Upper Back', 'Traps', null],    workoutType: 'Reverse Fly',      equipment: 'Bench',             weightType: 'Dumbbell'   },

  // Traps
  { id: 'barbell-shrugs',           name: 'Barbell Shrugs',                   primaryMuscle: 'Traps',       secondaryMuscles: ['Forearms', null, null],         workoutType: 'Shrug',            equipment: 'None',              weightType: 'Barbell'    },
  { id: 'dumbbell-shrugs',          name: 'Dumbbell Shrugs',                  primaryMuscle: 'Traps',       secondaryMuscles: ['Forearms', null, null],         workoutType: 'Shrug',            equipment: 'None',              weightType: 'Dumbbell'   },

  // Upper Back
  { id: 'seated-cable-row',         name: 'Seated Cable Row',                 primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Biceps', null],         workoutType: 'Row',              equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'chest-supported-row',      name: 'Chest Supported Row',              primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Biceps', null],         workoutType: 'Row',              equipment: 'Machine',           weightType: 'Machine'    },
  { id: 't-bar-row',                name: 'T-Bar Row',                        primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Biceps', null],         workoutType: 'Row',              equipment: 'Machine',           weightType: 'Barbell'    },

  // Lats
  { id: 'chin-ups',                 name: 'Chin Ups',                         primaryMuscle: 'Lats',        secondaryMuscles: ['Biceps', 'Upper Back', null],   workoutType: 'Pull Up',          equipment: 'Pull Up Bar',       weightType: 'Bodyweight' },
  { id: 'dumbbell-pullover',        name: 'Dumbbell Pullover',                primaryMuscle: 'Lats',        secondaryMuscles: ['Chest', null, null],            workoutType: 'Pull Over',        equipment: 'Bench',             weightType: 'Dumbbell'   },

  // Posterior chain
  { id: 'conventional-deadlift',    name: 'Conventional Deadlift',            primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', 'Lower Back', 'Traps'], workoutType: 'Hip Hinge',   equipment: 'None',              weightType: 'Barbell'    },
  { id: 'good-mornings',            name: 'Good Mornings',                    primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Glutes', 'Lower Back', null],   workoutType: 'Hip Hinge',        equipment: 'Squat Rack',        weightType: 'Barbell'    },
  { id: 'dumbbell-rdl',             name: 'Dumbbell Romanian Deadlift',       primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Glutes', 'Lower Back', null],   workoutType: 'Hip Hinge',        equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'seated-leg-curl',          name: 'Seated Leg Curl',                  primaryMuscle: 'Hamstrings',  secondaryMuscles: [null, null, null],               workoutType: 'Leg Curl',         equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'lying-leg-curl',           name: 'Lying Leg Curl',                   primaryMuscle: 'Hamstrings',  secondaryMuscles: [null, null, null],               workoutType: 'Leg Curl',         equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'cable-pull-through',       name: 'Cable Pull Through',               primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', 'Lower Back', null], workoutType: 'Hip Hinge',      equipment: 'Cable Machine',     weightType: 'Machine'    },

  // Quads
  { id: 'barbell-back-squat',       name: 'Barbell Back Squat',               primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', 'Lower Back'], workoutType: 'Squat',      equipment: 'Squat Rack',        weightType: 'Barbell'    },
  { id: 'hack-squat',               name: 'Hack Squat',                       primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', null, null],           workoutType: 'Squat',            equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'smith-machine-squat',      name: 'Smith Machine Squat',              primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Squat',            equipment: 'Smith Machine',     weightType: 'Machine'    },
  { id: 'goblet-squat',             name: 'Goblet Squat',                     primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', null, null],           workoutType: 'Squat',            equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'bulgarian-split-squat',    name: 'Bulgarian Split Squat',            primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Lunge',            equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'walking-lunges',           name: 'Walking Lunges',                   primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Lunge',            equipment: 'None',              weightType: 'Dumbbell'   },

  // Calves
  { id: 'leg-press-calf-raise',     name: 'Leg Press Calf Raise',             primaryMuscle: 'Calves',      secondaryMuscles: [null, null, null],               workoutType: 'Calf Raise',       equipment: 'Machine',           weightType: 'Machine'    },

  // Biceps
  { id: 'ez-bar-curls',             name: 'EZ Bar Curls',                     primaryMuscle: 'Biceps',      secondaryMuscles: ['Forearms', null, null],         workoutType: 'Curl',             equipment: 'None',              weightType: 'EZ Bar'     },
  { id: 'preacher-curls',           name: 'Preacher Curls',                   primaryMuscle: 'Biceps',      secondaryMuscles: [null, null, null],               workoutType: 'Curl',             equipment: 'Machine',           weightType: 'EZ Bar'     },
  { id: 'cable-curls',              name: 'Cable Curls',                      primaryMuscle: 'Biceps',      secondaryMuscles: ['Forearms', null, null],         workoutType: 'Curl',             equipment: 'Cable Machine',     weightType: 'Machine'    },

  // Triceps
  { id: 'skull-crushers',           name: 'Skull Crushers',                   primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Bench',             weightType: 'EZ Bar'     },
  { id: 'close-grip-bench-press',   name: 'Close Grip Bench Press',           primaryMuscle: 'Triceps',     secondaryMuscles: ['Chest', 'Delts', null],         workoutType: 'Horizontal Press',            equipment: 'Bench',             weightType: 'Barbell'    },

  // Abs
  { id: 'cable-crunch',             name: 'Cable Crunch',                     primaryMuscle: 'Abs',         secondaryMuscles: [null, null, null],               workoutType: 'Crunch',           equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'hanging-leg-raise',        name: 'Hanging Leg Raise',                primaryMuscle: 'Abs',         secondaryMuscles: ['Forearms', null, null],         workoutType: 'Crunch',           equipment: 'Pull Up Bar',       weightType: 'Bodyweight' },
  { id: 'machine-crunch',           name: 'Machine Crunch',                   primaryMuscle: 'Abs',         secondaryMuscles: [null, null, null],               workoutType: 'Crunch',           equipment: 'Machine',           weightType: 'Machine'    },

  // Forearms
  { id: 'wrist-curls',              name: 'Wrist Curls',                      primaryMuscle: 'Forearms',    secondaryMuscles: [null, null, null],               workoutType: 'Curl',             equipment: 'Bench',             weightType: 'Dumbbell'   },

  // ── Athletic / sport-support layer ──────────────────────────────────────────
  // Unilateral force production, tendon loading, pelvic stability, trunk
  // anti-rotation and shoulder balance: the work that transfers to endurance
  // and field sports but that a hypertrophy catalog has no reason to carry.

  // Unilateral lower body — single-leg force and side-to-side symmetry
  { id: 'dumbbell-step-up',         name: 'Dumbbell Step Up',                 primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Lunge',            equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'single-leg-rdl',           name: 'Single Leg Romanian Deadlift',     primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Glutes', 'Lower Back', null],   workoutType: 'Hip Hinge',        equipment: 'None',              weightType: 'Dumbbell'   },

  // Hip abductors / adductors — pelvic control on every running stride
  { id: 'hip-abduction',            name: 'Hip Abduction',                    primaryMuscle: 'Abductors',   secondaryMuscles: ['Glutes', null, null],           workoutType: 'Abduction',        equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'banded-hip-abduction',     name: 'Banded Hip Abduction',             primaryMuscle: 'Abductors',   secondaryMuscles: ['Glutes', null, null],           workoutType: 'Abduction',        equipment: 'None',              weightType: 'Resistance Band' },

  // Tendon / calf — soleus and gastroc load tolerance for running
  { id: 'single-leg-calf-raise',    name: 'Single Leg Calf Raise',            primaryMuscle: 'Calves',      secondaryMuscles: [null, null, null],               workoutType: 'Calf Raise',       equipment: 'None',              weightType: 'Bodyweight' },

  // Plyometrics — rate of force development and tendon stiffness
  { id: 'pogo-hops',                name: 'Pogo Hops',                        primaryMuscle: 'Calves',      secondaryMuscles: [null, null, null],               workoutType: 'Jump',             equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'box-jump',                 name: 'Box Jump',                         primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Calves', null],       workoutType: 'Jump',             equipment: 'None',              weightType: 'Bodyweight' },

  // Trunk — anti-rotation and isometric bracing rather than spinal flexion
  // Pallof press and dead bug both resist rotation (the app already tags
  // both 'Anti-Rotation'); side plank and Copenhagen plank both resist
  // lateral flexion. Obliques are the prime mover for both — a front plank
  // stays on Abs since it resists extension, not rotation.
  { id: 'pallof-press',             name: 'Pallof Press',                     primaryMuscle: 'Obliques',    secondaryMuscles: [null, null, null],               workoutType: 'Anti-Rotation',    equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'dead-bug',                 name: 'Dead Bug',                         primaryMuscle: 'Obliques',    secondaryMuscles: ['Abs', null, null],              workoutType: 'Anti-Rotation',    equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'plank',                    name: 'Plank',                            primaryMuscle: 'Abs',         secondaryMuscles: [null, null, null],               workoutType: 'Plank',            equipment: 'None',              weightType: 'Bodyweight', unit: 'seconds' },
  { id: 'side-plank',               name: 'Side Plank',                       primaryMuscle: 'Obliques',    secondaryMuscles: ['Abductors', null, null],        workoutType: 'Plank',            equipment: 'None',              weightType: 'Bodyweight', unit: 'seconds' },
  { id: 'copenhagen-plank',         name: 'Copenhagen Plank',                 primaryMuscle: 'Adductors',   secondaryMuscles: ['Obliques', null, null],         workoutType: 'Plank',            equipment: 'Bench',             weightType: 'Bodyweight', unit: 'seconds' },
  { id: 'farmer-carry',             name: 'Farmer Carry',                     primaryMuscle: 'Traps',       secondaryMuscles: ['Forearms', 'Abs', null],        workoutType: 'Carry',            equipment: 'None',              weightType: 'Dumbbell',   unit: 'seconds' },

  // Shoulder rotation / posterior cuff — the swim's insurance policy
  { id: 'db-external-rotation',     name: 'Dumbbell External Rotation',       primaryMuscle: 'Delts',       secondaryMuscles: [null, null, null],               workoutType: 'Rotation',         equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'db-y-raise',               name: 'Prone Dumbbell Y Raise',           primaryMuscle: 'Delts',       secondaryMuscles: ['Upper Back', 'Traps', null],    workoutType: 'Reverse Fly',      equipment: 'Bench',             weightType: 'Dumbbell'   },

  // ── Kettlebell staples ───────────────────────────────────────────────────────
  // Genuinely kettlebell-distinct movements — ballistic hip-hinge, offset
  // loading, unilateral pressing/rowing/carrying — rather than duplicating
  // moves the dumbbell/barbell catalog already covers just to say "Kettlebell."
  // Every entry needs no equipment beyond the bell itself.
  { id: 'kettlebell-swing',                  name: 'Kettlebell Swing',                    primaryMuscle: 'Glutes', secondaryMuscles: ['Hamstrings', 'Lower Back', null], workoutType: 'Hip Hinge',      equipment: 'None', weightType: 'Kettlebell' },
  { id: 'kettlebell-goblet-squat',           name: 'Kettlebell Goblet Squat',              primaryMuscle: 'Quads',  secondaryMuscles: ['Glutes', null, null],             workoutType: 'Squat',          equipment: 'None', weightType: 'Kettlebell' },
  { id: 'kettlebell-single-arm-press',       name: 'Kettlebell Overhead Press',           primaryMuscle: 'Delts',  secondaryMuscles: ['Triceps', null, null],            workoutType: 'Vertical Press', equipment: 'None', weightType: 'Kettlebell' },
  { id: 'kettlebell-single-arm-row',         name: 'Kettlebell Row',                        primaryMuscle: 'Upper Back', secondaryMuscles: ['Lats', 'Biceps', null],       workoutType: 'Row',            equipment: 'None', weightType: 'Kettlebell' },
  // Anti-lateral-flexion loading, carried on one side only — a genuinely
  // different Obliques stimulus from the isometric holds (Pallof press, side
  // plank) that are otherwise the muscle's only coverage.
  { id: 'kettlebell-suitcase-carry',         name: 'Single Arm Farmer Carry (Suitcase)',   primaryMuscle: 'Obliques', secondaryMuscles: ['Traps', 'Forearms', null],  workoutType: 'Carry',          equipment: 'None', weightType: 'Kettlebell', unit: 'seconds' },
  { id: 'kettlebell-front-rack-lunge',       name: 'Kettlebell Front-Rack Reverse Lunge',  primaryMuscle: 'Quads',  secondaryMuscles: ['Glutes', 'Hamstrings', null],     workoutType: 'Lunge',          equipment: 'None', weightType: 'Kettlebell' },
  // Floor-to-standing sequence pressing the bell overhead throughout — no
  // single prime mover, but the limiting factor start to finish is resisting
  // rotation/lateral flexion as the base changes, the same demand as Pallof
  // press and dead bug, so it's classified there rather than by any one
  // transitional position (the overhead lockout, the lunge, the bridge).
  { id: 'kettlebell-turkish-get-up',         name: 'Kettlebell Turkish Get-Up',            primaryMuscle: 'Obliques', secondaryMuscles: ['Delts', 'Glutes', null],    workoutType: 'Anti-Rotation',  equipment: 'None', weightType: 'Kettlebell' },

  // ── Library expansion (December 2026 audit) ─────────────────────────────────
  // Taken from an external exercise catalogue (ACE / JEFIT / ExerciseLibrary
  // cross-checks), deduped against everything above and mapped onto this
  // app's closed vocabularies. Three rules decided what counted as new:
  //   • a different implement or body position that changes the loading is a
  //     new exercise (floor press vs bench press, standing vs seated press);
  //   • a different GRIP is not — it is a set variation (variations.ts), so
  //     wide/close/neutral pull-downs, underhand rows, reverse-grip pushdowns
  //     and diamond push-ups are logged as Lat Pull Down / Barbell Rows /
  //     Cable Pushdown / Push Ups with a grip;
  //   • a one-limb version of the same machine movement is not either
  //     (single-arm pushdown, single-leg leg press).
  // Assisted machines, cardio, mobility drills, Olympic lifts, throws and
  // conditioning drills were left out: see docs/exercise-library-audit-2026-12.md.

  // Chest
  { id: 'decline-barbell-bench-press', name: 'Decline Barbell Bench Press',  primaryMuscle: 'Chest',       secondaryMuscles: ['Triceps', 'Delts', null],       workoutType: 'Horizontal Press', equipment: 'Bench',             weightType: 'Barbell'    },
  { id: 'decline-dumbbell-press',   name: 'Decline Dumbbell Press',           primaryMuscle: 'Chest',       secondaryMuscles: ['Triceps', 'Delts', null],       workoutType: 'Horizontal Press', equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'dumbbell-floor-press',     name: 'Dumbbell Floor Press',             primaryMuscle: 'Chest',       secondaryMuscles: ['Triceps', 'Delts', null],       workoutType: 'Horizontal Press', equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'smith-machine-bench-press', name: 'Smith Machine Bench Press',       primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press', equipment: 'Smith Machine',     weightType: 'Machine'    },
  { id: 'incline-machine-chest-press', name: 'Incline Machine Chest Press',   primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press', equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'standing-cable-chest-press', name: 'Standing Cable Chest Press',     primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press', equipment: 'Cable Machine',     weightType: 'Machine'    },
  // Hands raised on a bench — the push-up's regression, and the easier lift
  // the regression flow (needsRegression) can offer after repeated misses.
  { id: 'incline-push-ups',         name: 'Incline Push Ups',                 primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press', equipment: 'Bench',             weightType: 'Bodyweight' },
  { id: 'decline-push-ups',         name: 'Decline Push Ups',                 primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', 'Triceps', null],       workoutType: 'Horizontal Press', equipment: 'Bench',             weightType: 'Bodyweight' },
  { id: 'archer-push-ups',          name: 'Archer Push Ups',                  primaryMuscle: 'Chest',       secondaryMuscles: ['Triceps', 'Delts', null],       workoutType: 'Horizontal Press', equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'incline-dumbbell-fly',     name: 'Incline Dumbbell Fly',             primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', null, null],            workoutType: 'Fly',              equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'low-to-high-cable-fly',    name: 'Low-to-High Cable Fly',            primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', null, null],            workoutType: 'Fly',              equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'high-to-low-cable-fly',    name: 'High-to-Low Cable Fly',            primaryMuscle: 'Chest',       secondaryMuscles: ['Delts', null, null],            workoutType: 'Fly',              equipment: 'Cable Machine',     weightType: 'Machine'    },

  // Back
  { id: 'pendlay-row',              name: 'Pendlay Row',                      primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Biceps', 'Lower Back'], workoutType: 'Row',              equipment: 'None',              weightType: 'Barbell'    },
  { id: 'chest-supported-db-row',   name: 'Chest Supported Dumbbell Row',     primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Biceps', 'Delts'],      workoutType: 'Row',              equipment: 'Bench',             weightType: 'Dumbbell'   },
  // Any low bar will do, so it isn't tied to a rack — and a pull-up's regression.
  { id: 'inverted-row',             name: 'Inverted Row',                     primaryMuscle: 'Upper Back',  secondaryMuscles: ['Lats', 'Biceps', null],         workoutType: 'Row',              equipment: 'Pull Up Bar',       weightType: 'Bodyweight' },
  // Bird dog resists rotation from all fours — classified alongside dead bug,
  // but the spinal extensors hold the position, so it files under Lower Back.
  { id: 'bird-dog',                 name: 'Bird Dog',                         primaryMuscle: 'Lower Back',  secondaryMuscles: ['Glutes', 'Obliques', null],     workoutType: 'Anti-Rotation',    equipment: 'None',              weightType: 'Bodyweight' },

  // Shoulders
  { id: 'standing-db-shoulder-press', name: 'Standing Dumbbell Shoulder Press', primaryMuscle: 'Delts',     secondaryMuscles: ['Triceps', 'Traps', null],       workoutType: 'Vertical Press',   equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'arnold-press',             name: 'Arnold Press',                     primaryMuscle: 'Delts',       secondaryMuscles: ['Triceps', null, null],          workoutType: 'Vertical Press',   equipment: 'Bench',             weightType: 'Dumbbell'   },
  // A landmine is a barbell anchored at one end; the vocabulary has no
  // landmine equipment, and nothing beyond the bar is needed.
  { id: 'landmine-press',           name: 'Half-Kneeling Landmine Press',     primaryMuscle: 'Delts',       secondaryMuscles: ['Triceps', 'Chest', 'Obliques'], workoutType: 'Vertical Press',   equipment: 'None',              weightType: 'Barbell'    },
  { id: 'push-press',               name: 'Push Press',                       primaryMuscle: 'Delts',       secondaryMuscles: ['Triceps', 'Quads', 'Glutes'],   workoutType: 'Vertical Press',   equipment: 'Squat Rack',        weightType: 'Barbell'    },
  { id: 'cable-rear-delt-fly',      name: 'Cable Rear Delt Fly',              primaryMuscle: 'Delts',       secondaryMuscles: ['Upper Back', 'Traps', null],    workoutType: 'Reverse Fly',      equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'band-pull-apart',          name: 'Band Pull Apart',                  primaryMuscle: 'Delts',       secondaryMuscles: ['Upper Back', 'Traps', null],    workoutType: 'Reverse Fly',      equipment: 'None',              weightType: 'Resistance Band' },

  // Biceps / forearms
  { id: 'barbell-curl',             name: 'Barbell Curl',                     primaryMuscle: 'Biceps',      secondaryMuscles: ['Forearms', null, null],         workoutType: 'Curl',             equipment: 'None',              weightType: 'Barbell'    },
  { id: 'dumbbell-curl',            name: 'Dumbbell Curl',                    primaryMuscle: 'Biceps',      secondaryMuscles: ['Forearms', null, null],         workoutType: 'Curl',             equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'machine-preacher-curl',    name: 'Machine Preacher Curl',            primaryMuscle: 'Biceps',      secondaryMuscles: [null, null, null],               workoutType: 'Curl',             equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'concentration-curl',       name: 'Concentration Curl',               primaryMuscle: 'Biceps',      secondaryMuscles: [null, null, null],               workoutType: 'Curl',             equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'bayesian-cable-curl',      name: 'Bayesian Cable Curl',              primaryMuscle: 'Biceps',      secondaryMuscles: [null, null, null],               workoutType: 'Curl',             equipment: 'Cable Machine',     weightType: 'Machine'    },
  // Wrist extension, the counterpart to Wrist Curls. 'Curl' is the closest
  // pattern the vocabulary has for a wrist movement (Wrist Curls use it too).
  { id: 'reverse-wrist-curls',      name: 'Reverse Wrist Curls',              primaryMuscle: 'Forearms',    secondaryMuscles: [null, null, null],               workoutType: 'Curl',             equipment: 'Bench',             weightType: 'Dumbbell'   },

  // Triceps
  { id: 'overhead-db-tricep-ext',   name: 'Overhead Dumbbell Tricep Extension', primaryMuscle: 'Triceps',   secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'seated-ez-bar-overhead-ext', name: 'Seated EZ Bar Overhead Extension', primaryMuscle: 'Triceps',   secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Bench',             weightType: 'EZ Bar'     },
  { id: 'dumbbell-skull-crushers',  name: 'Dumbbell Skull Crushers',          primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'dumbbell-kickbacks',       name: 'Dumbbell Tricep Kickbacks',        primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'machine-tricep-extension', name: 'Machine Tricep Extension',         primaryMuscle: 'Triceps',     secondaryMuscles: [null, null, null],               workoutType: 'Tricep Extension', equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'bench-dips',               name: 'Bench Dips',                       primaryMuscle: 'Triceps',     secondaryMuscles: ['Chest', 'Delts', null],         workoutType: 'Dip',              equipment: 'Bench',             weightType: 'Bodyweight' },

  // Quads
  { id: 'front-squat',              name: 'Front Squat',                      primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Upper Back', null],   workoutType: 'Squat',            equipment: 'Squat Rack',        weightType: 'Barbell'    },
  { id: 'zercher-squat',            name: 'Zercher Squat',                    primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Upper Back', 'Lower Back'], workoutType: 'Squat',      equipment: 'Squat Rack',        weightType: 'Barbell'    },
  // The specialty bar's cambered handles put the bar on the back without the
  // shoulder rotation a straight bar demands; still a barbell on a rack.
  { id: 'safety-bar-squat',         name: 'Safety Bar Squat',                 primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', 'Lower Back'], workoutType: 'Squat',      equipment: 'Squat Rack',        weightType: 'Barbell'    },
  { id: 'dumbbell-squat',           name: 'Dumbbell Squat',                   primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', null, null],           workoutType: 'Squat',            equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'belt-squat',               name: 'Belt Squat',                       primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Adductors', null],    workoutType: 'Squat',            equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'sissy-squat',              name: 'Sissy Squat',                      primaryMuscle: 'Quads',       secondaryMuscles: [null, null, null],               workoutType: 'Squat',            equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'pistol-squat',             name: 'Pistol Squat',                     primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Squat',            equipment: 'None',              weightType: 'Bodyweight' },
  // Knee extension under the lifter's own weight with the hip extended — the
  // bodyweight answer to the leg extension, and a quad-tendon staple.
  { id: 'reverse-nordic-curl',      name: 'Reverse Nordic Curl',              primaryMuscle: 'Quads',       secondaryMuscles: [null, null, null],               workoutType: 'Leg Extension',    equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'forward-lunges',           name: 'Forward Lunges',                   primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Lunge',            equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'reverse-lunges',           name: 'Reverse Lunges',                   primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Lunge',            equipment: 'None',              weightType: 'Dumbbell'   },
  // Adductors take the stretch and the push back to centre on the working leg.
  { id: 'lateral-lunges',           name: 'Lateral Lunges',                   primaryMuscle: 'Adductors',   secondaryMuscles: ['Quads', 'Glutes', null],        workoutType: 'Lunge',            equipment: 'None',              weightType: 'Dumbbell'   },

  // Posterior chain
  { id: 'sumo-deadlift',            name: 'Sumo Deadlift',                    primaryMuscle: 'Glutes',      secondaryMuscles: ['Adductors', 'Quads', 'Hamstrings'], workoutType: 'Hip Hinge',  equipment: 'None',              weightType: 'Barbell'    },
  { id: 'stiff-leg-deadlift',       name: 'Stiff-Leg Deadlift',               primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Glutes', 'Lower Back', null],   workoutType: 'Hip Hinge',        equipment: 'None',              weightType: 'Barbell'    },
  // A hex bar loads like a barbell (and earns the heavy-axial tier) but sits
  // the load at the hips' sides, so the quads share far more of the work.
  { id: 'trap-bar-deadlift',        name: 'Trap Bar Deadlift',                primaryMuscle: 'Glutes',      secondaryMuscles: ['Quads', 'Hamstrings', 'Lower Back'], workoutType: 'Hip Hinge', equipment: 'None',              weightType: 'Barbell'    },
  { id: 'kettlebell-deadlift',      name: 'Kettlebell Deadlift',              primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', 'Quads', null],    workoutType: 'Hip Hinge',        equipment: 'None',              weightType: 'Kettlebell' },
  { id: 'standing-leg-curl',        name: 'Standing Leg Curl',                primaryMuscle: 'Hamstrings',  secondaryMuscles: [null, null, null],               workoutType: 'Leg Curl',         equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'nordic-hamstring-curl',    name: 'Nordic Hamstring Curl',            primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Calves', null, null],           workoutType: 'Leg Curl',         equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'glute-ham-raise',          name: 'Glute Ham Raise',                  primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Glutes', 'Calves', null],       workoutType: 'Leg Curl',         equipment: 'Machine',           weightType: 'Bodyweight' },
  { id: 'sliding-leg-curl',         name: 'Sliding Leg Curl',                 primaryMuscle: 'Hamstrings',  secondaryMuscles: ['Glutes', null, null],           workoutType: 'Leg Curl',         equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'dumbbell-hip-thrust',      name: 'Dumbbell Hip Thrust',              primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', null, null],       workoutType: 'Hip Thrust',       equipment: 'Bench',             weightType: 'Dumbbell'   },
  { id: 'hip-thrust-machine',       name: 'Hip Thrust Machine',               primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', null, null],       workoutType: 'Hip Thrust',       equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'glute-bridge',             name: 'Glute Bridge',                     primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', null, null],       workoutType: 'Hip Thrust',       equipment: 'None',              weightType: 'Bodyweight' },

  // Hip abductors / adductors
  { id: 'cable-hip-abduction',      name: 'Cable Hip Abduction',              primaryMuscle: 'Abductors',   secondaryMuscles: ['Glutes', null, null],           workoutType: 'Abduction',        equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'lateral-band-walk',        name: 'Lateral Band Walk',                primaryMuscle: 'Abductors',   secondaryMuscles: ['Glutes', null, null],           workoutType: 'Abduction',        equipment: 'None',              weightType: 'Resistance Band' },
  { id: 'clamshell',                name: 'Clamshell',                        primaryMuscle: 'Abductors',   secondaryMuscles: ['Glutes', null, null],           workoutType: 'Abduction',        equipment: 'None',              weightType: 'Resistance Band' },
  // Before these, Adductors had one prime-mover exercise (Copenhagen plank, an
  // advanced hold) and no movement pattern of their own.
  { id: 'hip-adduction',            name: 'Hip Adduction',                    primaryMuscle: 'Adductors',   secondaryMuscles: [null, null, null],               workoutType: 'Adduction',        equipment: 'Machine',           weightType: 'Machine'    },
  { id: 'cable-hip-adduction',      name: 'Cable Hip Adduction',              primaryMuscle: 'Adductors',   secondaryMuscles: [null, null, null],               workoutType: 'Adduction',        equipment: 'Cable Machine',     weightType: 'Machine'    },

  // Calves
  { id: 'donkey-calf-raise',        name: 'Donkey Calf Raise',                primaryMuscle: 'Calves',      secondaryMuscles: [null, null, null],               workoutType: 'Calf Raise',       equipment: 'Machine',           weightType: 'Machine'    },

  // Abs / obliques
  { id: 'crunches',                 name: 'Crunches',                         primaryMuscle: 'Abs',         secondaryMuscles: ['Obliques', null, null],         workoutType: 'Crunch',           equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'reverse-crunches',         name: 'Reverse Crunches',                 primaryMuscle: 'Abs',         secondaryMuscles: [null, null, null],               workoutType: 'Crunch',           equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'decline-sit-ups',          name: 'Decline Sit Ups',                  primaryMuscle: 'Abs',         secondaryMuscles: ['Obliques', null, null],         workoutType: 'Crunch',           equipment: 'Bench',             weightType: 'Bodyweight' },
  // The knee-raise station's frame is the dip station's; the back pad is the
  // only difference, and the vocabulary doesn't split them.
  { id: 'captains-chair-knee-raise', name: "Captain's Chair Knee Raise", primaryMuscle: 'Abs',         secondaryMuscles: [null, null, null],               workoutType: 'Crunch',           equipment: 'Dip Station',       weightType: 'Bodyweight' },
  { id: 'hanging-knee-raise',       name: 'Hanging Knee Raise',               primaryMuscle: 'Abs',         secondaryMuscles: ['Forearms', null, null],         workoutType: 'Crunch',           equipment: 'Pull Up Bar',       weightType: 'Bodyweight' },
  // Anti-extension — the Plank pattern's job, done dynamically.
  { id: 'ab-wheel-rollout',         name: 'Ab Wheel Rollout',                 primaryMuscle: 'Abs',         secondaryMuscles: ['Lats', null, null],             workoutType: 'Plank',            equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'hollow-body-hold',         name: 'Hollow Body Hold',                 primaryMuscle: 'Abs',         secondaryMuscles: [null, null, null],               workoutType: 'Plank',            equipment: 'None',              weightType: 'Bodyweight', unit: 'seconds' },
  { id: 'cable-wood-chop',          name: 'Cable Wood Chop',                  primaryMuscle: 'Obliques',    secondaryMuscles: ['Abs', null, null],              workoutType: 'Rotation',         equipment: 'Cable Machine',     weightType: 'Machine'    },
  { id: 'russian-twist',            name: 'Russian Twist',                    primaryMuscle: 'Obliques',    secondaryMuscles: ['Abs', null, null],              workoutType: 'Rotation',         equipment: 'None',              weightType: 'Bodyweight' },
  // Lateral flexion; 'Crunch' is the vocabulary's trunk-flexion pattern.
  { id: 'dumbbell-side-bend',       name: 'Dumbbell Side Bend',               primaryMuscle: 'Obliques',    secondaryMuscles: ['Lower Back', null, null],       workoutType: 'Crunch',           equipment: 'None',              weightType: 'Dumbbell'   },

  // Carries
  { id: 'kettlebell-front-rack-carry', name: 'Kettlebell Front-Rack Carry',   primaryMuscle: 'Abs',         secondaryMuscles: ['Upper Back', 'Quads', null],    workoutType: 'Carry',            equipment: 'None',              weightType: 'Kettlebell', unit: 'seconds' },
  { id: 'overhead-carry',           name: 'Overhead Carry',                   primaryMuscle: 'Delts',       secondaryMuscles: ['Traps', 'Triceps', 'Obliques'], workoutType: 'Carry',            equipment: 'None',              weightType: 'Dumbbell',   unit: 'seconds' },

  // Jumps
  { id: 'broad-jump',               name: 'Broad Jump',                       primaryMuscle: 'Glutes',      secondaryMuscles: ['Quads', 'Hamstrings', 'Calves'], workoutType: 'Jump',            equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'jump-squat',               name: 'Jump Squat',                       primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Calves', null],       workoutType: 'Jump',             equipment: 'None',              weightType: 'Bodyweight' },  // Olympic lifts and complexes (added on request after the audit; see the audit doc)
  { id: 'hang-power-clean',         name: 'Hang Power Clean',                 primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', 'Quads', 'Traps'], workoutType: 'Olympic Lift',     equipment: 'None',              weightType: 'Barbell'    },
  { id: 'power-clean',              name: 'Power Clean',                      primaryMuscle: 'Glutes',      secondaryMuscles: ['Hamstrings', 'Quads', 'Traps'], workoutType: 'Olympic Lift',     equipment: 'None',              weightType: 'Barbell'    },
  { id: 'clean-and-jerk',           name: 'Clean and Jerk',                   primaryMuscle: 'Glutes',      secondaryMuscles: ['Quads', 'Delts', 'Traps'],      workoutType: 'Olympic Lift',     equipment: 'None',              weightType: 'Barbell'    },
  { id: 'barbell-snatch',           name: 'Barbell Snatch',                   primaryMuscle: 'Glutes',      secondaryMuscles: ['Quads', 'Traps', 'Delts'],      workoutType: 'Olympic Lift',     equipment: 'None',              weightType: 'Barbell'    },
  { id: 'kettlebell-clean-and-press', name: 'Kettlebell Clean and Press',     primaryMuscle: 'Delts',       secondaryMuscles: ['Glutes', 'Hamstrings', 'Triceps'], workoutType: 'Olympic Lift',  equipment: 'None',              weightType: 'Kettlebell' },
  { id: 'dumbbell-thruster',        name: 'Dumbbell Thruster',                primaryMuscle: 'Quads',       secondaryMuscles: ['Delts', 'Glutes', 'Triceps'],   workoutType: 'Olympic Lift',     equipment: 'None',              weightType: 'Dumbbell'   },
  { id: 'barbell-thruster',         name: 'Barbell Thruster',                 primaryMuscle: 'Quads',       secondaryMuscles: ['Delts', 'Glutes', 'Triceps'],   workoutType: 'Olympic Lift',     equipment: 'Squat Rack',        weightType: 'Barbell'    },
  // Sleds — timed like the carries (the sled's load is not logged)
  { id: 'sled-push',                name: 'Sled Push',                        primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Calves', null],       workoutType: 'Carry',            equipment: 'None',              weightType: 'Machine',    unit: 'seconds' },
  { id: 'sled-pull',                name: 'Sled Pull (Backward)',             primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Calves', null],       workoutType: 'Carry',            equipment: 'None',              weightType: 'Machine',    unit: 'seconds' },
  // Assisted machines — the stack takes weight off you, so the load is stored
  // negative (see WeightType in taxonomy.ts)
  { id: 'assisted-pull-ups',        name: 'Assisted Pull Ups',                primaryMuscle: 'Lats',        secondaryMuscles: ['Upper Back', 'Biceps', null],   workoutType: 'Pull Up',          equipment: 'Machine',           weightType: 'Assisted Machine' },
  { id: 'assisted-dips',            name: 'Assisted Dips',                    primaryMuscle: 'Chest',       secondaryMuscles: ['Triceps', 'Delts', null],       workoutType: 'Dip',              equipment: 'Machine',           weightType: 'Assisted Machine' },
  // First rungs of the bodyweight plan's ladders (planTemplates.ts)
  { id: 'negative-pull-ups',        name: 'Negative Pull Ups',                primaryMuscle: 'Lats',        secondaryMuscles: ['Upper Back', 'Biceps', null],   workoutType: 'Pull Up',          equipment: 'Pull Up Bar',       weightType: 'Bodyweight' },
  { id: 'bodyweight-squat',         name: 'Bodyweight Squat',                 primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', null, null],           workoutType: 'Squat',            equipment: 'None',              weightType: 'Bodyweight' },
  { id: 'bodyweight-split-squat',   name: 'Bodyweight Split Squat',           primaryMuscle: 'Quads',       secondaryMuscles: ['Glutes', 'Hamstrings', null],   workoutType: 'Lunge',            equipment: 'None',              weightType: 'Bodyweight' },
  // ── Functional strength (December 2026) ─────────────────────────────────────
  // Weighted work in the directions a gym program tends to skip: turning, going
  // sideways, one side at a time, carrying. Loaded movements only — a stretch or
  // a drill with no weight would be counted as a hard set for its muscle. These
  // are what the functional plans in planTemplates.ts are built from. A landmine
  // is a barbell anchored at one end, as on the half-kneeling press above.
  // Turning, and resisting a turn
  { id: 'kettlebell-around-the-world',               name: 'Kettlebell Around the World',                 primaryMuscle: 'Obliques',   secondaryMuscles: ['Abs', 'Forearms', null],                 workoutType: 'Anti-Rotation',    equipment: 'None',           weightType: 'Kettlebell' },
  // Its own exercise rather than a one-side variation: the bell still travels all
  // the way round, and balancing on the standing leg is what makes it hard.
  { id: 'single-leg-kettlebell-around-the-world',    name: 'Single Leg Kettlebell Around the World',      primaryMuscle: 'Obliques',   secondaryMuscles: ['Abductors', 'Abs', 'Forearms'],          workoutType: 'Anti-Rotation',    equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'kettlebell-halo',                           name: 'Kettlebell Halo',                             primaryMuscle: 'Delts',      secondaryMuscles: ['Obliques', 'Triceps', 'Traps'],          workoutType: 'Rotation',         equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'kettlebell-figure-eight',                   name: 'Kettlebell Figure 8',                         primaryMuscle: 'Obliques',   secondaryMuscles: ['Glutes', 'Hamstrings', 'Forearms'],      workoutType: 'Rotation',         equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'kettlebell-wood-chop',                      name: 'Kettlebell Wood Chop',                        primaryMuscle: 'Obliques',   secondaryMuscles: ['Abs', 'Delts', null],                    workoutType: 'Rotation',         equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'half-kneeling-cable-chop',                  name: 'Half-Kneeling Cable Chop',                    primaryMuscle: 'Obliques',   secondaryMuscles: ['Abs', 'Lats', null],                     workoutType: 'Rotation',         equipment: 'Cable Machine',  weightType: 'Machine' },
  { id: 'half-kneeling-cable-lift',                  name: 'Half-Kneeling Cable Lift',                    primaryMuscle: 'Obliques',   secondaryMuscles: ['Abs', 'Delts', null],                    workoutType: 'Rotation',         equipment: 'Cable Machine',  weightType: 'Machine' },
  { id: 'landmine-rotation',                         name: 'Landmine Rotation',                           primaryMuscle: 'Obliques',   secondaryMuscles: ['Abs', 'Delts', null],                    workoutType: 'Rotation',         equipment: 'None',           weightType: 'Barbell' },
  { id: 'plank-pull-through',                        name: 'Plank Pull Through',                          primaryMuscle: 'Obliques',   secondaryMuscles: ['Abs', 'Delts', null],                    workoutType: 'Anti-Rotation',    equipment: 'None',           weightType: 'Dumbbell' },
  { id: 'kettlebell-windmill',                       name: 'Kettlebell Windmill',                         primaryMuscle: 'Obliques',   secondaryMuscles: ['Delts', 'Hamstrings', 'Glutes'],         workoutType: 'Rotation',         equipment: 'None',           weightType: 'Kettlebell' },
  // Marched on the spot and counted in steps, so unlike the timed carries it logs
  // its weight.
  { id: 'kettlebell-overhead-march',                 name: 'Kettlebell Overhead March',                   primaryMuscle: 'Obliques',   secondaryMuscles: ['Delts', 'Abs', 'Traps'],                 workoutType: 'Carry',            equipment: 'None',           weightType: 'Kettlebell' },
  // Pulling and pressing one side at a time
  { id: 'renegade-row',                              name: 'Renegade Row',                                primaryMuscle: 'Upper Back', secondaryMuscles: ['Lats', 'Obliques', 'Abs'],               workoutType: 'Row',              equipment: 'None',           weightType: 'Dumbbell' },
  { id: 'single-arm-landmine-row',                   name: 'Single Arm Landmine Row',                     primaryMuscle: 'Upper Back', secondaryMuscles: ['Lats', 'Biceps', null],                  workoutType: 'Row',              equipment: 'None',           weightType: 'Barbell' },
  { id: 'split-stance-cable-row',                    name: 'Split Stance Single Arm Cable Row',           primaryMuscle: 'Upper Back', secondaryMuscles: ['Lats', 'Biceps', null],                  workoutType: 'Row',              equipment: 'Cable Machine',  weightType: 'Machine' },
  { id: 'kettlebell-bottoms-up-press',               name: 'Kettlebell Bottoms-Up Press',                 primaryMuscle: 'Delts',      secondaryMuscles: ['Triceps', 'Forearms', 'Obliques'],       workoutType: 'Vertical Press',   equipment: 'None',           weightType: 'Kettlebell' },
  // Sideways, split stance and single leg
  { id: 'cossack-squat',                             name: 'Cossack Squat',                               primaryMuscle: 'Adductors',  secondaryMuscles: ['Quads', 'Glutes', null],                 workoutType: 'Lunge',            equipment: 'None',           weightType: 'Dumbbell' },
  { id: 'lateral-step-up',                           name: 'Lateral Step Up',                             primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Abductors', null],             workoutType: 'Lunge',            equipment: 'Bench',          weightType: 'Dumbbell' },
  { id: 'curtsy-lunge',                              name: 'Curtsy Lunge',                                primaryMuscle: 'Glutes',     secondaryMuscles: ['Quads', 'Abductors', null],              workoutType: 'Lunge',            equipment: 'None',           weightType: 'Dumbbell' },
  { id: 'rotational-lunge',                          name: 'Rotational Lunge',                            primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Obliques', null],              workoutType: 'Lunge',            equipment: 'None',           weightType: 'Dumbbell' },
  { id: 'skater-squat',                              name: 'Skater Squat',                                primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Hamstrings', null],            workoutType: 'Squat',            equipment: 'None',           weightType: 'Bodyweight' },
  { id: 'split-stance-rdl',                          name: 'Split Stance Romanian Deadlift',              primaryMuscle: 'Hamstrings', secondaryMuscles: ['Glutes', 'Lower Back', null],            workoutType: 'Hip Hinge',        equipment: 'None',           weightType: 'Dumbbell' },
  { id: 'landmine-squat',                            name: 'Landmine Squat',                              primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Upper Back', null],            workoutType: 'Squat',            equipment: 'None',           weightType: 'Barbell' },
  { id: 'landmine-reverse-lunge',                    name: 'Landmine Reverse Lunge',                      primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Hamstrings', null],            workoutType: 'Lunge',            equipment: 'None',           weightType: 'Barbell' },
  { id: 'landmine-lateral-lunge',                    name: 'Landmine Lateral Lunge',                      primaryMuscle: 'Adductors',  secondaryMuscles: ['Quads', 'Glutes', null],                 workoutType: 'Lunge',            equipment: 'None',           weightType: 'Barbell' },
  { id: 'landmine-single-leg-rdl',                   name: 'Landmine Single Leg Romanian Deadlift',       primaryMuscle: 'Hamstrings', secondaryMuscles: ['Glutes', 'Lower Back', null],            workoutType: 'Hip Hinge',        equipment: 'None',           weightType: 'Barbell' },
  { id: 'zercher-lunge',                             name: 'Zercher Lunge',                               primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Upper Back', 'Abs'],           workoutType: 'Lunge',            equipment: 'Squat Rack',     weightType: 'Barbell' },
  { id: 'zercher-rotational-lunge',                  name: 'Zercher Rotational Lunge',                    primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Obliques', 'Upper Back'],      workoutType: 'Lunge',            equipment: 'Squat Rack',     weightType: 'Barbell' },
  { id: 'zercher-carry',                             name: 'Zercher Carry',                               primaryMuscle: 'Abs',        secondaryMuscles: ['Upper Back', 'Quads', 'Biceps'],         workoutType: 'Carry',            equipment: 'Squat Rack',     weightType: 'Barbell', unit: 'seconds' },
  // Explosive
  { id: 'kettlebell-clean',                          name: 'Kettlebell Clean',                            primaryMuscle: 'Glutes',     secondaryMuscles: ['Hamstrings', 'Traps', 'Forearms'],       workoutType: 'Olympic Lift',     equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'kettlebell-swing-squat-clean',              name: 'Kettlebell Swing Squat Clean',                primaryMuscle: 'Glutes',     secondaryMuscles: ['Quads', 'Hamstrings', 'Traps'],          workoutType: 'Olympic Lift',     equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'kettlebell-high-pull',                      name: 'Kettlebell High Pull',                        primaryMuscle: 'Glutes',     secondaryMuscles: ['Traps', 'Delts', 'Hamstrings'],          workoutType: 'Olympic Lift',     equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'kettlebell-snatch',                         name: 'Kettlebell Snatch',                           primaryMuscle: 'Glutes',     secondaryMuscles: ['Delts', 'Hamstrings', 'Traps'],          workoutType: 'Olympic Lift',     equipment: 'None',           weightType: 'Kettlebell' },
  { id: 'dumbbell-snatch',                           name: 'Dumbbell Snatch',                             primaryMuscle: 'Glutes',     secondaryMuscles: ['Delts', 'Quads', 'Traps'],               workoutType: 'Olympic Lift',     equipment: 'None',           weightType: 'Dumbbell' },
  { id: 'landmine-squat-to-press',                   name: 'Landmine Squat to Press',                     primaryMuscle: 'Quads',      secondaryMuscles: ['Delts', 'Glutes', 'Triceps'],            workoutType: 'Olympic Lift',     equipment: 'None',           weightType: 'Barbell' },
  { id: 'landmine-rotational-press',                 name: 'Landmine Rotational Press',                   primaryMuscle: 'Delts',      secondaryMuscles: ['Obliques', 'Glutes', 'Triceps'],         workoutType: 'Olympic Lift',     equipment: 'None',           weightType: 'Barbell' },
  { id: 'lateral-bound',                             name: 'Lateral Bound',                               primaryMuscle: 'Glutes',     secondaryMuscles: ['Abductors', 'Quads', 'Calves'],          workoutType: 'Jump',             equipment: 'None',           weightType: 'Bodyweight' },
  { id: 'split-squat-jump',                          name: 'Split Squat Jump',                            primaryMuscle: 'Quads',      secondaryMuscles: ['Glutes', 'Hamstrings', 'Calves'],        workoutType: 'Jump',             equipment: 'None',           weightType: 'Bodyweight' },
];

export const EXERCISE_MAP = new Map<string, ExerciseDef>(EXERCISES.map(e => [e.id, e]));

// The first entry of the December 2026 library expansion. Everything from it
// on is in the catalog for the substitution engine, the pickers and anyone who
// asks for it by name — but it must not quietly displace an exercise the
// planner already picked. The planner breaks score ties alphabetically, so
// without this "Archer Push Ups" outranked "Dumbbell Bench Press" for every
// intermediate chest slot purely by its first letter. selectionTier() lets
// the planner prefer the established entry on a tie; a newcomer still wins
// whenever it scores higher on the planner's own criteria.
const LIBRARY_EXPANSION_START = EXERCISES.findIndex(e => e.id === 'decline-barbell-bench-press');
// The functional strength exercises that came after it. Many are a one-sided or
// landmine version of a basic lift and score the same as it, so they also stand
// back on a tie in "Find replacement": the swap for good mornings is a Romanian
// deadlift before it is a one-leg landmine one.
const FUNCTIONAL_START = EXERCISES.findIndex(e => e.id === 'kettlebell-around-the-world');

/**
 * Exercises the planner never chooses on its own: the Olympic lifts and
 * complexes (their skill floor is the athlete's call, and a thruster is not
 * "quad work" for someone whose knee rules out squats) and the sleds (few gyms
 * have one, and the planner cannot know). They are planned only once they are
 * already the athlete's — in the program, the log, or their goal lift.
 */
export function onlyPlannedOnRequest(id: string): boolean {
  const def = catalogDefFor(id);
  return def != null && (def.workoutType === 'Olympic Lift' || def.id === 'sled-push' || def.id === 'sled-pull');
}

/** 0 for the established catalog and for custom exercises, 1 for the library expansion, 2 for the functional strength additions. */
export function selectionTier(id: string): number {
  const def = catalogDefFor(id);
  const at = def ? EXERCISES.indexOf(def) : -1;
  return at >= FUNCTIONAL_START ? 2 : at >= LIBRARY_EXPANSION_START ? 1 : 0;
}

// `generateExerciseId(name)` stamps a custom ID as `${slug}-${Date.now()}`.
// When that slug is itself a catalog exercise (e.g. "Back Extensions" →
// `back-extensions-1782325116469`), the ID is really the catalog exercise
// wearing a timestamp. Strip a trailing `-<10+ digit timestamp>` and, if the
// base is a catalog id, return the canonical `ExerciseDef` — so muscle/metadata
// resolution, naming and the substitution profile all recognise it instead of
// treating it as an unclassified custom lift. Returns null when the id has no
// catalog namesake (a genuinely custom exercise).
export function catalogDefFor(id: string): ExerciseDef | null {
  const direct = EXERCISE_MAP.get(id);
  if (direct) return direct;
  const base = id.replace(/-\d{10,}$/, '');
  return base !== id ? (EXERCISE_MAP.get(base) ?? null) : null;
}

// ── Exercise difficulty + prerequisites ───────────────────────────────────────
// Difficulty is an *intrinsic* property of the movement (skill demand + injury
// risk), so it lives here in the app-owned catalog, not in the user-editable
// metadata layer — it's compiled in and never synced. It drives beginner-safe
// exercise selection in the planner: a novice is steered toward low-skill
// machine/dumbbell work; skill-heavy barbell lifts are gated behind their
// prerequisites (train the RDL before the pull deadlift).

export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced';

export const DIFFICULTY_RANK: Record<ExerciseDifficulty, number> = {
  beginner: 0, intermediate: 1, advanced: 2,
};

// Only exceptions to the default (intermediate) are listed. Beginner = machine
// or supported movements a first-timer can load safely on day one; advanced =
// free-weight lifts that reward a technique base and punish a missing one.
export const DIFFICULTY: Record<string, ExerciseDifficulty> = {
  // Beginner — machines, cables, supported & low-skill free weights
  'cable-fly': 'beginner', 'machine-chest-press': 'beginner', 'dumbbell-bench-press': 'beginner', 'pec-deck-fly': 'beginner',
  'dumbbell-fly': 'beginner', 'push-ups': 'beginner',
  'seated-db-overhead-press': 'beginner', 'machine-shoulder-press': 'beginner',
  'cable-lateral-raises': 'beginner', 'dumbbell-lateral-raises': 'beginner',
  'machine-lateral-raise': 'beginner', 'reverse-pec-deck': 'beginner',
  'dumbbell-rear-delt-fly': 'beginner', 'face-pulls': 'beginner',
  'barbell-shrugs': 'beginner', 'dumbbell-shrugs': 'beginner',
  'seated-cable-row': 'beginner', 'chest-supported-row': 'beginner',
  'lat-pull-down': 'beginner', 'straight-arm-pulldowns': 'beginner',
  'back-extensions': 'beginner',
  // The hinge a new lifter can learn on: light, and nothing on the back.
  'dumbbell-rdl': 'beginner',
  'assisted-pull-ups': 'beginner', 'assisted-dips': 'beginner',
  'negative-pull-ups': 'beginner', 'bodyweight-squat': 'beginner', 'bodyweight-split-squat': 'beginner',
  'overhead-tricep-ext': 'beginner', 'tricep-cable-pushdown': 'beginner',
  'cable-pushdown': 'beginner', 'cable-kick-backs': 'beginner',
  'incline-db-curls': 'beginner', 'hammer-curls': 'beginner', 'reverse-curls': 'beginner',
  'cable-curls': 'beginner', 'preacher-curls': 'beginner', 'wrist-curls': 'beginner',
  'leg-press': 'beginner', 'leg-extension': 'beginner',
  'seated-leg-curl': 'beginner', 'lying-leg-curl': 'beginner',
  'hack-squat': 'beginner', 'smith-machine-squat': 'beginner', 'goblet-squat': 'beginner',
  'leg-press-calf-raise': 'beginner', 'seated-calf-raises': 'beginner',
  'standing-calf-raises': 'beginner', 'cable-pull-through': 'beginner',
  'machine-crunch': 'beginner', 'cable-crunch': 'beginner',
  // Sport-support layer — stability, cuff and abduction work is deliberately
  // low-skill: it has to be safe to prescribe on day one to anyone.
  'hip-abduction': 'beginner', 'banded-hip-abduction': 'beginner',
  'dead-bug': 'beginner', 'pallof-press': 'beginner', 'farmer-carry': 'beginner', 'plank': 'beginner', 'side-plank': 'beginner',
  'db-external-rotation': 'beginner', 'db-y-raise': 'beginner',
  'single-leg-calf-raise': 'beginner', 'dumbbell-step-up': 'beginner',
  // A goblet grip is exactly as forgiving with a kettlebell as a dumbbell.
  'kettlebell-goblet-squat': 'beginner',
  // Library expansion (December 2026) — machines, cables, bands, supported
  // free weights and the bodyweight regressions.
  'dumbbell-floor-press': 'beginner', 'smith-machine-bench-press': 'beginner',
  'incline-machine-chest-press': 'beginner', 'standing-cable-chest-press': 'beginner',
  'incline-push-ups': 'beginner', 'incline-dumbbell-fly': 'beginner',
  'low-to-high-cable-fly': 'beginner', 'high-to-low-cable-fly': 'beginner',
  'chest-supported-db-row': 'beginner', 'inverted-row': 'beginner', 'bird-dog': 'beginner',
  'cable-rear-delt-fly': 'beginner', 'band-pull-apart': 'beginner',
  'barbell-curl': 'beginner', 'dumbbell-curl': 'beginner', 'machine-preacher-curl': 'beginner',
  'concentration-curl': 'beginner', 'reverse-wrist-curls': 'beginner',
  'overhead-db-tricep-ext': 'beginner', 'dumbbell-kickbacks': 'beginner',
  'machine-tricep-extension': 'beginner',
  'dumbbell-squat': 'beginner', 'belt-squat': 'beginner',
  'forward-lunges': 'beginner', 'reverse-lunges': 'beginner',
  'kettlebell-deadlift': 'beginner', 'standing-leg-curl': 'beginner',
  'dumbbell-hip-thrust': 'beginner', 'hip-thrust-machine': 'beginner', 'glute-bridge': 'beginner',
  'cable-hip-abduction': 'beginner', 'lateral-band-walk': 'beginner', 'clamshell': 'beginner',
  'hip-adduction': 'beginner', 'cable-hip-adduction': 'beginner',
  'crunches': 'beginner', 'reverse-crunches': 'beginner', 'captains-chair-knee-raise': 'beginner',
  'dumbbell-side-bend': 'beginner',

  // Advanced — high skill / high axial load / gated behind prerequisites
  'conventional-deadlift': 'advanced', 'barbell-back-squat': 'advanced',
  'weighted-pull-ups': 'advanced', 'good-mornings': 'advanced',
  'hanging-leg-raise': 'advanced',
  // Copenhagen planks put a long lever through the adductors — a hard sell
  // before a regular side plank is comfortable.
  'copenhagen-plank': 'advanced',
  // The ballistic hip-hinge timing is unforgiving on the lower back if it's
  // muscled with the arms instead of driven by the hips — same risk profile
  // as good mornings, same fix (earn a controlled hinge first).
  'kettlebell-swing': 'advanced',
  // A whole-body, multi-position sequence with no room to muscle through a
  // missed step — the highest skill floor in the catalog.
  'kettlebell-turkish-get-up': 'advanced',
  // Library expansion: the high-skill, high-axial-load and high-strength-floor
  // additions, each gated behind an easier lift below.
  'archer-push-ups': 'advanced', 'pendlay-row': 'advanced', 'push-press': 'advanced',
  'front-squat': 'advanced', 'zercher-squat': 'advanced', 'sissy-squat': 'advanced',
  'pistol-squat': 'advanced', 'reverse-nordic-curl': 'advanced',
  'sumo-deadlift': 'advanced', 'stiff-leg-deadlift': 'advanced',
  'nordic-hamstring-curl': 'advanced', 'glute-ham-raise': 'advanced',
  'ab-wheel-rollout': 'advanced', 'overhead-carry': 'advanced',
  // Olympic lifts: the highest technique floor in the catalog after the get-up.
  'hang-power-clean': 'advanced', 'power-clean': 'advanced', 'clean-and-jerk': 'advanced',
  'barbell-snatch': 'advanced', 'kettlebell-clean-and-press': 'advanced',
  'barbell-thruster': 'advanced',
  'sled-push': 'beginner', 'sled-pull': 'beginner',
  // Functional strength (December 2026). Beginner: light or supported, with
  // nothing thrown and nothing on the back. A one-hand farmer carry is as simple
  // as the two-hand one.
  'kettlebell-around-the-world': 'beginner', 'kettlebell-halo': 'beginner',
  'half-kneeling-cable-chop': 'beginner', 'half-kneeling-cable-lift': 'beginner',
  'split-stance-cable-row': 'beginner', 'lateral-step-up': 'beginner',
  'split-stance-rdl': 'beginner', 'kettlebell-suitcase-carry': 'beginner',
  // Advanced: a swing's timing plus a catch, a loaded turn at the bottom of a
  // lunge, or a long lever overhead.
  'kettlebell-windmill': 'advanced', 'skater-squat': 'advanced', 'zercher-rotational-lunge': 'advanced',
  'kettlebell-clean': 'advanced', 'kettlebell-swing-squat-clean': 'advanced',
  'kettlebell-high-pull': 'advanced', 'kettlebell-snatch': 'advanced', 'landmine-rotational-press': 'advanced',
  // A chin-up is intermediate skill but a hard STRENGTH floor: a beginner who
  // can manage five is told to build to eight forever (audit F11). Listing it
  // here with a prerequisite is what lets the planner hold it back until the
  // pull-down has been trained, without calling it an advanced lift.
  'chin-ups': 'intermediate',
  // everything else (barbell/dumbbell pressing, rows, RDLs, hip thrusts,
  // dips, lunges, plyometrics, carries) defaults to intermediate
};

// Advanced lifts a novice should earn: at least one prerequisite trained (or
// an intermediate+ profile) before the planner will program them.
export const PREREQUISITES: Record<string, string[]> = {
  'chin-ups':              ['assisted-pull-ups', 'negative-pull-ups', 'lat-pull-down', 'straight-arm-pulldowns'],
  'conventional-deadlift': ['romanian-deadlifts', 'dumbbell-rdl', 'kettlebell-deadlift', 'trap-bar-deadlift'],
  'barbell-back-squat':    ['goblet-squat', 'leg-press', 'hack-squat'],
  'weighted-pull-ups':     ['chin-ups', 'lat-pull-down'],
  'kettlebell-swing':      ['romanian-deadlifts', 'dumbbell-rdl', 'kettlebell-deadlift'],
  'kettlebell-turkish-get-up': ['side-plank', 'pallof-press'],
  'good-mornings':         ['romanian-deadlifts', 'dumbbell-rdl'],
  'hanging-leg-raise':     ['machine-crunch', 'cable-crunch', 'hanging-knee-raise', 'captains-chair-knee-raise'],
  'copenhagen-plank':      ['side-plank', 'plank'],
  'archer-push-ups':       ['push-ups', 'incline-push-ups'],
  'pendlay-row':           ['barbell-rows', 'chest-supported-row'],
  'push-press':            ['barbell-overhead-press', 'seated-db-overhead-press'],
  'front-squat':           ['goblet-squat', 'kettlebell-goblet-squat'],
  'zercher-squat':         ['goblet-squat', 'safety-bar-squat'],
  'sissy-squat':           ['leg-extension', 'goblet-squat'],
  'pistol-squat':          ['bulgarian-split-squat', 'dumbbell-step-up'],
  'reverse-nordic-curl':   ['leg-extension'],
  'sumo-deadlift':         ['romanian-deadlifts', 'kettlebell-deadlift'],
  'stiff-leg-deadlift':    ['romanian-deadlifts', 'dumbbell-rdl'],
  'nordic-hamstring-curl': ['lying-leg-curl', 'seated-leg-curl', 'sliding-leg-curl'],
  'glute-ham-raise':       ['lying-leg-curl', 'seated-leg-curl', 'sliding-leg-curl'],
  'ab-wheel-rollout':      ['plank', 'dead-bug'],
  'overhead-carry':        ['farmer-carry', 'barbell-overhead-press'],
  'hang-power-clean':      ['romanian-deadlifts', 'box-jump'],
  'power-clean':           ['romanian-deadlifts', 'box-jump'],
  'clean-and-jerk':        ['romanian-deadlifts', 'barbell-overhead-press'],
  'barbell-snatch':        ['romanian-deadlifts', 'barbell-overhead-press'],
  'kettlebell-clean-and-press': ['kettlebell-deadlift', 'kettlebell-single-arm-press'],
  'barbell-thruster':      ['goblet-squat', 'barbell-overhead-press', 'dumbbell-thruster'],
  // Functional strength. The intermediate ones are here so a beginner who has
  // trained the easier version is offered the harder one next.
  'single-leg-kettlebell-around-the-world': ['kettlebell-around-the-world'],
  'plank-pull-through':    ['plank', 'dead-bug'],
  'cossack-squat':         ['lateral-step-up'],
  'kettlebell-windmill':   ['kettlebell-halo', 'side-plank'],
  'skater-squat':          ['bulgarian-split-squat', 'dumbbell-step-up'],
  'zercher-rotational-lunge': ['zercher-lunge', 'rotational-lunge'],
  'kettlebell-clean':      ['kettlebell-deadlift', 'dumbbell-rdl'],
  'kettlebell-swing-squat-clean': ['kettlebell-deadlift', 'kettlebell-goblet-squat'],
  'kettlebell-high-pull':  ['kettlebell-deadlift', 'dumbbell-rdl'],
  'kettlebell-snatch':     ['kettlebell-deadlift', 'dumbbell-snatch'],
  'landmine-rotational-press': ['landmine-press', 'landmine-rotation'],
};

export function difficultyFor(id: string): ExerciseDifficulty {
  const def = catalogDefFor(id);
  return (def && DIFFICULTY[def.id]) ?? 'intermediate';
}

/**
 * Whether the catalog actually says anything about this exercise's skill
 * tier. `difficultyFor` defaults unknown ids to intermediate for SELECTION
 * purposes; anything that reads difficulty as EVIDENCE about the athlete
 * (experience inference) must only count ids the catalog has classified —
 * eight sessions of a custom band movement are not "compound lifts".
 */
export function hasCatalogDifficulty(id: string): boolean {
  const def = catalogDefFor(id);
  return def != null && DIFFICULTY[def.id] != null;
}

/**
 * How a set of this exercise is counted. Intrinsic to the movement (a plank is
 * held, a squat is repeated), so it lives in the app-owned catalog beside
 * difficulty rather than in the user-editable metadata layer. Unknown/custom
 * exercises count reps — the assumption every existing log was written under.
 */
export function unitFor(id: string): MeasureUnit {
  return catalogDefFor(id)?.unit ?? 'reps';
}

/** True when the exercise is held for time rather than repeated. */
export function isTimedExercise(id: string): boolean {
  return unitFor(id) === 'seconds';
}

export const LEVEL_LABEL: Record<ExerciseDifficulty, string> = {
  beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced',
};

/** The level as the UI names it; null for a custom exercise, which has no rating. */
export function levelLabelFor(id: string): string | null {
  return catalogDefFor(id) ? LEVEL_LABEL[difficultyFor(id)] : null;
}

// Movements that train balance, power and trunk control more than load: the
// work the functional and sport plans are built on. Being a strong lifter doesn't
// teach them.
const FUNCTIONAL_PATTERNS = new Set<MovementPattern>(['Anti-Rotation', 'Carry', 'Jump', 'Olympic Lift', 'Plank', 'Rotation']);
const FUNCTIONAL_IDS = new Set([
  'dumbbell-step-up', 'kettlebell-swing', 'lateral-lunges', 'pistol-squat', 'single-leg-calf-raise', 'single-leg-rdl',
]);
// Added with the functional strength plans, but a loaded squat and row like any other
const FUNCTIONAL_PLAN_GYM_LIFTS = new Set(['landmine-squat', 'single-arm-landmine-row']);

export function isFunctional(id: string): boolean {
  const def = catalogDefFor(id);
  if (!def || FUNCTIONAL_PLAN_GYM_LIFTS.has(def.id)) return false;
  return selectionTier(def.id) === 2 || FUNCTIONAL_IDS.has(def.id) || (def.workoutType != null && FUNCTIONAL_PATTERNS.has(def.workoutType));
}

type Level = 'beginner' | 'intermediate' | 'advanced';

/**
 * The level one exercise is judged at. `experience` is the athlete's level for the
 * goal being trained; `lifting` is their best at any lifting goal. A gym lift
 * goes by whichever is higher, a functional movement by the goal alone: an
 * advanced powerlifter new to functional work keeps the squat and starts easy on
 * the jumps.
 */
export function levelForExercise(id: string, experience: Level, lifting?: Level): Level {
  if (!lifting || isFunctional(id) || DIFFICULTY_RANK[lifting] <= DIFFICULTY_RANK[experience]) return experience;
  return lifting;
}

/**
 * Is this exercise at or below the athlete's level? THE level gate, shared by
 * the planner, the coach's gap suggestions and the substitution engine.
 *
 *   beginner      beginner-rated exercises, and no barbells: a new lifter starts
 *                 on machines and dumbbells
 *   intermediate  everything not rated advanced
 *   advanced      everything
 *
 * Custom exercises always pass — the athlete made them. Callers add their own
 * exceptions (already trained, a prerequisite trained, a goal lift), and the
 * manual pickers never apply this: it limits what the app suggests, not what
 * somebody may choose.
 */
export function withinLevel(id: string, experience: Level, lifting?: Level): boolean {
  const def = catalogDefFor(id);
  if (!def) return true;
  const level = levelForExercise(id, experience, lifting);
  if (level === 'beginner' && def.weightType === 'Barbell') return false;
  return DIFFICULTY_RANK[difficultyFor(id)] <= DIFFICULTY_RANK[level];
}

export function prerequisitesFor(id: string): string[] {
  const def = catalogDefFor(id);
  return (def && PREREQUISITES[def.id]) ?? [];
}

// ── Muscle heads (Tier 3) ──────────────────────────────────────────────────────
// Compiled catalog data, same footing as DIFFICULTY/PREREQUISITES above: not
// user-editable, not synced, absent on custom exercises. See the tiering
// comment in taxonomy.ts for why this exists and why it stops here rather
// than reaching every MuscleGroup.
//
// Only muscles with anatomically distinct heads that exercise *selection*
// actually differentiates get a vocabulary — a lat doesn't have a program-
// relevant "upper" vs "lower", but a deltoid's three heads are trained by
// visibly different movements (an overhead press is not a lateral raise).
export const MUSCLE_HEADS: Partial<Record<MuscleGroup, MuscleHead[]>> = {
  Chest: ['Upper Chest', 'Lower Chest'],
  Delts: ['Front Delt', 'Side Delt', 'Rear Delt'],
  Traps: ['Upper Traps', 'Mid-Lower Traps'],
  Biceps: ['Long Head', 'Short Head', 'Brachialis'],
  Triceps: ['Long Head', 'Lateral Head', 'Medial Head'],
  Quads: ['Rectus Femoris', 'Vastus Lateralis', 'Vastus Medialis'],
  Hamstrings: ['Biceps Femoris', 'Medial Hamstrings'],
  Glutes: ['Gluteus Maximus', 'Gluteus Medius/Minimus'],
  Calves: ['Gastrocnemius', 'Soleus'],
};

// Which head(s) of its primary muscle an exercise emphasizes, keyed by id.
// Sparse and best-effort: populated only where the emphasis is well-
// established (joint angle at the shoulder/hip changes which head stretches
// or shortens), left unset where a movement trains the whole muscle evenly
// or the emphasis is genuinely contested — an absent entry means "trains the
// muscle as a whole," not "unknown."
export const PRIMARY_HEADS: Record<string, MuscleHead[]> = {
  // Chest — incline shifts load toward the clavicular (upper) fibers, flat
  // and forward-lean dip/push work toward the sternocostal (lower) fibers.
  'incline-barbell-press': ['Upper Chest'], 'incline-dumbbell-press': ['Upper Chest'],
  'dumbbell-bench-press': ['Lower Chest'], 'flat-barbell-bench-press': ['Lower Chest'],
  'dumbbell-fly': ['Lower Chest'], 'weighted-dips': ['Lower Chest'], 'assisted-dips': ['Lower Chest'], 'push-ups': ['Lower Chest'],
  'incline-machine-chest-press': ['Upper Chest'], 'incline-dumbbell-fly': ['Upper Chest'],
  'low-to-high-cable-fly': ['Upper Chest'], 'decline-push-ups': ['Upper Chest'],
  'decline-barbell-bench-press': ['Lower Chest'], 'decline-dumbbell-press': ['Lower Chest'],
  'dumbbell-floor-press': ['Lower Chest'], 'high-to-low-cable-fly': ['Lower Chest'],
  'incline-push-ups': ['Lower Chest'],

  // Delts — presses bias the anterior (front) head, raises isolate the
  // lateral (side) head, pulls/reverse-flys bias the posterior (rear) head.
  'seated-db-overhead-press': ['Front Delt'], 'barbell-overhead-press': ['Front Delt'],
  'machine-shoulder-press': ['Front Delt'], 'kettlebell-single-arm-press': ['Front Delt'],
  'cable-lateral-raises': ['Side Delt'], 'dumbbell-lateral-raises': ['Side Delt'],
  'machine-lateral-raise': ['Side Delt'],
  'face-pulls': ['Rear Delt'], 'reverse-pec-deck': ['Rear Delt'],
  'dumbbell-rear-delt-fly': ['Rear Delt'], 'db-y-raise': ['Rear Delt'],
  'db-external-rotation': ['Rear Delt'],
  'standing-db-shoulder-press': ['Front Delt'], 'arnold-press': ['Front Delt'],
  'landmine-press': ['Front Delt'], 'push-press': ['Front Delt'],
  'kettlebell-bottoms-up-press': ['Front Delt'], 'landmine-rotational-press': ['Front Delt'],
  'cable-rear-delt-fly': ['Rear Delt'], 'band-pull-apart': ['Rear Delt'],

  // Traps — shrugs are pure elevation (upper traps); carries hold that same
  // elevated, packed position isometrically.
  'barbell-shrugs': ['Upper Traps'], 'dumbbell-shrugs': ['Upper Traps'],
  'farmer-carry': ['Upper Traps'],

  // Biceps — a shoulder extended behind the torso (incline curl, low-pulley
  // cable curl) stretches the long head; a shoulder flexed in front of it
  // (preacher, EZ bar) shortens the long head and biases the short head;
  // a neutral grip (hammer) recruits brachialis over either bicep head.
  'incline-db-curls': ['Long Head'], 'cable-curls': ['Long Head'],
  'preacher-curls': ['Short Head'], 'ez-bar-curls': ['Short Head'],
  'hammer-curls': ['Brachialis'],
  'bayesian-cable-curl': ['Long Head'], 'machine-preacher-curl': ['Short Head'],

  // Triceps — an overhead arm position stretches the long head across the
  // shoulder; an arm pinned at the side (pushdowns) removes the long head's
  // shoulder-flexion role and biases the lateral/medial heads instead.
  'overhead-tricep-ext': ['Long Head'], 'skull-crushers': ['Long Head'],
  'cable-kick-backs': ['Long Head'],
  'tricep-cable-pushdown': ['Lateral Head'], 'cable-pushdown': ['Lateral Head'],
  'close-grip-bench-press': ['Lateral Head', 'Medial Head'],
  'overhead-db-tricep-ext': ['Long Head'], 'seated-ez-bar-overhead-ext': ['Long Head'],
  'dumbbell-skull-crushers': ['Long Head'], 'dumbbell-kickbacks': ['Long Head'],

  // Quads — leg extension keeps the hip flexed, which slackens rectus
  // femoris (a hip flexor as well as knee extensor) and shifts the work onto
  // the vastus group.
  'leg-extension': ['Vastus Lateralis', 'Vastus Medialis'],
  // ...and the reverse: knee extension with the hip held EXTENDED stretches
  // rectus femoris across both joints.
  'sissy-squat': ['Rectus Femoris'], 'reverse-nordic-curl': ['Rectus Femoris'],

  // Hamstrings — leg curls isolate knee flexion (biceps femoris' own job,
  // with less contribution from the hip-extensor medial hamstrings); hip
  // hinges are hip extension, the medial hamstrings' primary role.
  'seated-leg-curl': ['Biceps Femoris'], 'lying-leg-curl': ['Biceps Femoris'],
  'romanian-deadlifts': ['Medial Hamstrings'], 'dumbbell-rdl': ['Medial Hamstrings'],
  'single-leg-rdl': ['Medial Hamstrings'], 'good-mornings': ['Medial Hamstrings'],
  'stiff-leg-deadlift': ['Medial Hamstrings'],
  'split-stance-rdl': ['Medial Hamstrings'], 'landmine-single-leg-rdl': ['Medial Hamstrings'],
  'standing-leg-curl': ['Biceps Femoris'], 'nordic-hamstring-curl': ['Biceps Femoris'],
  'glute-ham-raise': ['Biceps Femoris'], 'sliding-leg-curl': ['Biceps Femoris'],

  // Glutes — every listed exercise is a hip-extension-dominant compound, the
  // gluteus maximus' role (medius/minimus have no dedicated Glutes-primary
  // movement in this catalog; hip abduction trains them under 'Abductors').
  'hip-thrusts': ['Gluteus Maximus'], 'conventional-deadlift': ['Gluteus Maximus'],
  'cable-pull-through': ['Gluteus Maximus'], 'kettlebell-swing': ['Gluteus Maximus'],
  'sumo-deadlift': ['Gluteus Maximus'], 'trap-bar-deadlift': ['Gluteus Maximus'],
  'kettlebell-deadlift': ['Gluteus Maximus'], 'dumbbell-hip-thrust': ['Gluteus Maximus'],
  'hip-thrust-machine': ['Gluteus Maximus'], 'glute-bridge': ['Gluteus Maximus'],
  'broad-jump': ['Gluteus Maximus'],

  // Calves — a bent knee (seated) removes gastrocnemius' mechanical
  // advantage and isolates soleus; a straight knee (standing) trains both,
  // with gastrocnemius dominant.
  'seated-calf-raises': ['Soleus'],
  'standing-calf-raises': ['Gastrocnemius'], 'leg-press-calf-raise': ['Gastrocnemius'],
  'single-leg-calf-raise': ['Gastrocnemius'], 'pogo-hops': ['Gastrocnemius'],
  'donkey-calf-raise': ['Gastrocnemius'],
};

/**
 * Which head(s) of its primary muscle an exercise emphasizes — empty when the
 * muscle has no catalogued heads (MUSCLE_HEADS) or the emphasis isn't
 * established. Not surfaced in the main UI; kept for future fine-grained
 * volume analysis (see analytics.ts headSetTotals).
 */
export function headsFor(id: string): MuscleHead[] {
  const def = catalogDefFor(id);
  return (def && PRIMARY_HEADS[def.id]) ?? [];
}

// ── Per-exercise metadata overrides (user edits stored in localStorage) ───────

const META_KEY = 'liftlog_exercise_meta';

export interface ExerciseMetaOverride {
  primaryMuscle: MuscleGroup | null;
  secondaryMuscle1: MuscleGroup | null;
  secondaryMuscle2: MuscleGroup | null;
  secondaryMuscle3: MuscleGroup | null;
  workoutType: MovementPattern | null;
  equipment: Equipment | null;
  weightType: WeightType | null;
  /**
   * Clock of the user's last edit to this override. Sync keeps the newer row
   * per exercise on both ends; absent/0 is "unstamped" and yields to any
   * stamped copy. Catalog/global entries never carry one.
   */
  updatedAt?: number;
}

// Taxonomy values that were merged away — stored overrides (local edits or a
// server pull) may still carry them, so every read normalizes.
const LEGACY_MUSCLES: Record<string, MuscleGroup> = {
  'Front Delts': 'Delts', 'Side Delts': 'Delts', 'Rear Delts': 'Delts',
};
// 'Overhead Press' and 'Push Up' predate an even older merge into 'Press' —
// they unambiguously say which side of the later Horizontal/Vertical split
// they meant, so they remap straight there. A bare 'Press' (the more recent,
// now-legacy merged value) can't be disambiguated from the string alone, so
// it is resolved from the exercise it sits on (legacyPressPlane).
const LEGACY_WORKOUT_TYPES: Record<string, MovementPattern> = {
  'Chest Press': 'Horizontal Press', 'Push Up': 'Horizontal Press',
  'Overhead Press': 'Vertical Press',
};

// Names (and id slugs) that mean overhead pressing when the stored pattern
// is the ambiguous bare 'Press' and the catalog has no entry to consult.
const VERTICAL_PRESS_WORDS = /overhead|shoulder-press|military|arnold|push-press|z-press|landmine-press|viking|behind-the-neck/;

/**
 * Which plane a stored bare 'Press' meant. The catalog knows for its own
 * exercises (and for timestamped copies of them); a custom exercise is read
 * off its id; anything else defaults to the more common horizontal case.
 * (Audit M12: a stale 'Press' on a catalog overhead press used to resolve to
 * Horizontal because normalization never saw the id.)
 */
function legacyPressPlane(id: string): MovementPattern {
  const def = catalogDefFor(id);
  if (def?.workoutType === 'Vertical Press' || def?.workoutType === 'Horizontal Press') return def.workoutType;
  return VERTICAL_PRESS_WORDS.test(id.toLowerCase()) ? 'Vertical Press' : 'Horizontal Press';
}

function normalizeOverride(o: ExerciseMetaOverride, id: string): void {
  const muscle = (m: MuscleGroup | null): MuscleGroup | null =>
    m ? (LEGACY_MUSCLES[m as string] ?? m) : null;
  o.primaryMuscle    = muscle(o.primaryMuscle);
  o.secondaryMuscle1 = muscle(o.secondaryMuscle1);
  o.secondaryMuscle2 = muscle(o.secondaryMuscle2);
  o.secondaryMuscle3 = muscle(o.secondaryMuscle3);
  // Folding the three delt groups into one can leave the same muscle listed
  // twice (e.g. primary Front Delts + secondary Side Delts) — keep the first.
  const seen = new Set<MuscleGroup>();
  if (o.primaryMuscle) seen.add(o.primaryMuscle);
  for (const key of ['secondaryMuscle1', 'secondaryMuscle2', 'secondaryMuscle3'] as const) {
    const m = o[key];
    if (!m) continue;
    if (seen.has(m)) o[key] = null;
    else seen.add(m);
  }
  if ((o.workoutType as string) === 'Press') o.workoutType = legacyPressPlane(id);
  else if (o.workoutType) o.workoutType = LEGACY_WORKOUT_TYPES[o.workoutType as string] ?? o.workoutType;
  if ((o.equipment as string) === 'Leg Press Machine') o.equipment = 'Machine';
}

// Parsed-and-normalized view of a stored override map, kept as long as the
// stored string is unchanged. getExerciseMeta is called per set log by the
// analytics (thousands of times per screen on a long history) and used to
// re-parse and re-normalize the whole blob every time (audit M17). The raw
// string is still read on every call — that is what makes the cache safe
// against writes from anywhere, including other tabs and tests that clear
// storage — but a string compare is nothing next to JSON.parse.
interface MetaCache { raw: string | null; map: Record<string, ExerciseMetaOverride> }

function readMetaMap(key: string, cache: MetaCache | null): MetaCache {
  const raw = localStorage.getItem(key);
  if (cache && cache.raw === raw) return cache;
  let map: Record<string, ExerciseMetaOverride>;
  try {
    map = raw ? JSON.parse(raw) as Record<string, ExerciseMetaOverride> : {};
    for (const [id, o] of Object.entries(map)) normalizeOverride(o, id);
  } catch {
    map = {};
  }
  return { raw, map };
}

let overridesCache: MetaCache | null = null;
let globalCache: MetaCache | null = null;

function loadMetaOverrides(): Record<string, ExerciseMetaOverride> {
  overridesCache = readMetaMap(META_KEY, overridesCache);
  return overridesCache.map;
}

function writeMetaOverrides(map: Record<string, ExerciseMetaOverride>): void {
  const raw = JSON.stringify(map);
  localStorage.setItem(META_KEY, raw);
  overridesCache = { raw, map };
}

// ── Layer 1: admin-curated global metadata (read-only, replaced on pull) ─────
// Served by the worker from global_exercise_metadata. Sits between the user's
// own overrides and the compiled-in catalog: catalog < global < user. Kept in
// a separate key so global improvements keep flowing without ever freezing
// into (or clobbering) the user's personal overrides.

const GLOBAL_META_KEY = 'liftlog_global_meta';

function loadGlobalMeta(): Record<string, ExerciseMetaOverride> {
  globalCache = readMetaMap(GLOBAL_META_KEY, globalCache);
  return globalCache.map;
}

// The server is authoritative for the global layer — whole-document replace.
export function saveGlobalExerciseMeta(meta: Record<string, ExerciseMetaOverride>): void {
  localStorage.setItem(GLOBAL_META_KEY, JSON.stringify(meta));
}

export function getExerciseMeta(id: string): ExerciseMetaOverride {
  // Copies, so a caller that edits the result can't poison the cache.
  const overrides = loadMetaOverrides();
  if (overrides[id]) return { ...overrides[id] };

  const globalMeta = loadGlobalMeta();
  if (globalMeta[id]) return { ...globalMeta[id] };

  // Fall back to the catalog def, recognising timestamped custom ids whose
  // slug is a catalog exercise (back-extensions-1782… → back-extensions).
  const def = catalogDefFor(id);
  return {
    primaryMuscle:    def?.primaryMuscle          ?? null,
    secondaryMuscle1: def?.secondaryMuscles[0]    ?? null,
    secondaryMuscle2: def?.secondaryMuscles[1]    ?? null,
    secondaryMuscle3: def?.secondaryMuscles[2]    ?? null,
    workoutType:      def?.workoutType            ?? null,
    equipment:        def?.equipment              ?? null,
    weightType:       def?.weightType             ?? null,
  };
}

/** Save a user edit; stamps the row's clock so sync knows it is the newer copy. */
export function saveExerciseMeta(id: string, meta: ExerciseMetaOverride, now = Date.now()): void {
  const overrides = { ...loadMetaOverrides() };
  overrides[id] = { ...meta, updatedAt: now };
  writeMetaOverrides(overrides);
}

// Drops an exercise's metadata override — part of deleting the exercise, so a
// later sync merge can't carry its stale metadata back.
export function deleteExerciseMeta(id: string): void {
  const overrides = loadMetaOverrides();
  if (!(id in overrides)) return;
  const next = { ...overrides };
  delete next[id];
  writeMetaOverrides(next);
}

// All user-edited metadata overrides — used by cloud sync so muscle/equipment
// info the user enters survives on other devices and after a re-pull.
export function getAllExerciseMeta(): Record<string, ExerciseMetaOverride> {
  return { ...loadMetaOverrides() };
}

// Merge server-provided overrides into the local set. Per exercise the newer
// row wins (unstamped rows carry 0 and yield to a stamped one; two unstamped
// rows let the incoming one win, as before clocks); local-only edits are
// preserved so a pull can't drop them.
export function mergeExerciseMeta(incoming: Record<string, ExerciseMetaOverride>): void {
  if (Object.keys(incoming).length === 0) return;
  const local = loadMetaOverrides();
  const merged = { ...local };
  for (const [id, inc] of Object.entries(incoming)) {
    const loc = local[id];
    if (loc && (loc.updatedAt ?? 0) > (inc.updatedAt ?? 0)) continue;
    merged[id] = inc;
  }
  writeMetaOverrides(merged);
}

// Account switch: metadata overrides are user-owned — wipe them so one
// account's personalization can't color another's coaching. The global layer
// is application-owned and survives.
export function clearExerciseMeta(): void {
  localStorage.removeItem(META_KEY);
}
