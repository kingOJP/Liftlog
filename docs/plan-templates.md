# Published plans in the planner

`src/data/planTemplates.ts` holds training plans as data. The wizard picks the best match for
the athlete's answers (`matchTemplates`) and the planner fits it to them. When nothing matches,
the planner lays out its own split, exactly as before.

Rule for every plan: **stay close to the original.** Days, lifts, sets and reps are the
author's unless the app can't express them, or the athlete's level, equipment, injuries or
weekly volume ceiling says otherwise.

## The plans

| Plan | Based on | Matched to | Days |
|---|---|---|---|
| Classic Upper/Lower | [Generic Bulking Routine, Lyle McDonald](https://www.liftosaur.com/programs/lylegenericbulking) | muscle growth or general, intermediate first | 4 |
| Power + Size | [PHUL, Brandon Campbell](https://www.liftosaur.com/programs/phul) | strength, athletic, or muscle growth when advanced | 4 |
| Five-Day Hybrid | [PPLUL, Dr. Swole](https://liftvault.com/programs/bodybuilding/dr-swoles-pplul-push-pull-legs-upper-lower-program-spreadsheet/) | muscle growth or general, intermediate and up | 5 |
| Glute Focus | [Strong Curves, Bret Contreras](https://www.liftosaur.com/programs/strongcurves) | glutes flagged as one of at most two priority muscles | 3, 4 (beginners 3) |
| Lean & Strong | [Minimalist plan, Jeff Nippard](https://jeffnippard.com/blogs/news/the-best-science-based-minimalist-workout-plan-under-45-mins) | fat loss, any level and equipment | 2–5 |
| Dumbbell Full Body | [The Dumbbell Stopgap, r/Fitness](https://www.boostcamp.app/r-fitness/the-dumbbell-stopgap) | dumbbells only | 3 |
| Bodyweight Full Body | [Recommended Routine, r/bodyweightfitness](https://www.liftosaur.com/programs/recommended-routine) | minimal equipment | 3 |
| First Steps | designed here | beginners on two days | 2 |

## What was changed from the originals

- **Classic Upper/Lower** — Romanian deadlift in place of the stiff-legged deadlift, which the
  catalog doesn't have.
- **Power + Size** — an intermediate gets the hack squat
  where the original has a front squat (rated advanced here). On a strength goal the app's own
  top-set and phase rules still apply to the main lifts.
- **Five-Day Hybrid** — face pulls in place of upright rows; standing calf raises drop from 5 sets to 4; the front squat becomes a
  hack squat on the same rule.
- **Glute Focus** — the book's move from bodyweight to barbell over twelve weeks is replaced by
  the athlete's level. Beginners do two sets of the squats and hinges, not three, and there is
  no four-day beginner version: both keep a novice's glute volume where the coach would leave it.
  The four-day version for everyone else also uses two.
- **Lean & Strong** — dumbbell and bodyweight versions come first, the heavy 4–6 opener becomes
  10–15, and some lifts get an extra set. The original is two or three days; four and five
  spread the same lifts out.
- **Dumbbell Full Body** — the original alternates workouts A and B; the app runs a fixed week,
  so there is a third day (C) made of the same lifts.
- **Bodyweight Full Body** — doesn't move you to a harder variation on its own. Squats, hinges,
  rows and push-ups run to 12 reps, and core work is two sets.

## The two other plans

The review shows one plan with its reasons and a button for two others. `planChoices(query)`
returns all three, recommended first. The others are ranked by how much they compromise:

1. other plans that match every answer
2. plans written for a nearby goal, or for less equipment than the athlete has (dumbbell plans
   before bodyweight ones)
3. the coach's own layout for the same days
4. plans one or two days shorter, or one day longer; last, the coach's layout on other days

Level is never compromised, a plan never asks for equipment the athlete lacks, and Glute Focus
is only offered when glutes are a priority. Every option carries a `note` saying what it gives
up. Choosing one on different days changes this block only: the saved profile keeps the
athlete's own answer. Sport-support blocks have one plan and no button.

## Rules the data follows

- `slot(...)` lists exercises best first; the first is the author's own lift. `original` names
  the author's lift when the catalog lacks it, and drives the reason shown in the review
  ("Straight from PHUL." / "Takes the place of Front Squat in PHUL").
- `heavy` marks a barbell squat or hinge the author programs even beside another one. It is
  exempt from the one-heavy-axial-lift rule, and an intermediate may be given an advanced lift
  there. Every other slot goes through `withinLevel`.
- `reuse` only *allows* a repeat. In a generated split it favours one.
- A dose written in seconds never lands on an exercise counted in reps, or the reverse, and
  negative pull-ups always stay at 5–8.
- The weekly ceiling is the goal's band plus the coach's own buffer (`HIGH_VOLUME_BUFFER`), so
  the coach doesn't spend the block undoing the plan.
- `planTemplates.test.ts` builds every plan for every level, day count and equipment it can be
  matched to; `blockSimulation.test.ts` trains each for ten weeks.

## Not built yet

- Plans with their own loading rules (Barbell Basics, GZCLP, 5/3/1 BBB, Tactical Barbell, PHAT,
  Reddit PPL, nSuns, Candito): those rules have to be built first.
- "Shake it up": a deliberate change of plan and main lifts.
