# Published plans in the planner

`src/data/planTemplates.ts` holds training plans as data. The wizard picks the best match for
the athlete's answers (`matchTemplates`) and the planner fits it to them. When nothing matches,
the planner lays out its own split, exactly as before.

Rule for every plan: **stay close to the original.** Days, lifts, sets and reps are the
author's unless the app can't express them, or the athlete's level, equipment, injuries or
weekly volume ceiling or time says otherwise.

The second rule, for the coach: **the chosen plan is the bounds.** The athlete's history decides
between the exercises a plan lists for a slot, and carries their weights over. It never brings in an
exercise from outside the plan while one of the plan's own fits.

For what each plan is, how it progresses and when it is chosen, see
[`plan-template-table.md`](plan-template-table.md).

## The plans

| Plan | Based on | Matched to | Days |
|---|---|---|---|
| Classic Upper/Lower | [Generic Bulking Routine, Lyle McDonald](https://www.liftosaur.com/programs/lylegenericbulking) | muscle growth or general, intermediate first | 4 |
| Power + Size | [PHUL, Brandon Campbell](https://www.liftosaur.com/programs/phul) | strength, or muscle growth when advanced | 4 |
| Five-Day Hybrid | [PPLUL, Dr. Swole](https://liftvault.com/programs/bodybuilding/dr-swoles-pplul-push-pull-legs-upper-lower-program-spreadsheet/) | muscle growth or general, intermediate and up | 5 |
| Glute Focus | [Strong Curves, Bret Contreras](https://www.liftosaur.com/programs/strongcurves) | glutes flagged as one of at most two priority muscles | 3, 4 (beginners 3) |
| Lean & Strong | [Minimalist plan, Jeff Nippard](https://jeffnippard.com/blogs/news/the-best-science-based-minimalist-workout-plan-under-45-mins) | fat loss, any level and equipment | 2–5 |
| Dumbbell Full Body | [The Dumbbell Stopgap, r/Fitness](https://www.boostcamp.app/r-fitness/the-dumbbell-stopgap) | dumbbells only; a full-gym beginner can always choose it | 3 |
| Bodyweight Full Body | [Recommended Routine, r/bodyweightfitness](https://www.liftosaur.com/programs/recommended-routine) | minimal equipment | 3 |
| First Steps | designed here | beginners on two days | 2 |
| Starter Push / Pull / Legs | designed here | full-gym beginners, muscle growth or general | 3 |
| Upper / Lower A/B | designed here | full-gym beginners, muscle growth or general | 4 |
| Minimalist Upper / Lower | the same Nippard plan as Lean & Strong | full-gym beginners, muscle growth or general | 4 |
| Strong in Every Direction | designed here | functional strength, gym or rack, any level | 2–6 |
| Kettlebell Strength | designed here | functional strength, any level and equipment; first without a gym or rack | 2–6 |

Eight more bring their own way of loading the bar (see the next section):

| Plan | Based on | Matched to | Days | Who loads it |
|---|---|---|---|---|
| Barbell Basics | StrongLifts 5×5, Mehdi | strength or general; beginners who say they know the lifts | 3 | +5 lbs a session (deadlift +10) for 4 weeks, then the coach |
| Tiered Strength | GZCLP, Cody Lefever | strength; beginners who know the lifts, intermediates | 3, 4 | +5/+10 a session; a miss shortens the sets, not the weight. 4 weeks, then the coach |
| Two-Day Strength | Fighter, [Tactical Barbell](https://liftvault.com/programs/strength/tactical-barbell/), K. Black | strength or general, intermediate and up | 2 | 75/80/90% wave, the whole block |
| Heavy + Volume | 5/3/1 Boring But Big, Jim Wendler | strength or muscle growth, intermediate and up | 4 | 5/3/1 wave plus 5×10, the whole block |
| Advanced Power + Size | PHAT, Layne Norton | muscle growth or strength, advanced | 5 | the coach; speed sets stay at 65% of the heavy day |
| Push / Pull / Legs | the Reddit PPL, Metallicadpa | muscle growth or general, intermediate and up | 6 | opening lift +5 a session (deadlift +10) for 4 weeks, then the coach |
| Powerlifting Base | nSuns 5/3/1 LP | strength, intermediate and up | 4, 5 | nine-set waves; the all-out set decides the raise. 4 weeks, then the coach |
| Powerlifting Peak | Candito 6 Week Strength Program | strength, intermediate and up | 4, 5 | percentages week by week, the whole six weeks |

## How big a workout is

Three things set it, in this order.

**1. Level.** A template slot can say it only belongs from intermediate (`fromMid`) or advanced
(`fromAdv`). Advanced gets the author's full version; below that the plan leaves out second and third
exercises for the same muscle, never a main lift. The review names what was left out, and lifts can
be added there.

| | Exercises a workout | Sets a workout | Weekly sets per muscle (the band) |
|---|---|---|---|
| Beginner | 5 at most | 15 at most | 6–12 |
| Intermediate | 6 at most | about 18 | 8–16 |
| Advanced | the author's | the author's | 10–20 |

Plans on an author's own loading (StrongLifts, nSuns, the Reddit PPL …) keep his set counts: they
have few exercises and many sets by design.

**2. Time.** The wizard asks "How much time do you want to spend in the gym?" (30, 45, 60 or
75 minutes, or as long as it takes; saved as `TrainingProfile.sessionMinutes`). A workout is
estimated at 10 minutes plus 3 per set (`minutesFor`), and may run 5 minutes past the answer.
`fitToTime` drops the least important exercise first, keeps at least three, and never drops a main
lift or a priority muscle's exercise. A plan on its author's loading can't be cut, so it is only
offered when it fits. Running and triathlon plans don't ask; they set their own short sessions.

**3. The weekly ceiling**, as before (`capWeeklyVolume`). It looks at both halves of a block, since a
mid-block change of grip or side can move work onto another muscle.

What the evidence says, and doesn't:

- Growth keeps rising with weekly sets but each one adds less. In
  [Pelland's meta-regression](https://doi.org/10.1007/s40279-025-02344-w) about 4 sets a muscle a week is
  the least that works and 5–10 is the most efficient range (an indirect set counts as half).
- [Rhea 2003](https://pubmed.ncbi.nlm.nih.gov/12618576/) and
  [Peterson 2005](https://pubmed.ncbi.nlm.nih.gov/16287373/) put the best strength gains at about 4 sets a
  muscle group for untrained and recreationally trained people, and 8 for athletes.
- [Baz-Valle 2022](https://pubmed.ncbi.nlm.nih.gov/35291645/) puts trained young men at 12–20 weekly sets.
- When time is short, keep the multi-joint lifts and at least 4 weekly sets a muscle
  ([Iversen 2021](https://pubmed.ncbi.nlm.nih.gov/34125411/)).
- People's real workouts: [a million logged on Boostcamp](https://www.boostcamp.app/state-of-lifting-2025)
  have a median of 6 exercises and 58 minutes.
- **Nobody has published a number of exercises per level.** The caps above, and the intermediate band
  of 8–16, are our reading of the studies, not a finding. So is the idea that a shorter workout is
  easier to keep up: we found no study that tests it.

## Loading rules

`src/data/loading.ts` holds the authors' progressions as data (`LOADING_RULES`). A template slot
names its rule (`run('fives')`), and the program slot carries it (`Exercise.loading`).

- **The rule comes first, then the coach.** Most rules run for four weeks and hand the lift over.
  Two sessions in a row with missed reps hand it over early. Plans whose weekly wave *is* the
  program keep it all block and lower the training max instead.
- **The coach leaves set counts alone until week 7** of a plan like that (`rulesInForce`). It
  judges volume over 28 days, and just after the handover those days are mostly the plan's own
  sets.
- **Nothing extra is stored.** Every workout replays the block's log, so an edited or synced
  session changes the next prescription. Each set records its own target (`repLow`/`repHigh`).
- **Changing the dose by hand, or choosing manual progression, turns the rule off** for that lift.
- **Starting weights**: an entered 1RM, else the log, else a close relative (`RELATED_LIFTS`),
  else a light default. Running the same plan again carries the max over.
- A slot can train only some weeks (`Exercise.weeks`), which is how Day 3 alternates A and B.
- A heavy day and a light day of one lift are judged against themselves, not each other
  (`lighterDays`, `otherDose`).

**Our own numbers, not the authors':** the starting percentages for the plans that only say
"start light", the related-lift ratios, and Candito's light week at half the opening sets.
Not confirmed: published versions of Fighter differ on a 95% week, so the three-week wave repeats.

A beginner is asked whether they are comfortable with barbell lifts (`TrainingProfile.barbell`),
and only when one of those plans fits their other answers. Tiered Strength then opens on sets of
three, below the app's usual beginner floor of five, because that is the plan.

## What was changed from the originals

- **Every plan below advanced** is shorter than the original (see "How big a workout is").
- **Classic Upper/Lower** — Romanian deadlift in place of the stiff-legged deadlift, which the
  catalog doesn't have. The original squats and hinges on both lower days; below advanced, one day
  opens with the squat and the other with the Romanian deadlift.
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
- **Minimalist Upper / Lower** — his machine versions lead again, the heavy 4–6 opener becomes
  8–12, and the lifts are spread over four days as in Lean & Strong.
- **Dumbbell Full Body** — the original alternates workouts A and B; the app runs a fixed week,
  so there is a third day (C) made of the same lifts.
- **Tiered Strength** — on three days the third alternates between the original's days 3 and 4.
- **Advanced Power + Size** — the catalog has no upright row, so that slot takes the nearest lift.
  Rack chins become chin-ups.
- **Powerlifting Base** — the close-grip bench is done on the Smith machine. The app files a
  close-grip bench under the bench press, and a day holds each exercise once.
- **Plans with advanced-rated lifts** (hanging leg raise, ab wheel, weighted pull-ups) give an
  intermediate an easier version, and the review says so.
- **Bodyweight Full Body** — nothing in it uses a dumbbell, a barbell or a machine. It needs a bar to
  hang from and a low one to row under. Doesn't move you to a harder variation on its own. Squats,
  hinges, rows and push-ups run to 12 reps. Dips and the extra core work start at advanced.

## Functional strength (December 2026)

The `athletic` goal is on the wizard again, as **Functional Strength**, now that there are plans
behind it. It was removed because it promised something the app couldn't deliver: the same split as
General Fitness under another name. The stored value is unchanged, so every client can read it.

**How a workout is built.** Something explosive while fresh (from intermediate), then the big lifts,
then turning or resisting a turn, then a loaded carry. That order, and training movements instead of
muscles, is common practice among coaches in this field. Neither plan copies a published program.

**What the research says, and what the plans do about it.**

- **Mobility: lift through a full range.** Resistance training improves range of motion about as much
  as stretching does ([Alizadeh 2023](https://pubmed.ncbi.nlm.nih.gov/36622555/),
  [Afonso 2021](https://pubmed.ncbi.nlm.nih.gov/33917036/)). The effect came from loaded work, not from
  bodyweight-only training. So the plans use deep, loaded positions (Cossack squats, lateral and
  rotational lunges, windmills in the catalog) and have no separate stretching block.
- **One leg at a time, but not only.** Strength is specific: one-side training improves one-side
  strength more, and two-side training two-side strength
  ([Zhang 2023](https://pubmed.ncbi.nlm.nih.gov/37123275/),
  [Liao 2021](https://doaj.org/article/dc3aec8ce1134f86a7dc466076653230)). Most of the work is one side
  at a time, with a two-leg squat and a two-leg hinge kept in every week.
- **Rotation: thinner evidence.** Studies of rotational power mostly use thrown medicine balls. We
  found no outcome study of cable or kettlebell chops. They are in the plans as controlled trunk
  work, and nothing in the app promises a harder swing or throw.

**Volume.** `volumeTargetFor('athletic')` keeps the athlete's own weekly ceiling and lowers the floor
to 4 sets. These plans spread the week over movements, so calves and biceps get little direct work on
purpose. With the usual floor the coach would add curls and calf raises to every workout.

**Level.** Every slot runs from the hardest version to the easiest, so one plan serves every level: a
Zercher squat for an advanced lifter is a goblet squat for a beginner. A dose written in seconds is
dropped when the level gate leaves an exercise counted in reps, or the reverse (`slotAtLevel`).

**Kettlebells.** The kettlebell plan's `only: 'kettlebells'` allows kettlebells, dumbbells, bands and
bodyweight, so a gym member on it is never handed a machine. Every list ends on a dumbbell or
bodyweight version. The two-hand swing stays rated advanced, so an intermediate is given the
kettlebell deadlift and can swap the swing in on the review.

## The other plans

The review shows one plan with its reasons and a button for two others. A beginner whose
equipment covers more than dumbbells always has Dumbbell Full Body as well: it joins as a third when
it isn't already one of the two, and it is never the recommendation there. `planChoices(query)`
returns them all, recommended first. The others are ranked by how much they compromise:

1. other plans that match every answer
2. plans written for a nearby goal, or the dumbbell plan for someone with more than dumbbells. The
   bodyweight plan is never offered to anyone who has equipment
3. the coach's own layout for the same days (for a beginner it comes before group 2: it is already
   machines and dumbbells at their level)
4. plans one or two days shorter, or one day longer; last, the coach's layout on other days

Level is never compromised, a plan never asks for equipment the athlete lacks, a plan that can't be
cut never runs past the athlete's time, and Glute Focus is only offered when glutes are a priority. Every option carries a `note` saying what it gives
up. Choosing one on different days changes this block only: the saved profile keeps the
athlete's own answer. Sport-support blocks have one plan and no button.

## Changing how an exercise is done

A block keeps its exercises. What changes is how some of them are done: another grip, one side at a
time, slower or paused reps (`src/data/planVariations.ts`, on top of
[`set-variations.md`](set-variations.md)). Three sources, in this order:

1. **The author's own.** A template slot can pin a variation (PPLUL's close-grip bench, PHAT's
   close-grip pulldown, Nippard's paused calf raises) or switch halfway (`later`: his two-grip
   pulldown and row).
2. **The second day of the week.** When a pulldown, pull-up, row or curl comes up twice, the
   second day uses another grip. Not for beginners, who learn faster by repeating.
3. **From halfway.** In the second half of the hard weeks, one or two smaller exercises per
   workout change (one for a beginner), written on the slot as `later: { week, …variation }`.
   `dayForWeek` turns it on; the week shows in the plan review and the day editor, where it can be
   switched off.

Limits, all on purpose:

- **Main lifts and lifts on a plan's own loading don't change** unless the author changes them.
  Their weekly weights are how progress is seen.
- **At most one one-sided exercise per workout**, and only on cables and machines where both sides
  share the load. It takes about twice as long.
- **Nothing changes in a block with fewer than four hard weeks**, or when halfway would be the
  peak week. Running and triathlon plans don't change either.
- **No planned drop sets.** An extension belongs to a set, not to an exercise, so a slot can't
  carry one yet.

Why this much and no more: some planned variation helps growth across a muscle and strength, while
constant or random changes can cost progress
([Kassiano 2022](https://pubmed.ncbi.nlm.nih.gov/35438660/)). One-sided and two-sided training
build similar muscle, and strength follows the version trained
([2025 meta-analysis](https://pubmed.ncbi.nlm.nih.gov/39794667/)), so the switch goes to accessories.
The exact week and the number of exercises are our choice, not a finding.

What reads it: the first workout done the new way starts from the lifter's other sets and says so;
after that, sessions are compared like for like. A style the plan scheduled is not taken as the
lifter's habit on other days (`expectedVariation(…, followedPrograms)`). A block's review judges each
lift on the way it was mostly trained, so switching to one arm halfway doesn't read as lost strength.

## Rules the data follows

- **The list is the choice.** `pickForSlot` only looks outside a slot's list when nothing on it fits
  the athlete's equipment, injuries or level. Within the list, an exercise from the current program or
  the log moves up about one place and a stalled one moves down. A `heavy` slot (5 reps or fewer)
  ignores the log.
- **`only` holds for the whole block.** Bodyweight Full Body, Dumbbell Full Body and Kettlebell Strength say what they may
  use (`PlanGear`, `src/data/gear.ts`). The planner, "Find replacement", the coach's "add an exercise"
  suggestions and the easier version offered mid-workout all keep to it, and to the athlete's own
  equipment. The search in the pickers shows everything, because that choice is the athlete's.
- `slot(...)` lists exercises best first; the first is the author's own lift. `original` names
  the author's lift when the catalog lacks it, and drives the reason shown in the review
  ("Straight from PHUL. You already train it, so your weights carry over." / "Takes the place of Front
  Squat in PHUL.").
- `heavy` marks a barbell squat or hinge the author programs even beside another one. It is
  exempt from the one-heavy-axial-lift rule, and an intermediate may be given an advanced lift
  there. Every other slot goes through `withinLevel`.
- `reuse` only *allows* a repeat. In a generated split it favours one.
- A dose written in seconds never lands on an exercise counted in reps, or the reverse, and
  negative pull-ups always stay at 5–8.
- **A second program never gets a plan that counts weeks.** `asWritten` plans load or schedule by the
  block week, and a program beside the main one has none, so `TemplateQuery.beside` leaves them out
  (`docs/side-programs.md`).
- The weekly ceiling is the goal's band plus the coach's own buffer (`HIGH_VOLUME_BUFFER`), so
  the coach doesn't spend the block undoing the plan.
- `planTemplates.test.ts` builds every plan for every level, day count and equipment it can be
  matched to; `blockSimulation.test.ts` trains each for ten weeks.

## Not built yet

- "Shake it up": a deliberate change of plan and main lifts.
