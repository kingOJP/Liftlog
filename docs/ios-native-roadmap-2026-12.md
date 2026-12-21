# LiftLog on iPhone — state of the native app and the road to the App Store

_December 2026. Companion to the "Native iOS app + engine parity" section of `CLAUDE.md`,
which stays the source of truth for the rules; this document is the status report and the plan._

## 1. Where the app is today

The repo now ships two clients on one backend. The PWA is unchanged. The native app lives in
`ios/` and shares the worker (`/api/*` on Cloudflare), the D1 database and every engine.

| Layer | State | Proof |
|---|---|---|
| Engines (`ios/LiftLogCore/Sources/LiftLogCore/Engines`) | Complete Swift port of every `src/data/` engine: analytics, recommendations, coach, insights, planner, sports, strength, substitution, dosage, retrospective, metrics, heatmap, variations, units. | 23 parity suites, ~15,000 fixture cases, 100% match (`swift test`). |
| Models + store | Codable mirrors of every stored/synced document; SQLite store with the PWA's keys and JSON byte for byte; atomic session writes. | `ModelsParityTests`, `LegacyDecodeTests`, `StoreTests`, `StoreMaintenanceTests`. |
| Sync + auth | Sync v2 client (pull before first push, ETag, per-document merge, tombstones), Keychain token store, Apple sign-in, Google sign-in without an SDK (PKCE), account linking and deletion. | `SyncClientTests` (new iPhone, device switch, two-device offline edits), `SyncParityTests`. |
| Journey lifecycle | Activation, pending activation, cancel, complete, migration, reconcile, week anchor, coach decisions, 1RMs and goals. | `PlanStoreWriteTests`. |
| App (`ios/LiftLog/LiftLog`, ~3,400 lines SwiftUI) | Sign in, Today, Workout (drafts, coach banner, prescription prefill, rest timer, variations, mid-workout add, edit mode), History, Progress (Coach / Progress / PRs, Swift Charts), Journey, Settings, quick workouts. | Driven end to end in the iPhone 17 Simulator, including a draft surviving a hard kill. |
| Startup / no-data-loss | `AppModel.loadAccount` runs `App.tsx`'s sequence in the same order: account-switch wipe before any sync, legacy id migration, guid pinning, ghost purge, pull, journey settle (never installs a block mid-workout), heal, re-anchor, push. Failed pushes retry on the next foreground or 60 s tick. | Code review against `App.tsx`; unit tests on each step. |

Configuration already in place: iOS Google OAuth client id in the `LIFTLOG_GOOGLE_CLIENT_ID`
build setting (carried by `ios/LiftLog/Info.plist`), worker vars `GOOGLE_IOS_CLIENT_ID` and
`APPLE_BUNDLE_ID` in `wrangler.jsonc`, worker origin `LIFTLOG_API_BASE_URL`.

### What is still web-only

The app says so on screen and points at the web app. None of it is blocked on engine work; the
engines are ported. It is UI.

| Feature | Web source | Size | Notes |
|---|---|---|---|
| Plan wizard | `PlanSetupView.tsx` | 988 lines | The highest-value gap: a new user cannot start a block from the phone. One question per page, pre-filled on replan, review-and-activate. `Planner.buildPlanProposal` and `PlanStore.activateProposal` are ready. |
| Day editor | `DayEditView.tsx` | 331 | Add/remove/reorder slots, `SlotDoseEditor`, "Find replacement" (`Substitution` is ported), hand-built programs, "＋ Add a day". |
| Exercise library + metadata | `ExerciseListView.tsx`, `ExerciseMetaView.tsx` | 430 | Browse, edit muscles/equipment/weight type, archive, delete (tombstone), restore. Needed for the heatmap's "missing primary muscle" fix-up. |
| 1RMs screen | `StrengthView.tsx` | 489 | The phone has entry (`StrengthSheet`); the %-of-1RM program table, projections detail and "design a block around this lift" are not there. |
| Glossary + instruction sheets | `GlossaryView.tsx`, `InstructionSheet.tsx` | 300 | `instructions.ts` is compiled data, not yet ported to Swift (the only non-engine data file missing). |
| Sharing by QR | `ShareWorkoutModal.tsx`, `SharedWorkoutView.tsx`, `share.ts` | 140 + data | Generate + scan. Scanning needs the camera permission string. |
| Block deferral | `planStore.deferActiveBlockToNextWeek` | small | "Finish the week on the previous workouts". Not ported to Swift. |

### Update — engine framework pass (later in December)

The table above listed the remaining gaps as "UI only". An audit of every `src/data/` export
against LiftLogCore found that was not quite true, and this pass fixed it:

- **Sync was incomplete.** The Swift client ignored the user's exercise metadata overrides,
  the global metadata layer and admin merges. Now pulled, merged by clock, pushed, and applied.
- **Now in LiftLogCore with parity fixtures:** search, quick-workout day, the share codec,
  instructions (generated from `instructions.ts`), block deferral.
- **Per-set timestamps** (item 2 of section 5) are recorded on web, worker and iOS.
- **`RestTimer`** is the deadline model item 1 of section 5 needs; `RestTimerView` uses it and
  persists it. Scheduling the notification / Live Activity from `endsAt` is the remaining work.
- **`swift test` runs on Linux**, so engine work no longer needs a Mac (the app target does).

Still open from this document: the native screens for the day editor, exercise library,
sharing, glossary/instructions and deferral; HealthKit (4.1–4.3); the release checklist.

### Known small defects (from the Simulator run)

- "1 workouts in the last 7 days" — shared TS + Swift copy bug in `insights`; fix both and regenerate fixtures (needs a machine with Node; this Mac has no `npm`).
- "Then: 135 lbs × —" when there is no rep target — same string as the PWA; a nicer "load only" line would be a shared change.
- Scrolling the active card to the top can leave the collapsed card above it under the inline nav bar until the next scroll.
- Catalog names are specific ("Flat Barbell Bench Press", "Barbell Back Squat"); searching "bench" works, but a few plain aliases in the search index would help.

## 2. Testing in Xcode

### Today

- Open `ios/LiftLog/LiftLog.xcodeproj` (not the repo folder) so the `LiftLog` scheme and the local
  `LiftLogCore` package resolve. The `LiftLog/` source folder is a file-system-synchronized group:
  a new `.swift` file is in the target without touching the project file.
- Run on a Simulator; the sign-in screen has a `#if DEBUG` "Explore without an account" link that
  uses the local store with no server. Release builds do not contain it.
- `swift test` in `ios/LiftLogCore` covers engines, store, sync and journey (63 tests). CI runs it
  and builds the app unsigned for the Simulator on every PR.
- Verifying UI from the command line: build with `-derivedDataPath`, `xcrun simctl install`,
  `xcrun simctl launch app.liftlog.ios`, screenshot with `xcrun simctl io … screenshot`.

### To add

1. **A unit-test target for the app.** `WorkoutSession` is a plain `@Observable` class with no UI
   dependency; its logging, draft, advance-to-next and finish logic should be tested against an
   in-memory `LiftLogStore` the way `SyncClientTests` test `SyncClient`. Same for `AppModel`'s
   startup order with a `FakeServer`.
2. **UI tests (XCUITest)** for the three flows that protect data: log → leave → resume → finish;
   kill mid-workout → relaunch → resume; sign in as a different account → wipe → pull. The
   Simulator script the agent ran is the spec.
3. **Run on a real iPhone.** Needs a signing team (free Apple ID works for 7-day installs; a paid
   account for TestFlight). Haptics, the keyboard, Dynamic Island and background behaviour only
   show on hardware.
4. **A seeded test database.** A `LiftLogStore` fixture with two years of history (the parity
   fixtures already contain realistic sessions) to see Today, Progress and the coach with data,
   and to profile the synchronous snapshot build on the main actor.
5. **Parity fixtures from CI, not laptops.** The `ios` job already regenerates and diffs them;
   document that a laptop without Node must leave engine copy alone.

## 3. Shipping to the App Store

### Accounts and identifiers

- Paid Apple Developer Program membership. Register bundle id `app.liftlog.ios` with the
  **Sign in with Apple** capability; set the team in the target (both configurations have
  `DEVELOPMENT_TEAM = ""` today).
- Apple's Sign in with Apple requirement (guideline 4.8) is met because the button exists; it
  only works once the capability is on the signing profile. Keep the worker's `APPLE_BUNDLE_ID`
  equal to the bundle id.
- App Store Connect record, privacy policy URL (the PWA needs one anyway), support URL.

### Project work before the first upload

| Item | Why |
|---|---|
| App icon | `AppIcon.appiconset` is empty. One 1024×1024 PNG; dark and tinted variants optional. |
| Launch screen | Generated (`UILaunchScreen_Generation`) — fine, but set the background colour to the theme's `#0a0a0f` so cold start does not flash white. |
| Privacy manifest `PrivacyInfo.xcprivacy` | Required for every upload. Declare: tracking = no; collected data = email address, name, fitness data (linked to identity, not used for tracking); required-reason APIs: none today (no UserDefaults, no file timestamps beyond SQLite's own). Re-check when HealthKit lands. |
| App privacy "nutrition label" in App Store Connect | Mirrors the manifest. |
| `ITSAppUsesNonExemptEncryption = NO` | HTTPS only; avoids the export-compliance question on every build. |
| Version/build numbers | `MARKETING_VERSION 0.1`, `CURRENT_PROJECT_VERSION 1`. Move to `1.0` and let CI bump the build number. |
| Reviewer access | The app requires sign-in and the debug bypass is compiled out, so provide a Google test account in App Review notes (and make sure the OAuth consent screen is **published**, not in Testing, or the reviewer's account cannot sign in). |
| Account deletion in-app | Already there (Settings → Delete account, double confirmation, `DELETE /api/account`). Guideline 5.1.1(v). |
| Accessibility | Audit Dynamic Type (every text uses text styles; check the stat tiles and heatmap rows at the largest sizes), VoiceOver labels on the icon-only buttons (rest timer ±15, dismiss, quick-workout +), contrast of `Theme.faint` text on `Theme.card`. App Store accessibility labels are self-declared from 2025. |
| iPad | `TARGETED_DEVICE_FAMILY = 1` (iPhone only). Fine for 1.0; the layouts are single-column and would run on iPad with "Designed for iPhone". |
| Session renewal | Native session tokens live 30 days (`SESSION_SECONDS` in `worker/identity.ts`) and are not refreshed. On a 401 the app flags `authExpired`, keeps everything local, and Today/Settings ask for a sign-in; nothing is lost, but a monthly re-login is friction. Add a sliding renewal (`POST /api/auth/native/refresh` that re-issues before expiry) before external TestFlight. |
| Crash + performance visibility | Xcode Organizer crash logs and MetricKit are free; add nothing third-party until there is a reason. |

### Release pipeline

- Simplest: Xcode Cloud (included with the developer membership) — a workflow on `main` that
  runs `swift test`, archives, and uploads to TestFlight. Alternative: fastlane `match` + `gym` +
  `pilot` from the existing GitHub Actions macOS job.
- TestFlight internal testing first (your own devices), then an external group.
- Keep the PWA and the app on the **same worker deploy**: a sync-shape change ships to the worker
  and the PWA on push, but the iPhone update arrives days later. The merge rules already
  tolerate unknown fields and newer vocabularies ("tolerated, not rejected"); keep it that way,
  and never remove a field the app still sends.

## 4. Apple Health integration

HealthKit is the one capability that makes the phone strictly better than the PWA for this
app's coaching, and `CLAUDE.md` already names the two engine inputs it would unlock. Keep the
same split as everything else: **HealthKit is a device adapter; the engines stay pure and
cross-platform, fed through synced documents.**

### 4.1 Write strength workouts to Health

- On Finish, save an `HKWorkout` of activity type `.traditionalStrengthTraining` with the
  session's `startedAt`/`completedAt` (the app already captures the real training window —
  `completedAt` is the last logged set). Set `HKMetadataKeyExternalUUID` to the session GUID so
  the write is idempotent, and so an edit (`rewriteSessionSets`) or deletion can find and replace
  or remove the Health sample. Do not write energy; Health estimates it.
- Never block Finish on Health: write after the SQLite commit, off the critical path, and retry
  on failure. A Health failure must not be able to lose or delay a workout.
- Settings → "Apple Health" toggle; request authorization there, not at launch.
- Needs: HealthKit entitlement, `NSHealthUpdateUsageDescription`.

### 4.2 Read endurance training for the sport-support budget

- Today `TrainingProfile.sport.load` is a self-reported weekly-hours bucket captured once in the
  wizard and consumed by `sports.liftBudget`; `CLAUDE.md` lists "Cardio awareness v2" as the fix.
- Read `HKWorkout` samples of running, cycling, swimming (and walking for hiking-type load) for
  the trailing 4 weeks; derive weekly hours. Write the derived number onto the synced profile
  (a new optional field such as `observedWeeklySportHours` with its own `updatedAt`), so the
  planner on **every** device, including the PWA, sees it. Engine change = TS + Swift + parity
  fixture, per the rule.
- Surface it on Journey ("Health shows 6.5 h/week of running; your plan assumed 4–6") with a
  one-tap "use this" that updates the profile, rather than silently re-budgeting a block.
- Needs: `NSHealthShareUsageDescription`, read authorization for workout types.

### 4.3 Body weight

- `CLAUDE.md` future milestone "Body-weight log": bodyweight-exercise e1RM and "total lifted"
  should include the lifter. Read `HKQuantityType.bodyMass`, most recent sample per day, and
  store a small synced series (date, kg) on the plan document or its own synced table. The
  analytics change (adding body mass to bodyweight set load) is an engine change with parity.
- Optional write-back if the app ever adds a weight entry field.

### 4.4 What not to do

- Do not read heart rate or sleep for the effort problem. `CLAUDE.md` rejects self-reported RPE
  and drop-off inference with reasons; a wrist heart-rate during a set is noisier than either.
  The honest effort proxy named in `docs/adaptive-engine-roadmap.md` is per-set timestamps,
  which the native logger can record cheaply (Stage 0) without Health.
- Do not make Health the store of record for anything. The SQLite store + worker remain the
  source of truth; Health is an export and an input.

## 5. Other native capabilities worth doing, in order

1. **Rest timer in the background.** Today the timer only counts while the app is in front.
   Schedule a local notification at the deadline (`UNUserNotificationCenter`, needs permission)
   and a **Live Activity** on the Lock Screen / Dynamic Island showing the countdown. Biggest
   day-to-day quality jump for a logging app.
2. **Per-set timestamps (Stage 0 of the adaptive roadmap).** Stamp each logged set's time on the
   draft and the set log; the schema is additive and the worker validation tolerates extra fields
   after a matching migration. Gives set duration and rest intervals to the future estimator.
3. **Background refresh.** `BGAppRefreshTask` to pull every few hours so Today is current when
   opened after days away. The 60 s foreground tick already covers the common case.
4. **Widgets.** Today's next workout + week progress as a Home Screen widget; a Lock Screen
   widget for "sets this week". Reads the SQLite file through an App Group — move the database
   into the shared container first.
5. **Siri / App Intents.** "Start my next workout", "log a quick workout" — thin wrappers over
   `AppModel`; keep irreversible work out of intents.
6. **Apple Watch.** Later. The honest version is a logging companion (set counter, rest timer,
   heart rate for the record), which needs its own store and the same merge rules.
7. **Offline-first for a new device.** Already correct (pull before push); add a visible "first
   sync" progress state for large histories.

## 6. Recommended sequence

1. Push the current branch; confirm the worker picked up `GOOGLE_IOS_CLIENT_ID`; sign in on the
   Simulator with the real Google account and watch the full history arrive (this is the first
   real end-to-end sync of the native app).
2. Join the developer program; set the team; run on an iPhone; Sign in with Apple end to end
   (including the "already use LiftLog?" link prompt with a hide-my-email address).
3. Plan wizard natively (largest gap), then the day editor and exercise metadata screens.
4. App icon, privacy manifest, encryption flag, accessibility pass, App Store Connect record,
   TestFlight internal.
5. HealthKit 4.1 (write) and the background rest timer, then TestFlight external.
6. HealthKit 4.2 and 4.3 with their engine changes, per-set timestamps, widgets.
