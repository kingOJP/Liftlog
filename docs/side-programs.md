# A second program beside the main one

LiftLog can run two programs at a time: the main block, plus one **side program** with its own
days. The case it was built for is a couple of mobility days next to a couple of strength days.

"Add a program" on the Journey page is the only way in. It opens the plan quiz for the second
program, with "Build it myself instead" for one made by hand, and it is gone while a second program
runs. The code is `src/data/sidePrograms.ts` (Swift: `SidePrograms.swift`).

## Which two can run together

Every goal is one of two kinds (`programKind` in `plan.ts`), and the two programs are never the
same kind:

| Kind | Goals |
|---|---|
| Building | Muscle Growth, Strength, Fat Loss, General |
| Supporting | Functional Strength, Support Another Sport |

- The second program's quiz lists only the goals of the other kind.
- While a second program runs, the main program's quiz greys out that program's kind and says why.
- A block that is queued already counts as the main program.
- A program built by hand has no kind (`sideProgramKind` is null) and never rules anything out.
- A stopped program can only start again if nothing else runs beside the main one and the kinds
  still differ. `restartBlocker()` returns the sentence that says why not.

**The limit is a rule of the screens and of `startSideProgram`, not of the data.** If two devices
each start a second program while offline, both are kept and both show up. Dropping one would lose
someone's program.

## How it works

The main program didn't change. `liftlog_program` is still the active block's program, and
starting a block still replaces it. A side program is a separate record on the journey document
(`PlanState.sidePrograms`), so nothing that happens to a block can touch it.

| | Main block | Side program |
|---|---|---|
| Length | weeks, with phases and a deload | runs until it is stopped |
| When a new block starts | replaced | carries on |
| Name | "Block 2 · Strength", or the athlete's own | the athlete's own, or its goal |
| Coach changes to sets | yes | no |
| Suggested weights and reps | yes, for the block's goal | yes, for its own goal |
| End-of-block review | yes | no, and its workouts don't count in the block's |

**The day id tells them apart.** A side day's id is the moment it was created (epoch ms). Main
program days count up from 1 and one-off workouts are negative, so `isSideDay(dayId)` works on any
logged workout without a lookup, even after the day is gone. Ids are never reused.

**Nothing is deleted.** A stopped or removed program keeps its days, and a removed day leaves its
name in `pastDays`, so History can always say what a workout was.

## The quiz for a second program

It is the same wizard (`PlanSetupView` with `second`), with these differences:

- **No block length, deload, start date or race date.** It starts straight away and runs until it is
  stopped. `PlannerInput.besideDays` (how many days the main program has) tells the planner this, and
  the proposal then has no weeks and no changes partway.
- **No plans that count weeks.** A published plan with its own loading or schedule (`asWritten`) needs
  block weeks, so `TemplateQuery.beside` leaves those out. The alternatives stay within the kind too.
- **Days** start at 2 and stop where the two programs would pass seven a week.
- **Its answers stay its own.** Days, time, equipment and muscles don't overwrite the main program's
  saved answers. Only experience and the sport are saved, because they are about the athlete, and
  experience is saved for this program's goal only (see below). The equipment is stored on the program and is what its days are planned and swapped with.
- **Sport hours count both programs.** If one of them supports a sport and the two add up to more
  lifting days than its hours leave room for, the review says so.

## Experience

The quiz asks how long the athlete has trained for *this* program's goal, and the answer is kept for
that goal (`TrainingProfile.experienceByGoal`). An advanced lifter can add a functional program as a
beginner, and neither program changes the other's level.

- Its workouts use its own goal's level: `getExperience(side)`, next to `getGear(side)`.
- Gym lifts still go by the athlete's best lifting answer, so that lifter keeps the barbell lifts in
  a functional program and starts easy on the single-leg, sideways and turning work.
- Its workouts count toward leveling up at its goal, and never toward the block's. The "level up"
  card on Journey covers both programs and names the goal it means.

## Starting one from code

`startSideProgram()` is the one way in, and returns null when one is already running. Hand it the
days a planner built:

```ts
startSideProgram({
  name: 'Mobility',
  days: proposal.days,       // ids are ignored; side days get their own
  goal: 'general',           // what its exercises are dosed and judged for
  light: true,               // see below
  templateId: 'my-template', // optional; its equipment limit (`only`) then holds for these days
  equipment: 'minimal',      // what the athlete said they have for it; also what gives it a kind
});
```

Then refresh and sync the way `App.sideProgramsChanged()` does.

- **`light`** is for easy work. Its sets stay out of weekly muscle volume. Without it, two mobility
  days of goblet squats and hip work can push quads and glutes over the weekly ceiling, and the
  coach would then trim lifting sets to make room. Leave it off for real training, such as an arm day.
- **Plan each program from its own days.** `buildPlanProposal` takes the current program so it can
  keep familiar lifts. Pass the side program's days (or `[]`), not the main program, and set
  `besideDays`.
- **Block-only fields do nothing on a side day**, because it has no block week: `phases` on a day,
  and `weeks`, `later` and `loading` on a slot. A plan that relies on those should be a main block.
- **A new `Goal`** (a mobility goal, say) needs adding on both clients, and to `programKind` as
  supporting, or the quiz won't offer it for a second program. If its work is easy, the quiz also has
  to pass `light: true`. An iPhone build that doesn't know the goal skips that program and leaves the
  rest of the journey alone, and the server keeps it.

## Naming the main program

The main program can have a name too, from the last step of the quiz or "Name it" on Journey. It is
optional: clearing it brings back the automatic "Block 2 · Strength". It is stored on the block as
`title`, next to the automatic `name`, so show a block through `blockTitle()` (Swift `shownName`).
Planning on with the same goal keeps the name.

## What each engine does with side days

- **Next up** picks the program that has done the smallest share of its days this week, and the
  main program on a tie.
- **Suggested weights** come from the program's own workouts. If both programs train squats, the
  light squats don't pull the heavy ones down. A lift the program has never trained starts from the
  whole log.
- **Progress** judges a lift trained in both on the main program's sessions, unless the main
  program hasn't trained it for 21 days. A side workout logged in the block's deload week isn't
  treated as a deload.
- **Weekly volume, the heatmap and the coach's set changes** count side days unless the program is
  `light`.
- **The block review** counts only the block's workouts, except for muscle volume, which takes both.

## Sync

Each side program carries its own `updatedAt`, and the newer copy of each one wins, whatever
happens to the rest of the journey document (`worker/planMerge.ts`, `SyncMerge.swift`). An edit
to one never bumps the document's clock, so renaming a mobility day offline can't outrank a block
started on another device. A client that doesn't know about side programs leaves the field out,
which never erases them.

The main program's name has its own clock as well (`titleAt`). The newer name of each block wins, so
naming a program offline can't undo a block started on another device.

There is no database change: they travel inside the `training_plans` document.

## iPhone app

It does everything the web app does here: the quiz from Journey (`PlanSetupView(second: true)`),
building one by hand, editing its days, training them, stopping it, starting it again and removing it
(`SideProgramSheet.swift`), and naming the main program. The day editor
covers names, exercises, order, sets and reps. Pinned grips and rep styles, and the coach's
suggested replacements, are still web only.
