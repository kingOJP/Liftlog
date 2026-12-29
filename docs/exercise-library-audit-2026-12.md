# Exercise library audit — December 2026

Source: an external exercise catalogue spreadsheet (227 entries) compiled from ACE Fitness,
JEFIT, WorkoutX, ExerciseHow2, ExerciseLibrary.com and the NSCA movement-pattern guide. It
was audited against the 89-exercise built-in catalog (`src/data/exercises.ts`).

Result: **85 exercises added** (76 in the audit, 9 after review; catalog then 174, 176 with the assisted machines), three existing difficulty tags changed,
four prerequisite lists extended, two movement patterns added (`Adduction`, and `Olympic Lift` after review). Everything
else in the spreadsheet was already in the app or doesn't fit its model (both listed below).

## How "new" was decided

- A **different implement or body position that changes the loading** is a new exercise:
  floor press vs bench press, standing vs seated dumbbell press, trap-bar vs conventional
  deadlift, machine vs EZ-bar preacher curl.
- A **different grip is not**. Grip is a per-set variation (`variations.ts`, the Reps/Grip
  control on the workout card), and the like-for-like history already separates it. Wide /
  close / neutral pull-downs, neutral-grip pull-ups, underhand rows, wide cable rows,
  reverse-grip pushdowns and diamond push-ups are Lat Pull Down / Weighted Pull Ups /
  Barbell Rows / Seated Cable Row / Cable Pushdown / Push Ups logged with a grip.
- A **one-limb version of the same movement on the same implement is not** either
  (single-arm pushdown, single-arm cable press, single-leg leg press, single-leg glute
  bridge). Alternating curls, high-/low-bar squats, RKC plank, leaning lateral raise,
  heel-elevated goblet squat and the weighted push-up / weighted back extension are the
  same entries too (a Bodyweight exercise already logs added load).

## How the spreadsheet's fields were mapped

| Spreadsheet field | What was taken | What was not, and why |
|---|---|---|
| Primary / Secondary | Mapped onto the 17 `MuscleGroup`s, max three secondaries | Muscles with no group (rotator cuff, serratus, tibialis, hip flexors, erectors as distinct from Lower Back) are dropped from the secondaries rather than misfiled |
| Primary head(s) | Mapped onto `MUSCLE_HEADS` where the emphasis is established | Anything finer than the vocabulary (e.g. "sternocostal and clavicular") is left unset — an absent head means "trains the muscle as a whole" |
| Movement pattern | Mapped onto `MovementPattern`; `Adduction` added | Patterns the vocabulary has no honest place for (front raise, hip-extension isolation) excluded the exercise rather than mislabelling it — the pattern drives substitution and compound/isolation |
| Equipment | Mapped onto the 8 options (a landmine and a trap bar need nothing beyond the bar; an inverted row uses a bar in a rack) | Rings, stability balls and wrist rollers have no option |
| Weight type | Mapped onto the 7 options | "Free weight" is too coarse (the engines need barbell vs dumbbell for increments); "assisted bodyweight" can't be represented — see below |
| Difficulty | Used for the new exercises, adjusted to the app's convention that machines and cables are beginner | Three existing tags changed; several others declined (below) |
| Prerequisites | Where they name a catalog exercise | Free-text skills ("bracing", "ankle comfort") — the app's prerequisites are exercise ids the planner checks against the log |

## What was added (76)

- **Chest (12):** Decline Barbell Bench Press, Decline Dumbbell Press, Dumbbell Floor Press, Smith
  Machine Bench Press, Incline Machine Chest Press, Standing Cable Chest Press, Incline Push Ups,
  Decline Push Ups, Archer Push Ups, Incline Dumbbell Fly, Low-to-High and High-to-Low Cable Fly
- **Back (4):** Pendlay Row, Chest Supported Dumbbell Row, Inverted Row, Bird Dog
- **Shoulders (6):** Standing Dumbbell Shoulder Press, Arnold Press, Half-Kneeling Landmine Press,
  Push Press, Cable Rear Delt Fly, Band Pull Apart
- **Biceps / forearms (6):** Barbell Curl, Dumbbell Curl, Machine Preacher Curl, Concentration
  Curl, Bayesian Cable Curl, Reverse Wrist Curls
- **Triceps (6):** Overhead Dumbbell Tricep Extension, Seated EZ Bar Overhead Extension, Dumbbell
  Skull Crushers, Dumbbell Tricep Kickbacks, Machine Tricep Extension, Bench Dips
- **Quads (11):** Front Squat, Zercher Squat, Safety Bar Squat, Dumbbell Squat, Belt Squat, Sissy
  Squat, Pistol Squat, Reverse Nordic Curl, Forward Lunges, Reverse Lunges, Lateral Lunges
- **Posterior chain (11):** Sumo Deadlift, Stiff-Leg Deadlift, Trap Bar Deadlift, Kettlebell
  Deadlift, Standing Leg Curl, Nordic Hamstring Curl, Glute Ham Raise, Sliding Leg Curl, Dumbbell
  Hip Thrust, Hip Thrust Machine, Glute Bridge
- **Hips (5):** Cable Hip Abduction, Lateral Band Walk, Clamshell, Hip Adduction, Cable Hip
  Adduction — before this, Adductors had one prime-mover exercise (Copenhagen plank, advanced)
- **Calves (1):** Donkey Calf Raise
- **Core (10):** Crunches, Reverse Crunches, Decline Sit Ups, Captain's Chair Knee Raise, Hanging
  Knee Raise, Ab Wheel Rollout, Hollow Body Hold (timed), Cable Wood Chop, Russian Twist,
  Dumbbell Side Bend
- **Carries (2):** Kettlebell Front-Rack Carry, Overhead Carry (both timed)
- **Jumps (2):** Broad Jump, Jump Squat

Every one has instructions (setup, 3–5 cues, faults). Every advanced one is gated behind an
easier catalog lift (`catalog.test.ts` enforces both).

## Changes to existing exercises

- Difficulty → beginner: **Dumbbell Bench Press**, **Pallof Press** (the catalog's own comment
  already called stability work deliberately low-skill), **Farmer Carry**.
- Prerequisites extended: Conventional Deadlift (+ Kettlebell Deadlift, Trap Bar Deadlift),
  Kettlebell Swing (+ Kettlebell Deadlift), Hanging Leg Raise (+ Hanging Knee Raise,
  Captain's Chair Knee Raise).

Declined:
- **Kettlebell Swing → intermediate.** It stays advanced. The catalog deliberately gates
  ballistic hinging behind a controlled hinge.
- **Cable/machine isolation → intermediate** (cable lateral raise, cable crunch, preacher,
  incline curls, reverse curls, barbell shrugs). They stay beginner. The beginner tag is what
  steers novices toward low-risk work.
- **Close Grip Bench Press → Chest primary.** It stays Triceps, the reason it's programmed.

## Changed since

- **Assisted Pull Ups, Assisted Dips** were left out because more weight on an assisted machine
  makes it *easier* and every engine reads load as difficulty. They were added once help could be
  stored honestly: the `Assisted Machine` weight type logs 60 lbs of help as −60.
- **Dumbbell RDL is now beginner.** The planner gates exercises by level, so it can be a
  novice's hinge without an experienced lifter being swapped off it.

## Not added, and why

- **Tibialis Raise, Seated Tibialis Raise.** No muscle group. Adding one means a heatmap
  region, a volume band and a Swift model change. Filing it under Calves would credit the
  wrong muscle.
- **Dumbbell / Cable Front Raise.** No movement pattern. Under Lateral Raise they'd be offered
  as lateral-raise replacements (different head). Front delts already get direct work from
  every press.
- **Cable / Band External Rotation.** Rotator cuff has no muscle group, so cuff work is filed
  under Delts. Doing that made them the top replacement for a cable lateral raise. The
  existing Dumbbell External Rotation already shows up there — a pre-existing flaw worth a
  separate fix (a cuff group or an excluded pattern).
- **Cable Glute Kickback.** The only hip-extension pattern is Hip Thrust, which the
  substitution engine treats as a compound, so the kickback became a deadlift replacement.
- **Wall Sit.** An isometric hold under the Squat pattern would be offered as a back-squat
  replacement.
- **Wrist Roller, Ring Push-Up, Stability Ball Rollout.** No weight type / equipment option.
- **Prone Superman, Wall Slide, Wall Angel.** Activation drills with no load or progression path.
- **Conditioning drills** (Burpee, Battle Rope Waves, Bear Crawl,
  Medicine Ball Slam, Wall Ball, Rotational Medicine Ball Throw). Dosed by distance or time
  rather than sets × reps × load. Counted as hard sets per muscle, they'd distort the volume
  analytics.
- **Mobility drills** (90/90 Hip Switch, Half-Kneeling Hip Flexor Stretch, Couch Stretch,
  Cat-Cow, Open-Book Thoracic Rotation, Ankle Dorsiflexion Rock, Downward-Facing Dog) and
  **cardio** (Treadmill Run, Outdoor Run, Stationary Bike, Rowing/Ski Ergometer, Elliptical,
  Stair Climber, Jump Rope). Outside a strength logger's model. Cardio belongs to the
  "Cardio awareness v2" milestone (external activity sources).

## Added after review: Olympic lifts and sleds (9)

The first pass declined these. The owner reversed it for these nine: the app is not public,
so the safety case for leaving them out is weaker. The other declines stand.

- **Olympic lifts and complexes (7):** Hang Power Clean, Power Clean, Clean and Jerk, Barbell
  Snatch, Kettlebell Clean and Press, Dumbbell Thruster, Barbell Thruster. They use a new
  **Olympic Lift** movement pattern (category Power, compound). Filed under Hip Hinge or Squat,
  a clean would count as a heavy axial lift and be offered as a deadlift replacement, and a
  thruster as a back-squat replacement. The thrusters are complexes, not Olympic lifts, but
  they sit in this pattern for the same reason. All are advanced except the dumbbell thruster
  (intermediate), and each is gated behind an easier lift (RDL, box jump, overhead press,
  goblet squat, kettlebell deadlift / press).
  - **Dose:** 3–5 reps (4 sets, 3 for a beginner) whatever the goal. This is the one exception
    to the beginner rep floor. On these lifts speed and bar path break down before the
    muscles tire, so more reps is the riskier prescription, not the safer one.
  - **e1RM:** still computed. At 3–5 reps the formula is inside its valid range. It measures
    the lift, not a squat or deadlift max.
- **Sled Push, Sled Pull (Backward) (2):** Quads-primary, Carry pattern, timed in seconds like
  the carries. As with the carries, the sled's load is not logged. "Sled pull" is the
  spreadsheet's backward drag, the knee-friendly quad version, not a hand-over-hand rope pull.
- **The planner never picks these on its own** (`onlyPlannedOnRequest` in exercises.ts /
  `Catalog.onlyPlannedOnRequest`). Without this rule, the knee-injury profiles, whose quad
  slot has no established answer, were given thrusters. A home-gym profile was given a sled
  it almost certainly doesn't own. They are planned only once they are the athlete's: in the
  program, in the log, or chosen as the goal lift. Substitution offers them only as
  alternatives to each other and to the jumps, never for an existing squat, hinge or press.

## Added later: functional strength (37)

Asked for by the owner: loaded movement in every direction. Turning, sideways, one side at a time,
split stance, landmine, Zercher and explosive kettlebell work. It comes with two plans (see
[`plan-templates.md`](plan-templates.md#functional-strength-december-2026)).

| Group | Exercises |
|---|---|
| Turning and resisting a turn (11) | Kettlebell Around the World, Single Leg Kettlebell Around the World, Kettlebell Halo, Kettlebell Figure 8, Kettlebell Wood Chop, Half-Kneeling Cable Chop, Half-Kneeling Cable Lift, Landmine Rotation, Plank Pull Through, Kettlebell Windmill, Kettlebell Overhead March |
| Pushing and pulling, one side (4) | Renegade Row, Single Arm Landmine Row, Split Stance Single Arm Cable Row, Kettlebell Bottoms-Up Press |
| Sideways, single leg and split stance (6) | Cossack Squat, Lateral Step Up, Curtsy Lunge, Rotational Lunge, Skater Squat, Split Stance Romanian Deadlift |
| Landmine and Zercher legs (7) | Landmine Squat, Landmine Reverse Lunge, Landmine Lateral Lunge, Landmine Single Leg Romanian Deadlift, Zercher Lunge, Zercher Rotational Lunge, Zercher Carry |
| Explosive (9) | Kettlebell Clean, Kettlebell Swing Squat Clean, Kettlebell High Pull, Kettlebell Snatch, Dumbbell Snatch, Landmine Squat to Press, Landmine Rotational Press, Lateral Bound, Split Squat Jump |

- **Already in the catalog:** lateral lunges, Zercher squat, weighted pull-ups, Russian twists, the
  landmine press, the overhead and front-rack carries. The single-arm farmer carry was there as
  "Kettlebell Suitcase Carry". It is now **Single Arm Farmer Carry (Suitcase)**, same id and history.
- **Left out:** unloaded stretches and mobility drills (each set would count as a hard set of
  training), Jefferson curls, arm bars, and medicine-ball throws (there is no medicine-ball weight type).
- **A landmine squat or one-leg deadlift is not dosed as a heavy barbell lift**
  (`LIGHT_BARBELL_LIFTS` in dosage.ts). The floor holds the far end of the bar.
- **Injuries.** The knee, shoulder and lower-back areas now also rule out the loaded overhead, Zercher
  and explosive versions by name, because their movement pattern alone doesn't say it.
- **In "Find replacement" they give way on a tie** (`selectionTier` 2). Many are a one-side version of
  a basic lift and score the same as it: the swap for good mornings is a Romanian deadlift before it
  is a one-leg landmine one.

## The planner doesn't plan the new exercises by default

The planner's selection and the block simulations were tuned on the original catalog, and it
breaks score ties alphabetically. Added naively, the new entries rewrote generated plans:
Archer Push Ups took Dumbbell Bench Press's place in 114 generated slots across the parity
planner cases purely on its first letter, and advanced lifters got Reverse Nordic Curls in place of Bulgarian split
squats.

So `pickForSlot` (planner.ts and Planner.swift) narrows its pool to the **established catalog**
(`selectionTier()` = 0) whenever that has an answer for the muscle. A new exercise is planned
only when:
- nothing established fits (a dumbbells-only gym now gets Dumbbell Hip Thrust, Dumbbell Skull
  Crushers and Chest Supported Dumbbell Row where it had gaps), or
- it is already the athlete's: in the current program, in the log, named by the slot, or
  their goal lift.

The new exercises are fully available everywhere else: the substitution engine ("Find
replacement"), every picker, quick workouts and hand-built days.

## Verification

- `npm test` (1084 tests), `npm run typecheck`, `npm run lint` (0 errors; 2 pre-existing
  warnings in PlanSetupView), `npm run build`.
- Parity fixtures regenerated; planner and substitution outputs diffed case by case against
  the previous fixtures (that diff is how the problems above were found).
- **Not run here:** `swift test`. No Swift toolchain in the container. The Swift changes are
  the `Adduction` enum case, its category and high-rep membership, `Catalog.selectionTier`,
  and the planner pool filter. CI's macOS job runs it.
