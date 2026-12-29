# Programs beside the main one

LiftLog can run more than one program at a time: a main block, plus any number of **side
programs** with their own days. The case it was built for is a couple of mobility days next to a
couple of strength days.

The code is `src/data/sidePrograms.ts` (Swift: `SidePrograms.swift`). Creating one by hand works
today from the dashboard and the Journey page. This page is mostly for whoever plugs a *designed*
program in.

## How it works

The main program didn't change. `liftlog_program` is still the active block's program, and
starting a block still replaces it. A side program is a separate record on the journey document
(`PlanState.sidePrograms`), so nothing that happens to a block can touch it.

| | Main block | Side program |
|---|---|---|
| Length | weeks, with phases and a deload | runs until it is stopped |
| When a new block starts | replaced | carries on |
| Coach changes to sets | yes | no |
| Suggested weights and reps | yes, for the block's goal | yes, for its own goal |
| End-of-block review | yes | no, and its workouts don't count in the block's |

**The day id tells them apart.** A side day's id is the moment it was created (epoch ms). Main
program days count up from 1 and one-off workouts are negative, so `isSideDay(dayId)` works on any
logged workout without a lookup, even after the day is gone. Ids are never reused.

**Nothing is deleted.** A stopped or removed program keeps its days, and a removed day leaves its
name in `pastDays`, so History can always say what a workout was.

## Plugging a designed program in

`startSideProgram()` is the one way in. Hand it the days a planner built:

```ts
startSideProgram({
  name: 'Mobility',
  days: proposal.days,       // ids are ignored; side days get their own
  goal: 'general',           // what its exercises are dosed and judged for
  light: true,               // see below
  templateId: 'my-template', // optional; its equipment limit (`only`) then holds for these days
});
```

Then refresh and sync the way `App.sideProgramsChanged()` does.

- **`light`** is for easy work. Its sets stay out of weekly muscle volume. Without it, two mobility
  days of goblet squats and hip work can push quads and glutes over the weekly ceiling, and the
  coach would then trim lifting sets to make room. Leave it off for real training, such as an arm day.
- **Plan each program from its own days.** `buildPlanProposal` takes the current program so it can
  keep familiar lifts. Pass the side program's days (or `[]`), not the main program.
- **Block-only fields do nothing on a side day**, because it has no block week: `phases` on a day,
  and `weeks`, `later` and `loading` on a slot. A plan that relies on those should be a main block.
- **A new `Goal`** (a mobility goal, say) needs adding on both clients. An iPhone build that
  doesn't know it skips that program and leaves the rest of the journey alone, and the server
  keeps it.

Not built: a "run this beside my current program" choice in the plan wizard. It would sit where the
wizard calls `activateProposal` and call `startSideProgram` instead.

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

There is no database change: they travel inside the `training_plans` document.

## iPhone app

It does everything the web app does here: create a program from Today or Journey, add and edit its
days, train them, stop it, start it again and remove it (`SideProgramSheet.swift`). The day editor
covers names, exercises, order, sets and reps. Pinned grips and rep styles, and the coach's
suggested replacements, are still web only.
