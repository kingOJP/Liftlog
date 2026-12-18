# Lift video analysis — scope

_December 2026. A scope, not a schedule. Companion to `docs/ios-native-roadmap-2026-12.md`
(where native capabilities are sequenced) and `docs/adaptive-engine-roadmap.md` (whose effort
problem this feature bears on)._

The ask: on iPhone, record or import a video of a lift, track the bar's path and speed and the
lifter's positions, and turn that into coaching — for the lift on screen and, where it is
justified, for the plan.

## 1. Summary

The ask is three capabilities that share a camera and almost nothing else. They differ in how
well a single phone can measure them, and the scope follows the evidence rather than the wish.

| Capability | What a single phone camera supports | Scope |
|---|---|---|
| **Bar speed** | Good, under conditions: filmed side-on, a known scale in frame (the plate), the plate identified by the user. One app in that configuration matched a linear transducer; others in the same study did not. | Build first. |
| **Bar path** | Same tracker, no extra cost. The vertical component tolerates an oblique camera; the horizontal one needs a true side view. | Comes with bar speed. |
| **Body position** | Mixed. Side-view (sagittal) joint angles are usable. Knee cave and back rounding — the two faults people most want caught — are where single-camera pose estimation is weakest. | Narrow, later, and only what a side view can measure. |

**Recommendation.** Do a small spike on real gym footage first (Phase 0, §7); it decides whether
the simple tracker works and costs days, not weeks. If it passes, build bar speed + path for one
filmed set with descriptive readouts only (Phase 1). Technique observations (Phase 2) and
plan-level use (Phase 3) are each gated on the phase before having produced numbers worth
trusting.

## 2. What the research supports

Figures below come from abstracts and search summaries; the full texts were not reachable from
the environment this was written in. **Re-read the papers before any number here becomes a
threshold in code.**

**Bar speed from a phone.** A 2024 PLOS ONE study compared three camera apps with a linear
position transducer and 3D motion capture on squat, bench and deadlift, phones on a 1 m stand
3 m from the end of the bar. Results split by app: one (Qwik VBT, which had the user select the
plate in each video) was reported at 0.01–0.03 m/s RMSE with no missed reps — on par with the
transducer; the other two were not comparably valid except one of them on bench. A 2025 study
found one of those apps short of its reliability criteria, and a review of six commercial apps
concluded phone apps are, as a class, less valid than laboratory systems. The reading that fits
all of it: **the measurement is achievable, and the implementation is what decides** — which is
why this scope puts a validation gate ahead of every feature that consumes the number.

**Speed as a measure of effort.** Velocity falls as a set approaches failure. Generic rules
("20% velocity loss = N reps left") do not hold up: velocity loss alone was a weak predictor of
reps to failure in back squat, and the share of reps completed at a given loss varies between
sessions. **Individual** relationships do better — a lifter's own velocity-to-reps-in-reserve
model built in one session predicted within about two reps in a later one, where pooled models
did not. So effort from velocity is a per-lifter, per-lift calibration, not a lookup table.

**Body position from one camera.** Against 3D motion capture, 2D pose estimation is a reasonable
stand-in for most sagittal-plane angles. It is poor for frontal-plane knee angle in a single-leg
squat (r ≈ 0.20), lumbar flexion carried errors above 10° for one model in a 2026 review, and
squat knee angle was under-read in some trials, with results sensitive to camera angle, distance
and clothing. No study was found that validates single-camera knee tracking in a loaded barbell
squat. Plates also hide the hips and torso from exactly the side view bar tracking wants.

**Feedback itself.** A 2023 meta-analysis (20 studies) found that showing lifters their bar
velocity raised it by about 8% acutely, with visual feedback beating verbal and per-rep feedback
beating less frequent. The numbers are worth showing even before any engine reads them.

## 3. Why this matters to this app: the effort gap

`CLAUDE.md` and the adaptive-engine roadmap record that the engine cannot see effort, and reject
both fixes on offer: self-reported RPE (inaccurate where it matters, and this app already
removed its difficulty rating) and set-to-set rep drop-off (a set stopped early for scheduling
reasons looks identical to one taken to failure). The roadmap names set duration as "the one
genuinely objective effort proxy available on a phone".

Bar velocity is a second one, and a better one, because it separates the two cases drop-off
inference cannot: a set stopped with four reps in hand shows little velocity loss, a set ground
to failure shows a lot — whatever the rep count says. Two honest limits come with it. It only
means something when every rep is pushed with maximal intent, so tempo and paused sets (already
tagged on the set log via `technique`) are excluded. And it exists only for filmed sets, so any
engine that reads it must treat it as optional evidence, never as a required input.

This is the strongest reason to build the feature, and it is why bar speed comes first.

## 4. Architecture

### 4.1 A device adapter, like HealthKit

The native roadmap's rule for HealthKit applies unchanged: **the camera is a device adapter; the
engines stay pure and cross-platform, fed through synced documents.**

| Layer | Where | Notes |
|---|---|---|
| Capture / import | App target: `LiftRecorderView`, `PhotosPicker` | AVFoundation, no audio input (no microphone permission). |
| Tracking | New package target (e.g. `LiftLogVision`) beside `LiftLogCore` | Vision + AVFoundation. Kept out of `LiftLogCore`, which stays pure Foundation. Vision also runs on macOS, so `swift test` on the CI macOS runner can cover it with a few short fixture clips. |
| Kinematics | `LiftLogCore/Engines/Kinematics.swift` | Pure: a time series of bar positions (+ pose keypoints) in, reps / per-rep velocity / range of motion / tempo / path deviation out. Tested on recorded traces — no camera, no video in CI. |
| Stored measurement | Set log (shared shape) | TS + Swift + worker + `models` parity fixture, per the existing rule. |
| Consumers | Shared engines (`src/data/` + Swift) | Anything that *reads* stored measurements is an ordinary engine change with parity fixtures. |

**One deliberate exception to engine parity:** the trace-to-metrics math is Swift-only. It is
signal processing for a sensor the PWA does not have; the PWA displays stored results and never
recomputes them. This is a decision to confirm (§10), not an assumption to slide in.

### 4.2 The pipeline

Analysis runs **after** recording, as one offline pass over the file (`AVAssetReader`). Capture
and import then share a code path, there is no thermal or battery pressure mid-set, and the
result is deterministic — the same clip always yields the same numbers, so it can be tested.

1. **Find the bar.** The user places a circle on the near-side plate in the first frame;
   `VNTrackObjectRequest` follows it. This mirrors the configuration that validated best (§2).
   Vision has no barbell detector, and `VNDetectTrajectoriesRequest` is built for parabolic
   flight, not a lift. A custom Core ML plate detector that removes the tap is a later
   improvement, not a prerequisite.
2. **Scale.** The plate is the ruler: a full-size plate is 450 mm (bumper standard; iron 45s are
   close but vary by maker — check in Phase 0). No full-size plate on the bar → fall back to
   the lifter's height, flagged as lower confidence.
3. **Reps.** Smooth the vertical position, find turning points above a minimum excursion (so the
   unrack, walk-out and re-rack are not reps), take concentric phases. Timing comes from frame
   presentation timestamps, never an assumed frame rate.
4. **Pose (Phase 2).** `VNDetectHumanBodyPoseRequest` per frame; among several people, the
   lifter is the body whose wrists sit at the tracked bar.
5. **Confidence, always.** A lost track stops and asks for a re-select; it is never interpolated
   silently. A joint Vision is unsure of produces "couldn't see", never a verdict.

Two geometric facts shape the capture guidance. Rotating the camera about the vertical axis does
not foreshorten vertical distances, so **vertical speed survives an oblique view** while
horizontal bar path does not. Tilting the phone up or down distorts both, so the capture screen
checks the phone is upright (CoreMotion). And frame rate bounds accuracy: locating each end of a
0.6 s concentric to within a frame is roughly ±11% at 30 fps, ±5% at 60, ±3% at 120. **Record at
60 fps; accept slower imports with a lower-confidence flag.** (Reasoned, not yet measured —
Phase 0 checks both.)

### 4.3 The stored shape

One optional object on the set log, on the same footing as `order`, `technique` and `grip`:
schemaless, absent on unfilmed sets, legacy rows byte-identical.

```ts
bar?: {
  v: number[];              // mean concentric velocity per rep, m/s
  rom?: number;             // mean concentric bar travel, m
  cal: 'plate' | 'height';  // how the scale was set
}
```

A few dozen numbers per filmed set. The full bar-path trace stays on the device in Phase 1.
Technique flags (Phase 2) would be a further optional `flags?: string[]` from a compiled
vocabulary, decoded leniently like `technique`.

What that touches, because nothing here tolerates unknown fields today:

- **Worker** — `validatePush` checks the shape; the document builder in `worker/sync.ts`
  rebuilds each set from a whitelist of fields, so `bar` must be added there or it is dropped
  on every push. No D1 migration: sets live in the `sets_json` blob.
- **TypeScript** — `SetLog`, the session-document mapping, and the edit-session carry-through in
  `WorkoutView.tsx`. The PWA never produces the field but must round-trip it, or editing a
  filmed session on the web deletes its measurements.
- **Swift** — `SetLog`, `SessionDocSet`, `DraftSet` (a draft that survives a kill keeps its
  measurement) and the app's `SetEntry`; `models` parity fixture regenerated.
- **Rollout order** — worker and PWA carry-through ship first; the iPhone starts writing the
  field a release later. The native app has no shipped build yet, which is the cheap moment to
  add the field to its models.

### 4.4 Video files and the no-lost-data rule

The rule has to be stated for a new kind of data. **The measurements are the data**: they sync
and merge like every other set field. **The clip is a device-local attachment**, roughly 90 MB
per minute at 1080p/60, and it does not sync in this scope.

- The app says so where the clip is shown: a new phone has the numbers, not the videos.
- Clips are never auto-deleted. Settings shows storage used and offers explicit removal; an
  imported clip is still in Photos, and an in-app capture offers "Save to Photos".
- Clips live in the app's Documents container (not Caches, which iOS may purge), **in a
  per-account folder**. The account-switch wipe hides another account's clips rather than
  deleting files the server could never restore.
- Account deletion removes them, as it removes everything else.

### 4.5 Permissions and privacy

- `NSCameraUsageDescription` for capture. No microphone (video-only capture). `PhotosPicker`
  runs out of process and needs no library permission; "Save to Photos" needs the add-only key.
- Everything is on-device. No frame leaves the phone, which also settles the other people in
  the gym who end up in shot. The privacy label is unchanged (velocities are fitness data,
  already declared); it changes only if clips ever sync.
- Copy stays on technique, never injury or diagnosis.

## 5. Flow in the app

- **From the open exercise card** (barbell lifts in scope only): "Film this set" → framing
  guide (side-on, whole bar path in frame, phone upright) → record → stop → confirm the plate →
  a few seconds of analysis → results. The rep count pre-fills the reps field; the user still
  taps Log set.
- **From a logged set** (card, History, `ExerciseHistorySheet`): "Add a video" → pick from
  Photos → same analysis, attached to that set. This path needs no camera, so it runs in the
  Simulator and is the one to build first — the app has not run on a physical iPhone yet.
- **Results sheet**: per-rep velocity bars with the loss across the set, the bar path drawn over
  a still frame, tempo per rep, and replay with the path overlaid.

Lifts in scope: barbell squat, bench (flat / incline / close-grip), conventional and Romanian
deadlift, overhead press — a full-size plate to track, a vertical path, a side view that means
something. Out for now: dumbbells, machines, bodyweight, rows, hip thrusts.

## 6. Coaching output

### 6.1 The individual lift

**Phase 1 — descriptive, no verdicts.** Rep count, speed per rep, velocity loss, range-of-motion
consistency, eccentric / pause / concentric time, horizontal bar drift, and the height where the
bar slowed most. Stated as facts with the lifter's own previous filmed set alongside.

**Phase 2 — a small rule set per lift, side view only**, each mapped to the cue the instruction
sheet already gives for that lift, shown only when seen on several reps and above a confidence
gate:

| Lift | Measurable from the side |
|---|---|
| Squat | Depth (hip vs knee) and its consistency; hips rising faster than the chest out of the bottom; bar drifting forward of mid-foot |
| Bench | Touch-point consistency; bounce at the chest (velocity discontinuity); path finishing over the shoulders |
| Deadlift | Bar drifting away from the legs; hips rising before the bar moves; a hitch (stall then resume) |
| Overhead press | Path around the face and back over mid-foot at lockout; lay-back |

**Explicitly not judged**, because a single side camera cannot measure them (§2): knees caving,
back rounding, elbow flare, heels lifting, grip width. Several of those are on the instruction
sheet's fault list. For them the app shows the freeze-frame at the bottom of the slowest rep
next to that list and lets the lifter look — watching the replay is itself useful, and an
unreliable verdict is worse than none (the same argument that removed RPE).

Rules, not a language model: deterministic, offline in a gym with no signal, explainable, and
testable from recorded traces. Prerequisite: `instructions.ts` ported to Swift, already listed
as a native gap.

### 6.2 The plan

Each of these is a shared-engine change (TS + Swift + parity) and each waits for Phase 1 to have
produced weeks of validated data. In order of cost and risk:

1. **Speed at a matched load as progress evidence.** The same 225 moving 8% faster is strength
   gained with no change in reps. Shown in the per-exercise history first; a signal in
   `progress.ts` only after it has proven stable.
2. **Recurring technique findings → a suggestion.** The same finding across several sessions
   offers a change the app can already express: a rep style pinned on the slot (paused / tempo,
   `variations.ts`) or an easier variation (substitution's regression mode). Offered with a
   reason and Keep / Not this block, like coach adjustments — never auto-applied. The mapping
   from fault to fix is coaching convention, not trial evidence, and the copy should say
   "worth trying", not "this fixes it".
3. **Effort for the prescription engine.** A per-lift velocity → reps-in-reserve model fitted to
   the lifter's own filmed sets, read as optional evidence (a target hit with plenty in hand vs
   barely). This is the adaptive roadmap's territory: velocity is a second, lower-variance
   observation for its Stage 1 capacity filter. It should be built there, not bolted onto the
   branch cascade.

## 7. Phases

| Phase | Delivers | Size | Gate to pass before the next |
|---|---|---|---|
| **0 — Spike** | A standalone Swift tool on a Mac: clip in, plate selected, trace + per-rep speed out. Pose run on the same clips to see what plates hide. Nothing merged into the app. | Days | On ~20 of your own clips across the four lifts: rep count right on ≥95% of sets, track never silently lost, speed within ~0.05 m/s of hand-measured frames. Also answers: iron-plate diameter, oblique-angle tolerance, whether slow-motion imports keep real timestamps. |
| **1 — Speed + path** | Stored shape (§4.3) across worker / PWA / Swift; import flow, then capture; results sheet; rep-count prefill. Descriptive only. | About the plan-wizard port, plus one shared storage change | A month of real use: are sets actually being filmed? Numbers checked against a reference (a transducer or the app that validated) if one can be borrowed. |
| **2 — Technique** | Pose + the §6.1 rule table; instruction data in Swift; `flags` on the set log. | Medium, with open-ended tuning | Findings agree with your own eye on replay often enough to trust; "couldn't see" is common rather than wrong verdicts. |
| **3 — Plan** | §6.2, one item at a time. | Small (1), medium (2), large and tied to the adaptive roadmap (3) | — |

Implementation needs a Mac: Phase 0 is a Mac-side tool, and capture needs a physical iPhone
(the Simulator has no camera). The kinematics core and the storage change can be written and
tested without either.

## 8. Not in this scope

- **Live overlay or audio cues during the set.** Offline analysis first; real-time is a
  different performance problem and adds nothing to the measurement.
- **Syncing or sharing clips.** Needs object storage, a privacy-label change and a cost model.
- **Front-view analysis** (bar tilt, knee tracking). The evidence for the knee is poor (§2).
- **Automatic plate detection.** A trained model; only worth it if the tap proves to be the
  friction.
- **A language model reading video.** If one is ever added it should phrase measured numbers,
  not look at frames.
- **1RM predicted from a load–velocity profile.** Earlier literature found it unreliable for
  the free-weight squat; verify before reopening. The stored 1RM stays the measurement.
- **Capture in the PWA.**

## 9. Risks

| Risk | Why it is real | Mitigation |
|---|---|---|
| Tracking fails in a real gym | Rack uprights, mirrors, other plates, poor light | Phase 0 exists to find out before anything is built on it |
| Nobody films sets | Propping a phone 3 m away mid-workout is friction | Individual-lift value must stand alone; engines treat the data as optional; the Phase 1 gate measures adoption |
| Confident wrong technique advice | Single-camera pose errors (§2) | Side-view measures only, confidence gates, "couldn't see" |
| Plates hide the body | The view that suits the bar is the worst for the hips | Phase 0 measures it; depth may need a slightly oblique camera, which vertical speed tolerates |
| Scale error | Non-standard plates | `cal` recorded per set; within-set ratios (velocity loss) need no scale at all |
| Losing measurements through an older client | Set fields are whitelisted on every hop | Rollout order in §4.3 |

## 10. Decisions to make

1. **Priority.** The spike is cheap and can happen any time. Everything after it competes with
   the App Store path in the native roadmap (day editor, icon, TestFlight, HealthKit).
2. **Clips local-only** (recommended) or synced.
3. **Swift-only signal processing** (recommended) or mirrored in TypeScript for parity's sake.
4. **First lifts**: squat, bench, deadlift, overhead press (recommended).
5. **Rule-based advice** (recommended) or a language model.

## Sources

- Concurrent validity of smartphone apps for barbell velocity in powerlifting exercises, PLOS ONE 2024 — https://pmc.ncbi.nlm.nih.gov/articles/PMC11575817 (per-app figures as summarized at https://www.metric.coach/articles/concurrent-validity-of-novel-smartphone-based-apps-monitoring-barbell-velocity-in-powerlifting-exercises — vendor-affiliated; check against the paper)
- Validity and within-device reliability of the Metric application, 2025 — https://openrepository.aut.ac.nz/items/5efd836c-0430-4aab-841d-924fb2e18127
- Wearable and smartphone-based technologies for barbell velocity — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5581394/
- Individual vs general velocity–reps-in-reserve models, back squat — https://openrepository.aut.ac.nz/bitstreams/2017c738-7d4a-4673-b74c-35866bdbdc68/download and https://pmc.ncbi.nlm.nih.gov/articles/PMC10901726
- Velocity and velocity loss as predictors of reps to failure — https://pmc.ncbi.nlm.nih.gov/articles/PMC10203840 and https://link.springer.com/10.1007/s00421-023-05155-x
- Generalized reps-in-reserve models, Smith-machine bench, 2025 — https://digibug.ugr.es/rdf/handle/10481/103442
- 2D pose estimation vs 3D for knee valgus (landing task) — https://jssm.org/jssm-23-515.xml-Fulltext
- Pose estimation and mesh recovery vs motion capture, incl. squat knee angle — https://arxiv.org/pdf/2503.14760
- Single-camera markerless capture review (lumbar error, viewing geometry), 2026 — https://www.jmir.org/2026/1/e91609/PDF
- Camera angle and distance in squat / push-up pose estimation, 2026 — https://mhealth.jmir.org/2026/1/e82412/
- The effect of feedback on resistance-training performance and adaptations, meta-analysis 2023 — https://pmc.ncbi.nlm.nih.gov/articles/PMC10432365/
- Apple Vision: body pose in 3D — https://developer.apple.com/documentation/vision/vndetecthumanbodypose3drequest ; trajectories — https://developer.apple.com/documentation/vision/vndetecttrajectoriesrequest ; WWDC23 session — https://developer.apple.com/videos/play/wwdc2023/111241/

The single-leg-squat result (frontal-plane knee r ≈ 0.20) is from "Validity of an artificial
intelligence, human pose estimation model for measuring single-leg squat kinematics", found by
title in search results without a stable link.
