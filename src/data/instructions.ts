// How to do each exercise.
//
// Compiled catalog data on the same footing as difficultyFor(): app-owned,
// never synced, never a user override. Text only, by decision — no links or
// media to rot, and it works offline in a gym with no signal. Each entry is a
// one-line setup, three to five cues in the order a coach would say them, and
// the faults most people actually make. Custom exercises have no entry and
// the UI says so ("No instructions yet") rather than showing an empty sheet.
//
// Written for someone who has never been shown the movement. Plain words over
// anatomy; every cue is something you can check on yourself mid-set.

import { catalogDefFor } from './exercises';

export interface ExerciseInstructions {
  /** where you stand / sit / grip before the first rep */
  setup: string;
  /** what to do and feel, in order */
  cues: string[];
  /** the common ways it goes wrong */
  faults?: string[];
}

const INSTRUCTIONS: Record<string, ExerciseInstructions> = {
  // ── Chest ────────────────────────────────────────────────────────────────
  'flat-barbell-bench-press': {
    setup: 'Lie on the bench with eyes under the bar, feet flat on the floor, shoulder blades pulled back and down. Grip a little wider than shoulder width.',
    cues: [
      'Unrack and hold the bar over your shoulders with straight arms.',
      'Lower under control to your lower chest, elbows about 45° from your sides.',
      'Touch lightly, then press back up and slightly toward your face.',
      'Keep your shoulder blades pinned and your hips on the bench the whole time.',
    ],
    faults: ['Elbows flared straight out to the sides', 'Bouncing the bar off the chest', 'Hips lifting off the bench on hard reps'],
  },
  'incline-barbell-press': {
    setup: 'Set the bench to 30–45°. Eyes under the bar, shoulder blades back and down, feet planted.',
    cues: [
      'Lower the bar to your upper chest, just below the collarbones.',
      'Keep your elbows under the bar, not flared out.',
      'Press up and slightly back so the bar finishes over your shoulders.',
      'Chest stays up — don’t let the shoulders roll forward at the top.',
    ],
    faults: ['Bench set too steep (becomes a shoulder press)', 'Bar drifting toward the neck'],
  },
  'dumbbell-bench-press': {
    setup: 'Sit with the dumbbells on your thighs, kick them up as you lie back. Feet flat, shoulder blades pulled together.',
    cues: [
      'Start with the dumbbells over your shoulders, palms facing your feet.',
      'Lower slowly until your elbows are level with the bench.',
      'Press up and slightly in — the dumbbells come close without clanging.',
      'Keep your wrists stacked over your elbows all the way through.',
    ],
    faults: ['Dropping the dumbbells too deep and straining the shoulders', 'Losing shoulder-blade position at the bottom'],
  },
  'incline-dumbbell-press': {
    setup: 'Bench at 30–45°. Dumbbells start at shoulder height, palms facing forward, shoulder blades back.',
    cues: [
      'Press up and slightly inward until your arms are straight.',
      'Lower under control until the dumbbells are level with your upper chest.',
      'Keep your elbows roughly 45° from your sides.',
      'Ribs down, lower back lightly on the bench — don’t turn it into a flat press.',
    ],
    faults: ['Arching so much the incline disappears', 'Elbows flared to 90°'],
  },
  'machine-chest-press': {
    setup: 'Adjust the seat so the handles sit at mid-chest. Back flat against the pad, feet planted.',
    cues: [
      'Pull your shoulder blades back into the pad before you push.',
      'Press until your arms are nearly straight — not locked.',
      'Return slowly until you feel a stretch across the chest.',
      'Keep your chest up; the pad holds your back, your shoulders stay down.',
    ],
    faults: ['Shoulders rounding forward at the end of the press', 'Letting the stack slam between reps'],
  },
  'pec-deck-fly': {
    setup: 'Seat high enough that the handles are level with your chest. Slight bend in the elbows, back against the pad.',
    cues: [
      'Squeeze the handles together in a wide arc, like hugging a tree.',
      'Pause for a beat when they meet, feeling the chest contract.',
      'Open back out slowly until you feel a stretch — no further.',
      'Keep the same slight elbow bend for the whole rep.',
    ],
    faults: ['Turning it into a press by bending the elbows', 'Opening too far and straining the shoulders'],
  },
  'cable-fly': {
    setup: 'Pulleys at about chest height, one handle in each hand. Step forward into a staggered stance, slight lean, elbows slightly bent.',
    cues: [
      'Bring your hands together in front of your chest in a wide arc.',
      'Squeeze the chest at the front, hands almost touching.',
      'Let the handles travel back slowly until you feel a stretch.',
      'Your elbow angle doesn’t change — the shoulders do the moving.',
    ],
    faults: ['Pressing the handles instead of sweeping them', 'Shrugging the shoulders up'],
  },
  'dumbbell-fly': {
    setup: 'Lie on a flat bench with the dumbbells over your chest, palms facing each other, elbows slightly bent.',
    cues: [
      'Open your arms out wide in an arc, keeping the elbow bend fixed.',
      'Stop when you feel a stretch across the chest — about chest level.',
      'Bring the dumbbells back up along the same arc and squeeze.',
      'Go lighter than you think; this is a stretch exercise, not a press.',
    ],
    faults: ['Lowering too deep', 'Straightening and bending the elbows (it becomes a press)'],
  },
  'weighted-dips': {
    setup: 'Hang from parallel bars with straight arms, weight on a dip belt. Lean slightly forward, feet crossed behind you.',
    cues: [
      'Lower until your upper arms are about parallel to the floor.',
      'Keep leaning forward to load the chest; upright targets the triceps.',
      'Press back up until your arms are straight, shoulders down.',
      'Control the bottom — no dropping into the stretch.',
    ],
    faults: ['Going so deep the front of the shoulder pinches', 'Shoulders shrugging up toward the ears'],
  },
  'push-ups': {
    setup: 'Hands a little wider than your shoulders, body in a straight line from head to heels, toes on the floor.',
    cues: [
      'Lower your chest toward the floor with elbows about 45° from your sides.',
      'Keep your hips in line — brace like you’re about to be poked in the stomach.',
      'Press back up until your arms are straight.',
      'Too hard? Put your hands on a bench. Too easy? Add a pause or raise your feet.',
    ],
    faults: ['Hips sagging or piking up', 'Neck craning forward'],
  },

  // ── Delts ────────────────────────────────────────────────────────────────
  'barbell-overhead-press': {
    setup: 'Bar racked at upper-chest height. Grip just outside your shoulders, elbows slightly in front of the bar, feet hip width.',
    cues: [
      'Squeeze your glutes and brace your stomach before you press.',
      'Press straight up, moving your head back slightly to let the bar pass.',
      'Finish with the bar over the middle of your foot, arms locked, head through.',
      'Lower back to the collarbones under control.',
    ],
    faults: ['Leaning back and turning it into an incline press', 'Bar drifting forward away from the face'],
  },
  'seated-db-overhead-press': {
    setup: 'Bench upright or just short of it. Dumbbells at shoulder height, palms forward, feet planted.',
    cues: [
      'Press up until your arms are straight, dumbbells coming slightly together.',
      'Lower until the dumbbells are at about ear level.',
      'Keep your ribs down — no arching off the backrest.',
      'Wrists stacked over elbows throughout.',
    ],
    faults: ['Flaring the lower back off the pad', 'Half reps that never reach ear level'],
  },
  'machine-shoulder-press': {
    setup: 'Seat set so the handles start at about shoulder height. Back against the pad, feet planted.',
    cues: [
      'Press up until your arms are nearly straight.',
      'Lower slowly to shoulder height, elbows pointing down and slightly forward.',
      'Keep your head neutral and your shoulders down away from your ears.',
    ],
    faults: ['Starting the handles too low and straining the shoulders', 'Shrugging on every rep'],
  },
  'kettlebell-single-arm-press': {
    setup: 'Clean the kettlebell to the rack position: bell resting on the back of the forearm, elbow tucked, wrist straight.',
    cues: [
      'Brace your stomach and squeeze the glute on the pressing side.',
      'Press straight up, rotating the palm to face forward as you go.',
      'Finish with your bicep by your ear and the bell stacked over your shoulder.',
      'Lower back into the rack under control — don’t let it drop.',
    ],
    faults: ['Leaning away from the bell', 'Wrist bending back under the load'],
  },
  'dumbbell-lateral-raises': {
    setup: 'Stand tall with a dumbbell in each hand at your sides, slight bend in the elbows, slight lean forward.',
    cues: [
      'Raise your arms out to the sides until they’re about shoulder height.',
      'Lead with the elbows, not the hands — pinkies slightly higher than thumbs.',
      'Pause a beat at the top, then lower slowly.',
      'Keep your shoulders down; no shrugging the weight up.',
    ],
    faults: ['Swinging the weight up with the hips', 'Going above shoulder height'],
  },
  'cable-lateral-raises': {
    setup: 'Low pulley, handle in the hand furthest from the machine, cable crossing in front of your body.',
    cues: [
      'Raise the arm out to the side until the hand is at shoulder height.',
      'Lead with the elbow and keep a slight bend in it.',
      'Lower slowly — the cable keeps tension on the whole way down.',
      'Stay tall; don’t lean away to help the weight up.',
    ],
    faults: ['Shrugging the shoulder up', 'Using momentum from the torso'],
  },
  'machine-lateral-raise': {
    setup: 'Adjust the seat so your shoulders line up with the machine’s pivot. Arms against the pads at your sides.',
    cues: [
      'Push the pads out and up with your elbows until your arms are about parallel.',
      'Pause at the top, then lower under control.',
      'Keep your torso still and your shoulders down.',
    ],
    faults: ['Driving with the hands instead of the elbows', 'Heaving the stack up with the body'],
  },
  'face-pulls': {
    setup: 'Rope on a high pulley. Hold the ends with palms facing in, step back until your arms are straight.',
    cues: [
      'Pull the rope toward your face, elbows high and wide.',
      'Finish with your hands beside your ears, like flexing your biceps.',
      'Squeeze your shoulder blades together at the back.',
      'Return slowly to straight arms.',
    ],
    faults: ['Pulling to the chest instead of the face', 'Leaning back to move heavier weight'],
  },
  'reverse-pec-deck': {
    setup: 'Face the pad with the handles set in front of you at shoulder height. Slight bend in the elbows.',
    cues: [
      'Sweep your arms back in a wide arc until they’re in line with your shoulders.',
      'Squeeze your shoulder blades together at the end.',
      'Return slowly without letting the handles pull your shoulders forward.',
    ],
    faults: ['Bending the elbows and rowing the weight', 'Shrugging as the arms go back'],
  },
  'dumbbell-rear-delt-fly': {
    setup: 'Hinge at the hips until your torso is nearly parallel to the floor (or lie face down on an incline bench). Dumbbells hanging, palms facing each other.',
    cues: [
      'Raise the dumbbells out to the sides, leading with the elbows.',
      'Stop when your arms are level with your shoulders.',
      'Squeeze the back of the shoulders at the top, then lower slowly.',
      'Keep your neck neutral — look at the floor, not forward.',
    ],
    faults: ['Standing up as the weight goes up', 'Swinging the dumbbells'],
  },
  'db-y-raise': {
    setup: 'Lie face down on an incline bench with light dumbbells hanging, thumbs pointing up.',
    cues: [
      'Raise your arms up and out so they form a Y with your body.',
      'Lead with the thumbs; keep your shoulders away from your ears.',
      'Pause at the top, then lower slowly.',
      'Very light weight — if you have to swing, it’s too heavy.',
    ],
    faults: ['Shrugging the shoulders up', 'Lifting the chest off the bench'],
  },
  'db-external-rotation': {
    setup: 'Lie on your side with a light dumbbell in your top hand, elbow bent to 90° and tucked against your ribs.',
    cues: [
      'Rotate your forearm up toward the ceiling, keeping the elbow pinned to your side.',
      'Stop when the forearm is just past vertical.',
      'Lower slowly back to the start.',
      'Light and slow — this is about control, not load.',
    ],
    faults: ['Elbow drifting away from the ribs', 'Rushing the lowering half'],
  },

  // ── Traps ────────────────────────────────────────────────────────────────
  'barbell-shrugs': {
    setup: 'Stand holding the bar in front of your thighs, arms straight, shoulders relaxed.',
    cues: [
      'Shrug your shoulders straight up toward your ears.',
      'Hold the top for a second.',
      'Lower slowly until you feel a stretch.',
      'Straight up and down — don’t roll the shoulders in circles.',
    ],
    faults: ['Rolling the shoulders', 'Bending the elbows to help'],
  },
  'dumbbell-shrugs': {
    setup: 'Stand tall with a dumbbell in each hand at your sides, palms facing in.',
    cues: [
      'Shrug straight up toward your ears, keeping the arms straight.',
      'Pause at the top and squeeze.',
      'Lower slowly all the way down.',
    ],
    faults: ['Rolling the shoulders', 'Using the legs to bounce the weight'],
  },

  // ── Back ─────────────────────────────────────────────────────────────────
  'barbell-rows': {
    setup: 'Hinge at the hips until your torso is around 45° or lower, knees soft, bar hanging below your shoulders. Grip just outside your knees.',
    cues: [
      'Brace your stomach and keep your back flat.',
      'Pull the bar to your lower ribs, elbows travelling back past your torso.',
      'Squeeze your shoulder blades together at the top.',
      'Lower under control without letting your torso rise.',
    ],
    faults: ['Standing up as you pull (a hip heave)', 'Rounding the lower back'],
  },
  'bent-over-db-row': {
    setup: 'One hand and one knee on a bench, the other foot on the floor. Dumbbell hanging straight down, back flat.',
    cues: [
      'Pull the dumbbell to your hip, elbow going back and up.',
      'Keep your shoulders square to the floor — don’t twist.',
      'Squeeze at the top, then lower all the way to a stretch.',
    ],
    faults: ['Rotating the torso to lift more', 'Pulling to the shoulder instead of the hip'],
  },
  'kettlebell-single-arm-row': {
    setup: 'Hinge at the hips with one hand braced on a bench or your knee, kettlebell hanging from the other hand.',
    cues: [
      'Row the bell to your hip, elbow close to your side.',
      'Keep your hips and shoulders square — no twisting for extra reach.',
      'Pause at the top, then lower under control.',
    ],
    faults: ['Shrugging the shoulder up', 'Rotating the torso'],
  },
  'seated-cable-row': {
    setup: 'Sit with feet on the platform, knees slightly bent, torso upright, holding the handle with straight arms.',
    cues: [
      'Pull the handle to your lower chest, elbows going straight back.',
      'Squeeze your shoulder blades together at the end.',
      'Let your arms straighten fully and your shoulders reach forward on the return.',
      'Torso stays upright — a little lean is fine, a rocking chair is not.',
    ],
    faults: ['Leaning back to finish the rep', 'Short reps that never reach a stretch'],
  },
  'chest-supported-row': {
    setup: 'Chest against the pad, feet planted, handles held with straight arms.',
    cues: [
      'Pull the handles back until your elbows pass your torso.',
      'Squeeze your shoulder blades together at the top.',
      'Lower slowly until your arms are straight and your shoulders are stretched forward.',
      'Keep your chest glued to the pad — no lifting off to cheat.',
    ],
    faults: ['Chest coming off the pad', 'Shrugging instead of pulling'],
  },
  't-bar-row': {
    setup: 'Straddle the bar, hinge at the hips with a flat back, and grip the handle below your chest.',
    cues: [
      'Pull the handle to your chest, elbows driving back.',
      'Squeeze your shoulder blades together at the top.',
      'Lower under control until your arms are straight.',
      'Keep the hip hinge the whole set — don’t stand up as you pull.',
    ],
    faults: ['Jerking the weight with the hips', 'Rounding the lower back'],
  },
  'lat-pull-down': {
    setup: 'Sit with your thighs under the pads. Grip the bar a bit wider than shoulder width, lean back slightly.',
    cues: [
      'Pull the bar down to your upper chest, elbows driving down and back.',
      'Think about pulling your elbows into your back pockets.',
      'Squeeze at the bottom, then let the bar rise slowly to a full stretch.',
      'Keep your chest up; don’t curl your torso forward.',
    ],
    faults: ['Pulling behind the neck', 'Leaning way back and rowing it'],
  },
  'straight-arm-pulldowns': {
    setup: 'Face a high pulley with a bar or rope, arms straight, slight hinge at the hips.',
    cues: [
      'Sweep your arms down in an arc until your hands reach your thighs.',
      'Keep your elbows almost straight the whole way.',
      'Squeeze your lats at the bottom, then let the arms rise slowly.',
    ],
    faults: ['Bending the elbows (it becomes a tricep pushdown)', 'Bobbing the torso'],
  },
  'dumbbell-pullover': {
    setup: 'Lie across or along a bench, holding one dumbbell with both hands over your chest, arms nearly straight.',
    cues: [
      'Lower the dumbbell in an arc behind your head until you feel a stretch in the lats.',
      'Keep a slight, fixed bend in the elbows.',
      'Pull it back over your chest along the same arc.',
      'Ribs stay down — don’t let the lower back arch to go further.',
    ],
    faults: ['Bending the elbows into a tricep extension', 'Arching the back excessively'],
  },
  'weighted-pull-ups': {
    setup: 'Hang from the bar with palms facing away, a little wider than shoulder width, weight on a dip belt.',
    cues: [
      'Start each rep from a dead hang with shoulders pulled down.',
      'Pull your chest toward the bar, elbows driving down.',
      'Get your chin clearly over the bar, then lower all the way down under control.',
    ],
    faults: ['Kipping or swinging', 'Half reps from a bent-arm start'],
  },
  'assisted-pull-ups': {
    setup: 'Pick the help on the stack (more weight makes it easier), kneel or stand on the pad and take a grip a little wider than your shoulders.',
    cues: [
      'Start from straight arms with your shoulders pulled down.',
      'Drive your elbows toward your ribs and bring your chest up to the bar.',
      'Get your chin over the bar, then take two seconds on the way down.',
      'When the reps get easy, take help off the stack.',
    ],
    faults: ['Bouncing off the pad', 'Setting so much help that the machine does the pull', 'Stopping short at the bottom'],
  },
  'assisted-dips': {
    setup: 'Pick the help on the stack (more weight makes it easier), kneel or stand on the pad and lock your arms out on the handles.',
    cues: [
      'Lean forward slightly and keep your shoulders down.',
      'Lower until your upper arms are about level with the floor.',
      'Press back up to straight arms without shrugging.',
      'When the reps get easy, take help off the stack.',
    ],
    faults: ['Bouncing off the pad', 'Dropping deeper than your shoulders like', 'Shoulders creeping up to your ears'],
  },
  'negative-pull-ups': {
    setup: 'Stand on a box under the bar and grip it with palms facing away, hands a little wider than your shoulders.',
    cues: [
      'Step or hop up so you start with your chin over the bar.',
      'Take your feet off the box and hold the top for a second.',
      'Lower yourself as slowly as you can, aiming for 3–5 seconds.',
      'Put your feet back on the box before you climb up for the next one.',
    ],
    faults: ['Dropping through the bottom half', 'Shoulders up by your ears', 'Pulling yourself up instead of using the box'],
  },
  'bodyweight-squat': {
    setup: 'Stand with your feet about shoulder width apart, toes turned out slightly, arms out in front for balance.',
    cues: [
      'Sit down between your hips as if there were a low chair behind you.',
      'Keep your whole foot on the floor and your knees in line with your toes.',
      'Go as low as you can while your back stays flat.',
      'Stand all the way up. When this gets easy, slow the way down to three seconds.',
    ],
    faults: ['Heels lifting', 'Knees caving in', 'Stopping well above parallel'],
  },
  'bodyweight-split-squat': {
    setup: 'Stand in a long stride, one foot forward and one back, up on the toes of the back foot. Hands on your hips, or on a wall for balance.',
    cues: [
      'Drop straight down until your back knee almost touches the floor.',
      'Keep most of your weight on the front foot, heel down.',
      'Push through the front foot to stand up.',
      'Do all your reps on one leg, then switch. When it gets easy, put the back foot up on a chair or a step.',
    ],
    faults: ['Standing on a tightrope, one foot straight in front of the other', 'Pushing off the back foot', 'Cutting the bottom short'],
  },
  'chin-ups': {
    setup: 'Hang from the bar with palms facing you, hands about shoulder width apart.',
    cues: [
      'Pull your shoulders down first, then drive your elbows toward your ribs.',
      'Pull until your chin is over the bar.',
      'Lower slowly all the way to straight arms.',
      'Not there yet? Use a band or a machine assist and keep the same form.',
    ],
    faults: ['Swinging the legs', 'Stopping short at the bottom'],
  },

  // ── Posterior chain / hinges ─────────────────────────────────────────────
  'conventional-deadlift': {
    setup: 'Bar over the middle of your feet, feet hip width. Hinge down and grip just outside your legs, shins touching the bar, back flat, chest up.',
    cues: [
      'Take the slack out of the bar — pull until you feel it tight — before you drive.',
      'Push the floor away with your legs; the hips and shoulders rise together.',
      'Keep the bar dragging up your shins and thighs.',
      'Finish tall with glutes squeezed — no leaning back.',
      'Lower by pushing the hips back first, then bending the knees once the bar passes them.',
    ],
    faults: ['Rounding the lower back off the floor', 'Hips shooting up first', 'Bar drifting away from the legs'],
  },
  'romanian-deadlifts': {
    setup: 'Stand holding the bar against your thighs, feet hip width, knees soft.',
    cues: [
      'Push your hips straight back as the bar slides down your thighs.',
      'Keep your back flat and the bar close — it should brush your legs.',
      'Stop when you feel a strong stretch in the hamstrings, usually around the knees or just below.',
      'Drive the hips forward to stand, squeezing the glutes at the top.',
    ],
    faults: ['Bending the knees and squatting it', 'Rounding the back to reach lower'],
  },
  'dumbbell-rdl': {
    setup: 'Stand with a dumbbell in each hand in front of your thighs, feet hip width, knees soft.',
    cues: [
      'Hips back, dumbbells sliding down the front of your legs.',
      'Back flat, chest up, eyes on the floor a few feet ahead.',
      'Lower until the hamstrings are stretched, then stand by driving the hips forward.',
    ],
    faults: ['Dumbbells drifting forward away from the legs', 'Turning it into a squat'],
  },
  'single-leg-rdl': {
    setup: 'Stand on one leg with a dumbbell in the opposite hand (or both hands). Soft knee on the standing leg.',
    cues: [
      'Hinge forward, pushing the standing hip back as the free leg extends behind you.',
      'Keep the hips level — the back foot points at the floor, not the wall.',
      'Lower until you feel the hamstring stretch, then drive the hip forward to stand.',
      'Go slow; balance is part of the exercise.',
    ],
    faults: ['Hips opening to the side', 'Rounding the back'],
  },
  'good-mornings': {
    setup: 'Bar on your upper back as for a squat, feet hip width, knees soft.',
    cues: [
      'Push your hips back and let your torso tip forward, back flat.',
      'Stop when you feel a strong hamstring stretch — usually torso near parallel.',
      'Drive the hips forward to stand tall.',
      'Keep it light; this is a hinge, not a squat with a bar on your neck.',
    ],
    faults: ['Rounding the back', 'Bending the knees too much'],
  },
  'cable-pull-through': {
    setup: 'Face away from a low pulley with the rope between your legs, feet shoulder width, a step forward from the stack.',
    cues: [
      'Push your hips back and let the rope pull your hands between your legs.',
      'Keep your back flat and knees soft.',
      'Drive the hips forward and squeeze the glutes to stand tall.',
      'Your arms stay straight — they’re just hooks.',
    ],
    faults: ['Pulling with the arms', 'Squatting instead of hinging'],
  },
  'kettlebell-swing': {
    setup: 'Kettlebell on the floor a foot in front of you. Hinge, grip it with both hands, shoulders above the hips, back flat.',
    cues: [
      'Hike the bell back between your legs like snapping a football.',
      'Snap your hips forward hard; the arms just follow the bell up to about chest height.',
      'At the top: stand tall, glutes squeezed, ribs down.',
      'Let the bell fall and hinge again as the forearms reach your thighs.',
    ],
    faults: ['Squatting the swing', 'Lifting the bell with the arms and shoulders', 'Leaning back at the top'],
  },
  'back-extensions': {
    setup: 'Set the pad at the top of your thighs, feet locked in. Cross your arms or hold a plate at your chest.',
    cues: [
      'Lower your torso by hinging at the hips, back flat.',
      'Rise until your body forms a straight line — not past it.',
      'Squeeze the glutes and hamstrings at the top.',
      'Move slowly; no bouncing at the bottom.',
    ],
    faults: ['Hyperextending the lower back at the top', 'Rounding at the bottom'],
  },
  'hip-thrusts': {
    setup: 'Upper back on a bench, bar across your hips (pad it), feet flat and about shoulder width.',
    cues: [
      'Drive through your heels and push your hips up until they’re level with your knees and shoulders.',
      'Squeeze the glutes hard at the top; keep your ribs down and chin tucked.',
      'Shins should be vertical at the top — adjust your feet if not.',
      'Lower under control and tap, don’t rest.',
    ],
    faults: ['Arching the lower back instead of extending the hips', 'Feet too far forward (hamstrings take over)'],
  },

  // ── Quads / squats / lunges ──────────────────────────────────────────────
  'barbell-back-squat': {
    setup: 'Bar on your upper back, hands just outside your shoulders. Step back, feet shoulder width, toes slightly out.',
    cues: [
      'Take a big breath and brace your stomach before each rep.',
      'Sit down between your legs, knees tracking over your toes.',
      'Go as deep as you can keep a flat back — aim for thighs at least parallel.',
      'Drive up through the whole foot, chest and hips rising together.',
    ],
    faults: ['Knees caving inward', 'Chest dropping and hips shooting up', 'Heels lifting'],
  },
  'smith-machine-squat': {
    setup: 'Bar on your upper back, feet slightly in front of the bar so you can sit straight down.',
    cues: [
      'Unhook, brace, and sit down until your thighs are at least parallel.',
      'Knees track over the toes; let the fixed bar path guide you.',
      'Drive up through the heels and mid-foot.',
    ],
    faults: ['Feet directly under the bar (forces the knees forward)', 'Bouncing out of the bottom'],
  },
  'hack-squat': {
    setup: 'Back and shoulders against the pads, feet shoulder width in the middle of the platform.',
    cues: [
      'Release the safeties and lower under control until your thighs are at least parallel.',
      'Keep your whole foot on the platform.',
      'Drive up without locking the knees out hard at the top.',
    ],
    faults: ['Heels lifting (feet too low)', 'Slamming into the bottom'],
  },
  'leg-press': {
    setup: 'Sit with your back and hips flat against the pad, feet shoulder width in the middle of the platform.',
    cues: [
      'Lower the platform until your knees are around 90° or a little deeper.',
      'Keep your hips on the seat — if your lower back rounds off, you went too deep.',
      'Press through the whole foot until your legs are nearly straight.',
      'Don’t lock the knees at the top.',
    ],
    faults: ['Lower back lifting off the pad', 'Knees caving in', 'Locking out hard'],
  },
  'goblet-squat': {
    setup: 'Hold a dumbbell vertically against your chest, elbows pointing down, feet shoulder width.',
    cues: [
      'Sit straight down between your knees, elbows inside them at the bottom.',
      'Keep your chest tall and the weight glued to it.',
      'Drive up through the whole foot.',
    ],
    faults: ['Leaning forward and letting the weight pull you down', 'Knees caving in'],
  },
  'kettlebell-goblet-squat': {
    setup: 'Hold the kettlebell by the horns against your chest, elbows down, feet shoulder width.',
    cues: [
      'Sit down between your legs, elbows brushing the inside of your knees.',
      'Stay tall through the chest, bell tight to the body.',
      'Drive up through the whole foot and stand tall.',
    ],
    faults: ['Rounding forward over the bell', 'Heels lifting'],
  },
  'bulgarian-split-squat': {
    setup: 'Rear foot on a bench behind you, front foot far enough forward that your knee stays over the foot at the bottom.',
    cues: [
      'Lower straight down until your back knee is just off the floor.',
      'Keep most of your weight on the front foot.',
      'Drive up through the front heel.',
      'A slight forward lean loads the glute more; upright loads the quad more.',
    ],
    faults: ['Front foot too close (knee far past toes)', 'Pushing off the back foot'],
  },
  'walking-lunges': {
    setup: 'Stand tall with dumbbells at your sides (or bodyweight), enough space to step forward.',
    cues: [
      'Step forward and lower until both knees are around 90°, back knee just off the floor.',
      'Keep your torso upright and your front knee over the foot.',
      'Drive through the front foot and step straight into the next lunge.',
    ],
    faults: ['Short steps that drive the knee past the toes', 'Leaning forward'],
  },
  'kettlebell-front-rack-lunge': {
    setup: 'Kettlebell in the rack position (bell on the forearm, elbow tucked), feet hip width.',
    cues: [
      'Step back into a reverse lunge until the back knee is just off the floor.',
      'Stay tall — the bell will try to pull you forward; don’t let it.',
      'Drive through the front foot to return to standing.',
      'Alternate sides, or do all reps on one side.',
    ],
    faults: ['Leaning toward the bell', 'Front knee caving inward'],
  },
  'dumbbell-step-up': {
    setup: 'Stand facing a box or bench about knee height, dumbbells at your sides.',
    cues: [
      'Place your whole foot on the box and drive through it to stand up.',
      'Don’t push off the trailing foot — it comes up for the ride.',
      'Lower slowly back down under control.',
      'Finish all reps on one leg before switching.',
    ],
    faults: ['Bouncing off the back leg', 'Knee caving in on the step'],
  },
  'leg-extension': {
    setup: 'Sit with your back against the pad and the roller on your shins just above the ankles. Knees in line with the machine’s pivot.',
    cues: [
      'Straighten your legs until they’re fully extended.',
      'Pause a beat at the top and squeeze the quads.',
      'Lower slowly — the way down counts.',
    ],
    faults: ['Kicking the weight up', 'Hips lifting off the seat'],
  },

  // ── Hamstrings / glutes / hips ───────────────────────────────────────────
  'seated-leg-curl': {
    setup: 'Sit with the back pad snug, thigh pad locked down, roller above your heels. Knees in line with the pivot.',
    cues: [
      'Curl your heels down and back as far as they’ll go.',
      'Pause at the bottom and squeeze the hamstrings.',
      'Return slowly until your legs are nearly straight.',
    ],
    faults: ['Hips sliding forward', 'Letting the weight yank the legs back up'],
  },
  'lying-leg-curl': {
    setup: 'Lie face down with the roller above your heels and your knees just off the edge of the pad.',
    cues: [
      'Curl your heels toward your glutes.',
      'Keep your hips pressed into the pad — no lifting.',
      'Lower slowly to nearly straight legs.',
    ],
    faults: ['Hips popping up off the bench', 'Jerking the weight up'],
  },
  'hip-abduction': {
    setup: 'Sit with your back against the pad and the pads against the outside of your knees.',
    cues: [
      'Push your knees apart against the pads.',
      'Hold the open position for a second.',
      'Return slowly without letting the stack rest.',
      'Lean slightly forward to feel more in the glutes.',
    ],
    faults: ['Rocking the torso', 'Bouncing the pads'],
  },
  'banded-hip-abduction': {
    setup: 'Band just above your knees, feet hip width, knees slightly bent (standing, seated or side-lying).',
    cues: [
      'Push your knees apart against the band.',
      'Hold at the widest point, then return slowly.',
      'Keep your feet planted and your torso still.',
    ],
    faults: ['Leaning side to side', 'Letting the band snap the knees back in'],
  },

  // ── Calves ───────────────────────────────────────────────────────────────
  'standing-calf-raises': {
    setup: 'Balls of your feet on the edge of a step or platform, heels hanging off, shoulders under the pads or a dumbbell in hand.',
    cues: [
      'Lower your heels until you feel a full stretch in the calves.',
      'Rise up onto your toes as high as you can.',
      'Pause at the top for a second.',
      'Slow on the way down — no bouncing.',
    ],
    faults: ['Bouncing out of the stretch', 'Bending the knees to help'],
  },
  'seated-calf-raises': {
    setup: 'Sit with the pads on your lower thighs and the balls of your feet on the platform.',
    cues: [
      'Lower your heels for a full stretch.',
      'Press up onto your toes and pause at the top.',
      'Lower slowly, three seconds down.',
    ],
    faults: ['Short, bouncy reps', 'Rocking the weight with the body'],
  },
  'leg-press-calf-raise': {
    setup: 'On the leg press, legs straight (not locked), balls of your feet on the bottom edge of the platform.',
    cues: [
      'Let your heels drop for a full stretch.',
      'Push the platform away with your toes as far as you can.',
      'Pause at the top and lower slowly.',
    ],
    faults: ['Bending the knees to push', 'Partial reps'],
  },
  'single-leg-calf-raise': {
    setup: 'Ball of one foot on a step, heel hanging off, the other foot tucked behind. Hold something for balance.',
    cues: [
      'Lower the heel slowly until you feel a full stretch.',
      'Rise onto your toes as high as you can.',
      'Pause at the top; take two or three seconds to lower.',
      'Tendon work likes it slow and heavy — don’t rush.',
    ],
    faults: ['Bouncing', 'Ankle rolling outward at the top'],
  },

  // ── Triceps ──────────────────────────────────────────────────────────────
  'close-grip-bench-press': {
    setup: 'Lie on the bench, grip about shoulder width (not narrower), shoulder blades back, feet planted.',
    cues: [
      'Lower the bar to your lower chest with elbows tucked close to your sides.',
      'Press back up, keeping the elbows in.',
      'Wrists straight, bar over the forearms.',
    ],
    faults: ['Grip too narrow (hurts the wrists)', 'Elbows flaring'],
  },
  'skull-crushers': {
    setup: 'Lie on a bench holding an EZ bar or dumbbells over your shoulders, arms straight.',
    cues: [
      'Bend only at the elbows, lowering the weight toward your forehead or just behind it.',
      'Keep your upper arms still and pointing at the ceiling.',
      'Extend back to straight without locking out hard.',
    ],
    faults: ['Elbows flaring out', 'Upper arms drifting back and forth (it becomes a pullover)'],
  },
  'overhead-tricep-ext': {
    setup: 'Face away from a high pulley holding a rope overhead, elbows bent and pointing forward, slight forward lean.',
    cues: [
      'Extend your arms forward and up until they’re straight.',
      'Keep your elbows close to your head — they shouldn’t drift apart.',
      'Return slowly until you feel the stretch behind the arms.',
    ],
    faults: ['Elbows flaring wide', 'Arching the back to lift more'],
  },
  'tricep-cable-pushdown': {
    setup: 'Face a high pulley with a rope, elbows tucked at your sides and bent to about 90°.',
    cues: [
      'Push the rope down until your arms are straight, spreading the ends apart at the bottom.',
      'Keep your elbows pinned to your sides.',
      'Return slowly to 90° — no higher.',
    ],
    faults: ['Elbows drifting forward', 'Leaning on the weight with the whole body'],
  },
  'cable-pushdown': {
    setup: 'Face a high pulley with a straight or V bar, elbows at your sides bent to about 90°.',
    cues: [
      'Push the bar down until your arms are straight.',
      'Squeeze the triceps at the bottom.',
      'Let the bar rise slowly to about chest height, elbows staying put.',
    ],
    faults: ['Shoulders rounding forward to help', 'Elbows swinging out and back'],
  },
  'cable-kick-backs': {
    setup: 'Low pulley, handle in one hand. Hinge forward with the upper arm held parallel to the floor, elbow bent.',
    cues: [
      'Straighten the arm behind you until it’s in line with your torso.',
      'Pause and squeeze, then bend the elbow slowly back to 90°.',
      'The upper arm never moves — only the forearm swings.',
    ],
    faults: ['Dropping the elbow', 'Swinging the weight'],
  },

  // ── Biceps / forearms ────────────────────────────────────────────────────
  'ez-bar-curls': {
    setup: 'Stand tall holding the EZ bar on the angled grips, arms straight, elbows at your sides.',
    cues: [
      'Curl the bar up to shoulder height, keeping your elbows by your ribs.',
      'Squeeze at the top, then lower slowly all the way to straight.',
      'Shoulders stay back and down — no swinging the torso.',
    ],
    faults: ['Elbows drifting forward', 'Using the hips to swing the bar up'],
  },
  'incline-db-curls': {
    setup: 'Sit on an incline bench around 45–60°, dumbbells hanging straight down at your sides, palms forward.',
    cues: [
      'Curl both dumbbells up without letting your elbows move forward.',
      'Squeeze at the top, then lower slowly to a full stretch.',
      'Keep your shoulders back against the bench.',
    ],
    faults: ['Elbows swinging forward', 'Shoulders rolling forward at the top'],
  },
  'hammer-curls': {
    setup: 'Stand tall with dumbbells at your sides, palms facing in toward your thighs.',
    cues: [
      'Curl the dumbbells up keeping the thumbs on top, like swinging a hammer.',
      'Elbows stay at your sides.',
      'Lower slowly to straight arms.',
    ],
    faults: ['Swinging from the shoulders', 'Half reps that never straighten'],
  },
  'preacher-curls': {
    setup: 'Sit with your upper arms flat on the pad, armpits at the top edge, holding the bar with an underhand grip.',
    cues: [
      'Curl the bar up until your forearms are vertical.',
      'Lower slowly until your arms are nearly straight — stop just short of locking out.',
      'Keep your upper arms glued to the pad the whole time.',
    ],
    faults: ['Lifting the elbows off the pad', 'Bouncing out of the bottom'],
  },
  'cable-curls': {
    setup: 'Face a low pulley with a straight bar, arms straight, elbows at your sides.',
    cues: [
      'Curl the bar to shoulder height, elbows staying at your ribs.',
      'Squeeze at the top.',
      'Lower slowly — the cable keeps tension all the way down.',
    ],
    faults: ['Leaning back as the bar comes up', 'Elbows drifting forward'],
  },
  'reverse-curls': {
    setup: 'Stand holding a bar with an overhand grip (knuckles up), arms straight, elbows at your sides.',
    cues: [
      'Curl the bar up, keeping your wrists straight and knuckles pointing up.',
      'Elbows stay by your sides.',
      'Lower slowly all the way to straight.',
    ],
    faults: ['Wrists bending back', 'Swinging the torso'],
  },
  'wrist-curls': {
    setup: 'Sit with your forearms resting on your thighs or a bench, wrists hanging over the edge, palms up, holding a bar or dumbbells.',
    cues: [
      'Let the weight roll down to your fingertips.',
      'Curl it back up by flexing the wrists as far as they go.',
      'Keep your forearms still — only the wrists move.',
    ],
    faults: ['Lifting the forearms off the support', 'Going too heavy and using tiny range'],
  },

  // ── Core ─────────────────────────────────────────────────────────────────
  'cable-crunch': {
    setup: 'Kneel facing a high pulley, rope held beside your head, hips stacked over your knees.',
    cues: [
      'Crunch down by rounding your spine, bringing your elbows toward your thighs.',
      'Keep your hips still — don’t sit back onto your heels.',
      'Return slowly until your torso is upright and your abs are stretched.',
    ],
    faults: ['Pulling with the arms', 'Hinging at the hips instead of curling the spine'],
  },
  'hanging-leg-raise': {
    setup: 'Hang from a bar with straight arms, shoulders pulled down slightly, legs together.',
    cues: [
      'Raise your legs (knees bent to start, straight when stronger) until your thighs pass parallel.',
      'Curl your pelvis up at the top — that’s the part that works the abs.',
      'Lower slowly without swinging.',
    ],
    faults: ['Swinging to generate momentum', 'Only moving at the hips and never curling the pelvis'],
  },
  'machine-crunch': {
    setup: 'Sit with your back against the pad and the handles or chest pad in position, feet planted.',
    cues: [
      'Crunch forward by rounding your upper back toward your hips.',
      'Pause and squeeze at the bottom.',
      'Return slowly until your abs are fully stretched.',
    ],
    faults: ['Pulling with the arms', 'Rocking at the hips'],
  },
  'plank': {
    setup: 'Forearms on the floor, elbows under your shoulders, feet together, body in one straight line.',
    cues: [
      'Squeeze your glutes and tuck your pelvis slightly so your lower back is flat.',
      'Push the floor away through your forearms; don’t sag between the shoulders.',
      'Breathe normally — holding your breath isn’t bracing.',
      'Stop the set when the hips start to sag; a sloppy plank trains nothing.',
    ],
    faults: ['Hips sagging or piking up', 'Head dropping toward the floor'],
  },
  'side-plank': {
    setup: 'Lie on your side, forearm on the floor with the elbow under your shoulder, feet stacked or staggered.',
    cues: [
      'Lift your hips until your body is a straight line from head to feet.',
      'Push the floor away through the forearm; keep the shoulder stacked over the elbow.',
      'Hold still — no sagging hips, no rotating forward or back.',
    ],
    faults: ['Hips dropping toward the floor', 'Torso rolling forward'],
  },
  'copenhagen-plank': {
    setup: 'Lie on your side with your top leg resting on a bench (knee or ankle on it), bottom leg underneath, forearm under your shoulder.',
    cues: [
      'Lift your hips and squeeze the top leg down into the bench to hold yourself up.',
      'Body in one straight line, bottom leg lifted off the floor.',
      'Start with the knee on the bench — it’s much easier than the ankle.',
      'Stop early if the groin cramps; build the time gradually.',
    ],
    faults: ['Hips sagging', 'Resting the bottom leg on the floor'],
  },
  'dead-bug': {
    setup: 'Lie on your back with arms pointing at the ceiling and hips and knees bent to 90°. Press your lower back into the floor.',
    cues: [
      'Slowly lower one arm overhead and the opposite leg toward the floor.',
      'Only go as far as you can keep your lower back pressed down.',
      'Return and switch sides, exhaling as you extend.',
      'Slow is the point — count three seconds out and three back.',
    ],
    faults: ['Lower back arching off the floor', 'Rushing the reps'],
  },
  'pallof-press': {
    setup: 'Stand side-on to a cable at chest height, both hands on the handle at your sternum, feet shoulder width.',
    cues: [
      'Press the handle straight out in front of your chest.',
      'Resist the cable pulling you toward the machine — stay perfectly square.',
      'Hold for a beat with arms straight, then bring it back to your chest.',
      'Brace your stomach and squeeze your glutes the whole set.',
    ],
    faults: ['Torso rotating toward the stack', 'Leaning away to compensate'],
  },
  'kettlebell-turkish-get-up': {
    setup: 'Lie on your back with the kettlebell pressed up in one hand, same-side knee bent, opposite arm and leg out at 45°.',
    cues: [
      'Roll up onto your free elbow, then your hand, eyes on the bell the whole way.',
      'Lift the hips, sweep the straight leg back under you to a kneeling position.',
      'Stand up with the arm locked out, then reverse every step back to the floor.',
      'Learn it with a shoe balanced on your fist before adding any weight.',
    ],
    faults: ['Bending the pressing arm', 'Rushing the transitions', 'Looking away from the bell'],
  },

  // ── Carries ──────────────────────────────────────────────────────────────
  'farmer-carry': {
    setup: 'Deadlift a heavy dumbbell or kettlebell in each hand. Stand tall, shoulders back and down.',
    cues: [
      'Walk with short, quick steps, staying tall.',
      'Keep your ribs down and your stomach braced — don’t lean back.',
      'Grip hard; don’t let the weights swing.',
      'Set them down with a hinge, not a round.',
    ],
    faults: ['Shoulders rolling forward', 'Leaning to one side or back'],
  },
  'kettlebell-suitcase-carry': {
    setup: 'Deadlift one heavy kettlebell or dumbbell in one hand, like picking up a suitcase. Stand tall.',
    cues: [
      'Walk tall and level — the bell will try to pull you sideways; don’t let it.',
      'Brace your stomach and keep your shoulders square.',
      'Short, controlled steps; switch hands halfway.',
    ],
    faults: ['Leaning away from the bell', 'Letting the loaded shoulder drop'],
  },

  // ── Power ────────────────────────────────────────────────────────────────
  'pogo-hops': {
    setup: 'Stand tall, feet hip width, knees nearly straight, arms relaxed.',
    cues: [
      'Bounce on the balls of your feet using your ankles, knees nearly locked.',
      'Spend as little time on the ground as you can — think hot floor.',
      'Stay tall; the height comes from the calves and ankles, not the knees.',
      'Keep sets short and crisp; stop when the bounce gets slow.',
    ],
    faults: ['Bending the knees to jump higher', 'Landing on the heels'],
  },
  'box-jump': {
    setup: 'Stand a short step from a box you can land on softly, feet hip width.',
    cues: [
      'Dip quickly, swing your arms, and jump onto the box.',
      'Land softly with both feet flat, knees over toes, in a quarter squat.',
      'Stand up fully on the box, then step down — don’t jump down.',
      'Pick a box height you land softly on, not the highest one you can reach.',
    ],
    faults: ['Landing in a deep squat (box too high)', 'Jumping down off the box'],
  },

  // ── Library expansion (December 2026) ────────────────────────────────────
  // Chest
  'decline-barbell-bench-press': {
    setup: 'Hook your legs under the pads of a decline bench, eyes under the bar, shoulder blades pulled back. Grip a little wider than shoulder width — use a spotter to unrack.',
    cues: [
      'Take the bar out over your shoulders with straight arms.',
      'Lower it to your lower chest, elbows about 45° from your sides.',
      'Press back up over your shoulders, keeping the shoulder blades pinned.',
      'Rack it before you sit up — never sit up with the bar in your hands.',
    ],
    faults: ['Bar landing on the belly or neck', 'Bouncing off the chest', 'Unracking alone without a spotter'],
  },
  'decline-dumbbell-press': {
    setup: 'Lock your legs under the decline pads with a dumbbell on each thigh, then lie back and bring them to your chest.',
    cues: [
      'Press up over your lower chest until your arms are straight.',
      'Lower slowly until your elbows are just below the bench.',
      'Keep your wrists stacked over your elbows the whole way.',
      'At the end, bring the dumbbells to your chest before you sit up.',
    ],
    faults: ['Dropping the dumbbells to the floor from a decline', 'Flaring the elbows straight out'],
  },
  'dumbbell-floor-press': {
    setup: 'Lie on the floor with knees bent and feet flat, a dumbbell in each hand at your chest, palms facing your feet or each other.',
    cues: [
      'Press straight up until your arms are locked over your shoulders.',
      'Lower until your upper arms rest on the floor — pause, don’t bounce.',
      'Keep your elbows about 45° from your sides.',
      'Press again from the dead stop.',
    ],
    faults: ['Slamming the elbows into the floor', 'Elbows flared straight out'],
  },
  'smith-machine-bench-press': {
    setup: 'Set a flat bench so the bar comes down over your lower chest. Shoulder blades back, feet planted, grip just wider than your shoulders.',
    cues: [
      'Twist the bar off the hooks and hold it over your chest.',
      'Lower under control to your lower chest.',
      'Press straight up — the rails guide the bar, you set the speed.',
      'Twist the hooks back on at the top before letting go.',
    ],
    faults: ['Bench placed so the bar lands on the neck or belly', 'Letting go before the bar is hooked'],
  },
  'incline-machine-chest-press': {
    setup: 'Adjust the seat so the handles line up with your upper chest. Sit back with shoulder blades pulled together.',
    cues: [
      'Press the handles up and forward until your arms are straight.',
      'Return slowly until you feel a stretch across the chest.',
      'Keep your back and head against the pad.',
    ],
    faults: ['Seat too low (handles at the shoulders)', 'Shoulders rolling forward at the top'],
  },
  'standing-cable-chest-press': {
    setup: 'Set both pulleys at chest height. Take a handle in each hand and step forward into a split stance, handles at your chest.',
    cues: [
      'Brace your stomach and press both handles straight forward.',
      'Bring them together in front of your chest, arms straight but not locked.',
      'Let them back slowly until your hands are beside your chest.',
      'Keep your torso still — the cables shouldn’t pull you backwards.',
    ],
    faults: ['Leaning forward to move the weight', 'Feet together, so the stance wobbles'],
  },
  'incline-push-ups': {
    setup: 'Put your hands on a bench or box, a little wider than your shoulders, and walk your feet back until your body is one straight line.',
    cues: [
      'Lower your chest to the edge, elbows about 45° from your sides.',
      'Push away until your arms are straight.',
      'Keep your hips in line with your shoulders and heels.',
      'The higher the surface, the easier it is — lower it as you get stronger.',
    ],
    faults: ['Hips sagging', 'Only moving the head, not the chest'],
  },
  'decline-push-ups': {
    setup: 'Feet up on a bench or box behind you, hands on the floor a little wider than your shoulders, body in one straight line.',
    cues: [
      'Lower your chest toward the floor, elbows about 45° from your sides.',
      'Push back up until your arms are straight.',
      'Squeeze your glutes so your hips don’t pike or sag.',
    ],
    faults: ['Hips piking up', 'Head dropping toward the floor first'],
  },
  'archer-push-ups': {
    setup: 'Get into a push-up with your hands about twice shoulder width, fingers turned slightly out.',
    cues: [
      'Lower toward one hand, bending that elbow while the other arm straightens out to the side.',
      'Push back up through the bent arm to the middle.',
      'Alternate sides, or do all reps on one side then switch.',
      'Keep your body in one straight line, as in a normal push-up.',
    ],
    faults: ['Bending both arms equally (it becomes a wide push-up)', 'Hips twisting toward the working side'],
  },
  'incline-dumbbell-fly': {
    setup: 'Bench at 30°. Lie back with the dumbbells pressed over your chest, palms facing each other, elbows slightly bent.',
    cues: [
      'Open your arms wide in an arc until you feel a stretch in the upper chest.',
      'Keep the same small elbow bend throughout.',
      'Bring the dumbbells back up in the same arc, as if hugging a barrel.',
    ],
    faults: ['Bending the elbows into a press', 'Lowering far past a comfortable stretch'],
  },
  'low-to-high-cable-fly': {
    setup: 'Set both pulleys at the bottom. Take a handle in each hand and step forward, arms down by your sides with a slight elbow bend.',
    cues: [
      'Sweep the handles up and together until they meet at chin height.',
      'Keep the same slight bend in your elbows.',
      'Lower them back slowly to your sides.',
    ],
    faults: ['Turning it into a front raise with straight arms', 'Leaning back to lift the weight'],
  },
  'high-to-low-cable-fly': {
    setup: 'Set both pulleys above head height. Take a handle in each hand and step forward into a split stance, arms out wide.',
    cues: [
      'Bring the handles down and together in front of your hips.',
      'Keep a slight elbow bend and your chest up.',
      'Let them back up slowly until you feel a stretch across the chest.',
    ],
    faults: ['Bending forward at the waist', 'Pressing the handles down instead of sweeping them'],
  },

  // Back
  'pendlay-row': {
    setup: 'Barbell on the floor over your mid-foot. Hinge until your back is nearly parallel to the floor, knees slightly bent, overhand grip just outside your legs.',
    cues: [
      'Brace hard, then pull the bar fast to your lower chest.',
      'Lower it all the way back to the floor and let it settle.',
      'Reset your back position before every rep.',
      'Your torso stays still — only the arms and shoulder blades move.',
    ],
    faults: ['Standing up as you pull', 'Rounding the lower back', 'Not returning the bar to the floor'],
  },
  'chest-supported-db-row': {
    setup: 'Set a bench to about 30° and lie face down on it, chest on the pad, a dumbbell hanging in each hand.',
    cues: [
      'Pull the dumbbells up toward your hips, elbows close to your sides.',
      'Squeeze your shoulder blades together at the top.',
      'Lower slowly until your arms are straight.',
      'Keep your chest on the pad the whole time.',
    ],
    faults: ['Lifting the chest off the pad to heave the weight', 'Shrugging the shoulders up'],
  },
  'inverted-row': {
    setup: 'Use any steady bar at about waist height: in a rack, a Smith machine, a low playground bar, or rings. Lie under it, grip just wider than your shoulders, heels on the floor and body straight.',
    cues: [
      'Pull your chest up to the bar, leading with the chest.',
      'Squeeze your shoulder blades together at the top.',
      'Lower until your arms are straight.',
      'Bend your knees to make it easier; raise your feet to make it harder.',
    ],
    faults: ['Hips sagging toward the floor', 'Pulling the chin, not the chest, to the bar'],
  },
  'bird-dog': {
    setup: 'Kneel on all fours, hands under your shoulders and knees under your hips, back flat.',
    cues: [
      'Brace as if about to be poked in the stomach.',
      'Reach one arm forward and the opposite leg back until both are level with your body.',
      'Hold for a breath without letting your hips tip.',
      'Bring them back in slowly and switch sides.',
    ],
    faults: ['Arching the lower back to lift the leg higher', 'Hips rotating toward the lifted leg'],
  },

  // Shoulders
  'standing-db-shoulder-press': {
    setup: 'Stand with feet hip width, dumbbells at shoulder height, palms facing forward. Squeeze your glutes and brace.',
    cues: [
      'Press the dumbbells straight up until your arms are locked out.',
      'Finish with your biceps beside your ears.',
      'Lower under control to your shoulders.',
      'Keep your ribs down — don’t lean back to finish the rep.',
    ],
    faults: ['Leaning back into a standing incline press', 'Bending the knees to drive the weight up'],
  },
  'arnold-press': {
    setup: 'Sit on an upright bench holding dumbbells in front of your shoulders, palms facing you.',
    cues: [
      'Press up while turning your palms to face forward.',
      'Finish with arms straight overhead, palms forward.',
      'Reverse the turn as you lower back to the start.',
      'Keep your back against the pad.',
    ],
    faults: ['Rushing the rotation', 'Arching away from the backrest'],
  },
  'landmine-press': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Kneel on the same-side knee as the pressing hand, holding the bar’s end at your shoulder.',
    cues: [
      'Squeeze the glute of the down knee and brace.',
      'Press the bar up and forward until your arm is straight.',
      'Let your shoulder blade move forward at the top.',
      'Lower slowly back to your shoulder.',
    ],
    faults: ['Leaning back away from the bar', 'Twisting the torso to press'],
  },
  'push-press': {
    setup: 'Bar on the front of your shoulders in a rack position, grip just outside your shoulders, feet hip width.',
    cues: [
      'Dip a few inches by bending the knees, torso straight up and down.',
      'Drive up hard through the legs and press the bar straight overhead.',
      'Finish with arms locked and the bar over your mid-foot.',
      'Lower the bar to your shoulders, absorbing it with a slight knee bend.',
    ],
    faults: ['Dipping too deep (becomes a squat)', 'Knees drifting forward so the bar goes forward', 'Pressing before the legs finish'],
  },
  'cable-rear-delt-fly': {
    setup: 'Set two pulleys at shoulder height. Cross your arms and take the left cable in your right hand and the right cable in your left.',
    cues: [
      'Pull your arms out and back in a wide arc, elbows slightly bent.',
      'Stop when your hands are in line with your shoulders.',
      'Return slowly until your arms cross again.',
    ],
    faults: ['Rowing with bent elbows', 'Shrugging the shoulders'],
  },
  'band-pull-apart': {
    setup: 'Hold a light band in front of you at shoulder height with straight arms, hands about shoulder width apart.',
    cues: [
      'Pull the band apart by moving your hands out to the sides.',
      'Squeeze your shoulder blades together as the band reaches your chest.',
      'Return slowly to the start.',
    ],
    faults: ['Bending the elbows', 'Arching the back to finish'],
  },

  // Arms
  'barbell-curl': {
    setup: 'Stand tall holding a barbell with an underhand grip at shoulder width, arms straight, elbows by your sides.',
    cues: [
      'Curl the bar up toward your shoulders without moving your elbows forward.',
      'Squeeze at the top.',
      'Lower slowly until your arms are straight again.',
    ],
    faults: ['Swinging the hips to start the rep', 'Elbows drifting forward', 'Cutting the bottom of the range short'],
  },
  'dumbbell-curl': {
    setup: 'Stand with a dumbbell in each hand, arms hanging straight, palms facing forward.',
    cues: [
      'Curl both dumbbells up, keeping your elbows by your sides.',
      'Squeeze at the top without letting the elbows lift.',
      'Lower slowly to straight arms.',
      'Alternating arms is the same exercise — log it here.',
    ],
    faults: ['Swinging the body', 'Elbows coming forward at the top'],
  },
  'machine-preacher-curl': {
    setup: 'Adjust the seat so your armpits sit snug over the top of the pad and the backs of your arms lie flat on it.',
    cues: [
      'Curl the handles up toward your shoulders.',
      'Lower slowly until your arms are nearly straight.',
      'Keep your upper arms on the pad the whole time.',
    ],
    faults: ['Seat too high so the shoulders roll forward', 'Dropping into the bottom fast'],
  },
  'concentration-curl': {
    setup: 'Sit on the end of a bench, feet wide. Hold a dumbbell and rest the back of that upper arm against your inner thigh.',
    cues: [
      'Curl the dumbbell up toward your shoulder.',
      'Squeeze at the top for a second.',
      'Lower slowly until your arm is straight.',
      'Only the forearm moves — the upper arm stays on the thigh.',
    ],
    faults: ['Using the shoulder to lift', 'Swinging the torso back'],
  },
  'bayesian-cable-curl': {
    setup: 'Set a pulley low. Face away from it with the handle in one hand, and step forward until your arm is pulled slightly behind your body.',
    cues: [
      'Curl the handle forward and up, keeping your elbow back.',
      'Squeeze at the top.',
      'Lower slowly until your arm is straight and slightly behind you again.',
    ],
    faults: ['Letting the elbow swing forward', 'Standing too close so there is no stretch'],
  },
  'reverse-wrist-curls': {
    setup: 'Sit on a bench with your forearms on your thighs, palms facing DOWN, wrists just past your knees, a light dumbbell in each hand.',
    cues: [
      'Let your knuckles drop toward the floor.',
      'Lift the back of your hands up as far as they go.',
      'Lower slowly.',
      'Go light — the muscles on the back of the forearm are small.',
    ],
    faults: ['Lifting the forearms off the thighs', 'Using a weight you can only bounce'],
  },
  'overhead-db-tricep-ext': {
    setup: 'Sit or stand holding one dumbbell overhead with both hands under the top plate, arms straight.',
    cues: [
      'Lower the dumbbell behind your head by bending only your elbows.',
      'Keep your elbows pointing forward, close to your head.',
      'Straighten your arms back to the top.',
      'Keep your ribs down; don’t arch to get it up.',
    ],
    faults: ['Elbows flaring wide', 'Arching the lower back'],
  },
  'seated-ez-bar-overhead-ext': {
    setup: 'Sit on an upright bench holding an EZ bar overhead with a narrow grip, arms straight.',
    cues: [
      'Lower the bar behind your head by bending the elbows.',
      'Keep your upper arms still and close to your head.',
      'Straighten your arms to bring the bar back up.',
    ],
    faults: ['Elbows drifting out', 'Moving the shoulders instead of the elbows'],
  },
  'dumbbell-skull-crushers': {
    setup: 'Lie on a flat bench with a dumbbell in each hand, arms straight over your shoulders, palms facing each other.',
    cues: [
      'Bend your elbows to lower the dumbbells beside your head.',
      'Keep your upper arms pointing at the ceiling.',
      'Straighten your arms back up.',
    ],
    faults: ['Upper arms swinging back and forth', 'Lowering too fast near the face'],
  },
  'dumbbell-kickbacks': {
    setup: 'Hinge forward with a flat back, one hand on a bench or your knee. Hold a dumbbell with your upper arm tight to your side, parallel to the floor.',
    cues: [
      'Straighten your elbow to push the dumbbell back.',
      'Squeeze at the top with the arm straight.',
      'Bend back slowly to 90°.',
      'Only the forearm moves.',
    ],
    faults: ['Upper arm dropping', 'Swinging the weight'],
  },
  'machine-tricep-extension': {
    setup: 'Adjust the seat so your elbows line up with the machine’s pivot and your upper arms rest on the pad.',
    cues: [
      'Push the handles down until your arms are straight.',
      'Squeeze at the bottom.',
      'Let them back up slowly until your elbows are bent about 90°.',
    ],
    faults: ['Seat height that puts the elbows off the pivot', 'Lifting the elbows off the pad'],
  },
  'bench-dips': {
    setup: 'Sit on the edge of a bench, hands beside your hips gripping the edge. Slide your hips off with your feet out in front.',
    cues: [
      'Lower your body by bending your elbows straight back.',
      'Stop when your upper arms are about parallel to the floor.',
      'Push back up until your arms are straight.',
      'Bend your knees to make it easier.',
    ],
    faults: ['Dropping too deep and straining the front of the shoulder', 'Elbows flaring out to the sides'],
  },

  // Legs
  'front-squat': {
    setup: 'Bar resting on the front of your shoulders against your throat, fingertips under it and elbows pointing forward and up. Feet shoulder width.',
    cues: [
      'Keep your elbows high and chest tall.',
      'Sit straight down between your heels, knees forward over your toes.',
      'Go as deep as you can with the elbows still up.',
      'Stand up driving the elbows up first.',
    ],
    faults: ['Elbows dropping so the bar rolls forward', 'Gripping the bar tightly with the whole hand', 'Rounding the upper back'],
  },
  'zercher-squat': {
    setup: 'Set the bar in a rack at about belly height. Hook it in the crooks of your elbows, hands together, and step back with feet shoulder width.',
    cues: [
      'Brace and keep your chest up.',
      'Squat down between your knees, elbows staying inside them.',
      'Stand up by driving through your whole foot.',
      'A pad or towel on the bar makes the elbows comfortable.',
    ],
    faults: ['Rounding the upper back forward', 'Letting the bar slide down the forearms'],
  },
  'safety-bar-squat': {
    setup: 'Set the safety bar across your upper back with the handles in front of you. Hold the handles, step back, feet shoulder width.',
    cues: [
      'Brace and keep your chest up — the bar wants to tip you forward.',
      'Sit down between your heels, knees over your toes.',
      'Push the bar up into the handles as you stand.',
    ],
    faults: ['Folding forward at the bottom', 'Letting the handles push your hands down'],
  },
  'dumbbell-squat': {
    setup: 'Stand with feet shoulder width, a dumbbell in each hand hanging at your sides.',
    cues: [
      'Sit down and back, keeping your chest up.',
      'Let the dumbbells travel straight down beside your legs.',
      'Go as deep as is comfortable with your heels down.',
      'Stand up by pushing through your whole foot.',
    ],
    faults: ['Heels lifting', 'Knees caving in'],
  },
  'belt-squat': {
    setup: 'Clip the belt around your hips and stand on the platform, feet shoulder width, holding the handles for balance.',
    cues: [
      'Squat down with your torso upright.',
      'Knees track over your toes.',
      'Stand up by pushing the platform away.',
      'The load is on your hips, so your back stays free.',
    ],
    faults: ['Leaning on the handles to lift', 'Half reps'],
  },
  'sissy-squat': {
    setup: 'Stand with feet hip width, holding a rack upright or bench for balance, up on the balls of your feet.',
    cues: [
      'Bend your knees forward while leaning your body back in one straight line from knees to shoulders.',
      'Lower until your knees are well past your toes.',
      'Straighten your knees to come back up.',
      'Start with a small range and build it slowly — it is hard on the knees.',
    ],
    faults: ['Bending at the hips (becomes a regular squat)', 'Going too deep too soon'],
  },
  'pistol-squat': {
    setup: 'Stand on one leg with the other leg held straight out in front of you, arms reaching forward for balance.',
    cues: [
      'Sit down slowly on the standing leg, keeping the heel down.',
      'Keep the free leg off the floor in front of you.',
      'Go as deep as you can control, then stand back up.',
      'Hold a doorframe or sit to a box until you can do it freely.',
    ],
    faults: ['Heel lifting', 'Collapsing into the bottom', 'Knee caving in'],
  },
  'reverse-nordic-curl': {
    setup: 'Kneel on a pad with your knees hip width, shins on the floor, body upright from knees to head.',
    cues: [
      'Lean your whole body back slowly in one straight line.',
      'Go only as far as you can control.',
      'Squeeze your thighs to bring yourself back upright.',
      'Keep your hips straight — don’t bend at the waist.',
    ],
    faults: ['Bending at the hips', 'Dropping back further than you can return from'],
  },
  'forward-lunges': {
    setup: 'Stand tall with a dumbbell in each hand at your sides, feet hip width.',
    cues: [
      'Take a long step forward and lower your back knee toward the floor.',
      'Keep your front shin fairly upright and your torso tall.',
      'Push off the front foot to step back to standing.',
      'Alternate legs, or do all reps on one side.',
    ],
    faults: ['Step too short so the front knee shoots forward', 'Front knee caving in'],
  },
  'reverse-lunges': {
    setup: 'Stand tall with a dumbbell in each hand at your sides, feet hip width.',
    cues: [
      'Step one foot back and lower that knee toward the floor.',
      'Keep most of your weight on the front foot.',
      'Drive through the front heel to stand back up.',
    ],
    faults: ['Stepping straight back on a tightrope (lose balance)', 'Leaning forward over the front knee'],
  },
  'lateral-lunges': {
    setup: 'Stand with feet together holding a dumbbell at your chest.',
    cues: [
      'Take a wide step to the side.',
      'Sit back into that hip, keeping the other leg straight.',
      'Keep both feet flat and pointing forward.',
      'Push off the bent leg to return to the middle.',
    ],
    faults: ['Bending both knees', 'Heel of the stepping foot lifting'],
  },

  // Posterior chain
  'sumo-deadlift': {
    setup: 'Take a wide stance with toes turned out and shins close to the bar. Reach straight down between your knees for a shoulder-width grip.',
    cues: [
      'Push your knees out over your toes and lift your chest.',
      'Take the slack out of the bar, then brace.',
      'Push the floor apart with your feet and stand up.',
      'Keep the bar against your legs the whole way.',
    ],
    faults: ['Hips shooting up first', 'Knees caving in', 'Stance wider than your hips can open'],
  },
  'stiff-leg-deadlift': {
    setup: 'Stand with the bar on the floor over your mid-foot, feet hip width. Hinge down and grip it just outside your legs with only a soft knee bend.',
    cues: [
      'Brace and keep your back flat.',
      'Stand up by driving your hips forward — the knees barely bend.',
      'Lower by pushing the hips back, bar close to your legs, back to the floor.',
      'Only go as low as you can keep a flat back.',
    ],
    faults: ['Rounding the lower back to reach the floor', 'Bending the knees (becomes a regular deadlift)'],
  },
  'trap-bar-deadlift': {
    setup: 'Step inside the hex bar with feet hip width, handles in line with the middle of your feet.',
    cues: [
      'Sit down to grab the handles with a flat back and chest up.',
      'Brace hard, then push the floor away.',
      'Stand all the way up with your hips under you.',
      'Lower by sitting back down the same way.',
    ],
    faults: ['Rounding the back at the bottom', 'Bouncing the plates off the floor'],
  },
  'kettlebell-deadlift': {
    setup: 'Stand with feet hip width and the kettlebell on the floor between your feet, in line with your ankles.',
    cues: [
      'Push your hips back and bend your knees to reach the handle with a flat back.',
      'Grip it with both hands and brace.',
      'Stand up by driving your hips forward.',
      'Lower the same way, hips back first.',
    ],
    faults: ['Bell too far in front of the feet', 'Rounding the back to reach it', 'Squatting it with no hip hinge'],
  },
  'standing-leg-curl': {
    setup: 'Stand facing the machine with the pad on the back of one ankle and your thigh against the front pad.',
    cues: [
      'Curl your heel toward your glutes.',
      'Squeeze at the top.',
      'Lower slowly until the leg is straight.',
    ],
    faults: ['Lifting the hip to cheat the weight up', 'Dropping fast'],
  },
  'nordic-hamstring-curl': {
    setup: 'Kneel on a pad with your heels anchored under a bench, pad or partner, body upright from knees to head.',
    cues: [
      'Lower your body forward as slowly as you can, staying straight at the hips.',
      'Catch yourself with your hands when you can’t hold it any longer.',
      'Push off the floor lightly and pull yourself back up.',
      'The slow way down is the whole exercise.',
    ],
    faults: ['Bending at the hips', 'Dropping fast through the bottom half'],
  },
  'glute-ham-raise': {
    setup: 'Set the glute-ham machine so your knees sit just behind the pad and your feet are locked against the plate.',
    cues: [
      'Start with your body upright from knees to head.',
      'Lower forward slowly until your body is level with the floor.',
      'Pull yourself back up by digging your toes into the plate.',
      'Keep your hips straight the whole time.',
    ],
    faults: ['Bending at the hips to come up', 'Pad set so the knees are on it'],
  },
  'sliding-leg-curl': {
    setup: 'Lie on your back with heels on sliders or towels on a smooth floor, knees bent, and lift your hips into a bridge.',
    cues: [
      'Slide your heels away until your legs are nearly straight, hips still up.',
      'Pull your heels back toward your glutes.',
      'Keep your hips high throughout.',
      'Lower the hips and do only the slide-out to make it easier.',
    ],
    faults: ['Hips dropping to the floor', 'Pushing with the arms'],
  },
  'dumbbell-hip-thrust': {
    setup: 'Sit with your upper back against a bench and a dumbbell across your hips, knees bent and feet flat.',
    cues: [
      'Drive through your heels to lift your hips until your body is flat from knees to shoulders.',
      'Squeeze your glutes hard at the top.',
      'Tuck your chin and keep your ribs down.',
      'Lower slowly.',
    ],
    faults: ['Arching the lower back at the top', 'Feet too far out (hamstrings take over)'],
  },
  'hip-thrust-machine': {
    setup: 'Sit in the machine with your upper back on the pad and the belt or pad across your hips, feet flat.',
    cues: [
      'Drive your hips up until your body is flat from knees to shoulders.',
      'Squeeze your glutes at the top.',
      'Lower slowly without resting at the bottom.',
    ],
    faults: ['Arching the back instead of extending the hips', 'Feet placed too close'],
  },
  'glute-bridge': {
    setup: 'Lie on your back with knees bent, feet flat on the floor about hip width, arms at your sides.',
    cues: [
      'Press through your heels to lift your hips.',
      'Stop when your body is straight from knees to shoulders.',
      'Squeeze your glutes at the top for a second.',
      'Lower slowly.',
    ],
    faults: ['Arching the lower back', 'Pushing through the toes'],
  },

  // Hips
  'cable-hip-abduction': {
    setup: 'Strap a cuff around the outside ankle on a low pulley. Stand side-on, holding the machine for balance.',
    cues: [
      'Lift the strapped leg out to the side, away from the machine.',
      'Keep your toes pointing forward and your body upright.',
      'Return slowly.',
    ],
    faults: ['Leaning the torso the other way', 'Turning the toes up to the ceiling'],
  },
  'lateral-band-walk': {
    setup: 'Put a loop band around your legs just above the knees or ankles. Stand with feet hip width in a quarter squat.',
    cues: [
      'Step sideways with one foot, keeping the band tight.',
      'Bring the other foot in, but never let your feet touch.',
      'Stay low and keep your toes pointing forward.',
      'Walk the same number of steps each way.',
    ],
    faults: ['Standing up tall', 'Letting the knees collapse inward'],
  },
  'clamshell': {
    setup: 'Lie on your side with hips and knees bent, feet together, and a loop band just above the knees.',
    cues: [
      'Keep your feet together and lift your top knee.',
      'Open only as far as you can without rolling your hips back.',
      'Lower slowly.',
    ],
    faults: ['Rolling the top hip backwards', 'Rushing the reps'],
  },
  'hip-adduction': {
    setup: 'Sit in the adduction machine with the pads on the insides of your knees, opened to a comfortable stretch.',
    cues: [
      'Squeeze your legs together until the pads meet.',
      'Pause for a moment.',
      'Open back out slowly to the start.',
    ],
    faults: ['Starting wider than a comfortable stretch', 'Letting the weight slam back open'],
  },
  'cable-hip-adduction': {
    setup: 'Strap a cuff around the inside ankle on a low pulley. Stand side-on with that leg out toward the machine, holding the frame.',
    cues: [
      'Pull the strapped leg across and in front of your standing leg.',
      'Keep your body upright and toes forward.',
      'Return slowly.',
    ],
    faults: ['Leaning the torso', 'Swinging the leg through'],
  },

  // Calves
  'donkey-calf-raise': {
    setup: 'Stand on the machine’s step with the balls of your feet on the edge, hips bent forward and the pad on your lower back or hips.',
    cues: [
      'Lower your heels as far as they go.',
      'Pause in the stretch.',
      'Rise up onto your toes as high as you can.',
      'Keep your knees straight.',
    ],
    faults: ['Bouncing out of the bottom', 'Bending the knees to push'],
  },

  // Core
  'crunches': {
    setup: 'Lie on your back with knees bent, feet flat, hands lightly behind your head or crossed on your chest.',
    cues: [
      'Curl your shoulders off the floor by bringing your ribs toward your hips.',
      'Exhale as you come up.',
      'Lower slowly.',
      'Hold a plate on your chest to add load.',
    ],
    faults: ['Pulling the head with the hands', 'Sitting all the way up with the hip flexors'],
  },
  'reverse-crunches': {
    setup: 'Lie on your back, hands at your sides, hips and knees bent at 90°, feet off the floor.',
    cues: [
      'Curl your hips up off the floor, bringing your knees toward your chest.',
      'Lower slowly until your hips touch the floor.',
      'Don’t swing your legs to get momentum.',
    ],
    faults: ['Rocking the legs', 'Pushing with the arms'],
  },
  'decline-sit-ups': {
    setup: 'Lock your feet under the pads of a decline bench and lie back, arms crossed on your chest.',
    cues: [
      'Curl up, bringing your chest toward your thighs.',
      'Lower slowly until your lower back touches the bench.',
      'Hold a plate at your chest to add load.',
    ],
    faults: ['Throwing the arms forward', 'Dropping back fast'],
  },
  'captains-chair-knee-raise': {
    setup: 'Stand in the knee-raise station with your back on the pad and your forearms on the arm rests, legs hanging.',
    cues: [
      'Lift your knees up toward your chest.',
      'Curl your hips up slightly at the top.',
      'Lower slowly without swinging.',
    ],
    faults: ['Swinging the legs', 'Arching away from the back pad'],
  },
  'hanging-knee-raise': {
    setup: 'Hang from a pull-up bar with an overhand grip, arms straight and legs together.',
    cues: [
      'Lift your knees up toward your chest.',
      'Curl your hips forward at the top.',
      'Lower slowly and stop the swing before the next rep.',
    ],
    faults: ['Swinging the body', 'Only lifting the legs to hip height'],
  },
  'ab-wheel-rollout': {
    setup: 'Kneel on a pad holding the ab wheel on the floor under your shoulders.',
    cues: [
      'Brace and squeeze your glutes.',
      'Roll forward slowly, keeping your back flat.',
      'Go only as far as you can without your lower back sagging.',
      'Pull the wheel back under you using your stomach.',
    ],
    faults: ['Lower back sagging', 'Hips sticking up on the way back'],
  },
  'hollow-body-hold': {
    setup: 'Lie on your back with arms overhead and legs straight.',
    cues: [
      'Press your lower back flat into the floor.',
      'Lift your shoulders and legs a few inches off the floor.',
      'Hold that shape and keep breathing.',
      'Bend your knees or bring your arms down to make it easier.',
    ],
    faults: ['Lower back lifting off the floor', 'Holding the breath'],
  },
  'cable-wood-chop': {
    setup: 'Set a pulley high. Stand side-on, feet wide, holding the handle with both hands above the near shoulder.',
    cues: [
      'Pull the handle down and across your body to the outside of the far knee.',
      'Turn through your trunk and hips, arms nearly straight.',
      'Return slowly to the start.',
    ],
    faults: ['Pulling with the arms only', 'Twisting from the lower back with the hips locked'],
  },
  'russian-twist': {
    setup: 'Sit on the floor with knees bent and heels down, lean back slightly, hands together in front of your chest.',
    cues: [
      'Turn your shoulders to one side.',
      'Turn back through the middle to the other side.',
      'Keep your chest up and back straight.',
      'Hold a plate or ball to add load; lift your feet to make it harder.',
    ],
    faults: ['Moving only the arms', 'Rounding the back'],
  },
  'dumbbell-side-bend': {
    setup: 'Stand tall with a dumbbell in one hand at your side, feet hip width.',
    cues: [
      'Bend sideways toward the dumbbell, sliding it down your leg.',
      'Come back up past upright, squeezing the opposite side.',
      'Bend straight to the side — not forward or back.',
      'Do all reps on one side, then switch.',
    ],
    faults: ['Leaning forward', 'Holding a dumbbell in each hand (they cancel out)'],
  },

  // Carries
  'kettlebell-front-rack-carry': {
    setup: 'Clean two kettlebells to the front-rack position: bells resting on the outside of your forearms, hands at your chest.',
    cues: [
      'Stand tall and brace.',
      'Walk with short, controlled steps.',
      'Keep your ribs down — don’t lean back under the bells.',
      'Set them down with control before your grip or posture fades.',
    ],
    faults: ['Leaning back', 'Elbows flaring out'],
  },
  'overhead-carry': {
    setup: 'Press a dumbbell (or one in each hand) overhead and lock your arm straight, biceps beside your ear.',
    cues: [
      'Brace your stomach and keep your ribs down.',
      'Walk with short, steady steps.',
      'Keep the arm locked and the weight over your shoulder.',
      'Lower it under control when the arm starts to bend.',
    ],
    faults: ['Arching the lower back', 'Letting the weight drift forward'],
  },

  // Jumps
  'broad-jump': {
    setup: 'Stand with feet hip width, arms at your sides, on open ground.',
    cues: [
      'Swing your arms back as you dip your hips.',
      'Swing them forward and jump out as far as you can.',
      'Land softly on both feet in a half squat, knees over toes.',
      'Stand up and reset before the next jump.',
    ],
    faults: ['Landing stiff-legged', 'Knees caving in on the landing'],
  },
  'jump-squat': {
    setup: 'Stand with feet shoulder width, hands at your chest or hips.',
    cues: [
      'Dip into a quarter squat.',
      'Jump straight up as high as you can.',
      'Land softly through the balls of your feet, then sink into the next dip.',
      'Hold light dumbbells to add load once landings are quiet.',
    ],
    faults: ['Landing loudly with straight legs', 'Knees caving in'],
  },
  'hang-power-clean': {
    setup: 'Stand tall holding the bar at your thighs, hands just outside your legs, arms long.',
    cues: [
      'Push the hips back and slide the bar down to just above the knees, shoulders over the bar.',
      'Jump: drive through the whole foot and extend the hips hard, keeping the bar close.',
      'Shrug and pull yourself under, whipping the elbows fast around the bar.',
      'Catch the bar on your shoulders in a quarter squat, elbows high, then stand up.',
    ],
    faults: ['Pulling with the arms before the hips finish', 'Bar swinging away from the body', 'Catching with low elbows (the bar lands on the wrists)'],
  },
  'power-clean': {
    setup: 'Bar over mid-foot, shins close, hands just outside the legs, chest up and back flat.',
    cues: [
      'Push the floor away to lift the bar to the knees, keeping your back angle the same.',
      'Once the bar passes the knees, drive the hips through and jump.',
      'Shrug and pull yourself under, elbows whipping around fast.',
      'Catch the bar on your shoulders in a quarter squat, elbows high, then stand up.',
    ],
    faults: ['Hips shooting up first off the floor', 'Bending the arms early', 'Jumping forward instead of up'],
  },
  'clean-and-jerk': {
    setup: 'Set up for a clean: bar over mid-foot, hands just outside the legs, back flat.',
    cues: [
      'Clean the bar to your shoulders and stand up fully. Reset your breath.',
      'Dip a few inches with the torso upright, then drive hard through the legs.',
      'Punch under the bar, splitting the feet (front foot forward, back foot back) or landing with knees bent.',
      'Lock the arms with the bar over the back of your head, then bring the feet together.',
    ],
    faults: ['Dipping forward onto the toes', 'Pressing the bar out instead of dropping under it', 'A soft, bent-arm lockout'],
  },
  'barbell-snatch': {
    setup: 'Wide grip (bar sits in the hip crease when standing), bar over mid-foot, back flat, chest up.',
    cues: [
      'Lift the bar off the floor with the legs, keeping your back angle the same.',
      'As the bar reaches the hips, extend hard and jump, keeping the bar close.',
      'Pull yourself under and punch the bar overhead, catching it with locked arms in a squat.',
      'Stabilize in the bottom, then stand up with the bar over your mid-foot.',
    ],
    faults: ['Bar looping away from the body', 'Catching on soft, bent arms', 'Bar drifting in front of the feet in the catch'],
  },
  'kettlebell-clean-and-press': {
    setup: 'Kettlebell between your feet, hinge down and grip the handle with one hand.',
    cues: [
      'Hike the bell back, then drive the hips through.',
      'Keep the elbow close and let the bell roll around the wrist into the rack at your chest.',
      'Brace, squeeze the glutes and press the bell overhead until the arm is locked.',
      'Lower it to the rack, then let it drop back between your legs for the next rep.',
    ],
    faults: ['The bell flipping over and banging the forearm', 'Leaning back to press', 'Squatting the clean instead of hinging'],
  },
  'dumbbell-thruster': {
    setup: 'Stand with feet shoulder width, a dumbbell at each shoulder, elbows slightly forward.',
    cues: [
      'Squat down with your chest up until your thighs are about parallel.',
      'Drive up hard and use that drive to press the dumbbells overhead in one movement.',
      'Lock the arms at the top, biceps by your ears.',
      'Lower the dumbbells to your shoulders as you sink into the next squat.',
    ],
    faults: ['Pausing between the squat and the press', 'Elbows dropping so the chest folds forward', 'Arching the lower back at lockout'],
  },
  'barbell-thruster': {
    setup: 'Bar in the front rack position on your shoulders, elbows high, feet shoulder width.',
    cues: [
      'Front squat down with the elbows up and the torso tall.',
      'Drive out of the bottom and let that momentum send the bar overhead.',
      'Move your head back so the bar can travel straight up, and lock the arms over your mid-foot.',
      'Lower the bar to the rack position as you sink into the next squat.',
    ],
    faults: ['Elbows dropping in the bottom', 'Pressing with the arms instead of driving with the legs', 'The bar finishing in front of your head'],
  },
  'sled-push': {
    setup: 'Hands on the sled\'s high or low handles, arms straight, body leaning forward at about 45°.',
    cues: [
      'Drive one knee forward and push the ground back with short, powerful steps.',
      'Keep your hips low and your back flat. The lean comes from the ankles.',
      'Stay on the balls of your feet and keep a steady rhythm.',
    ],
    faults: ['Standing too upright', 'Long, slow strides', 'Bending the arms so they absorb the push'],
  },
  'sled-pull': {
    setup: 'Hold the straps or handles at arm\'s length, facing the sled, sitting back into a half squat.',
    cues: [
      'Walk backwards with small steps, pushing through the front of your feet.',
      'Keep the knees bent and your chest up the whole way.',
      'Keep the arms long and the straps tight. The legs do the work.',
    ],
    faults: ['Standing up straight so the knees stop working', 'Pulling with the arms', 'Long, stumbling steps'],
  },

  // ── Functional strength ──────────────────────────────────────────────────
  // Turning, and resisting a turn
  'kettlebell-around-the-world': {
    setup: 'Stand with feet hip width, holding a light kettlebell by the handle in front of your thighs.',
    cues: [
      'Pass the bell around your body, swapping hands in front and behind your back.',
      'Keep your hips and shoulders still — only your arms move.',
      'Brace as if someone might nudge you, and breathe as it goes round.',
      'Do all your reps one way, then the same number the other way.',
    ],
    faults: ['Hips swaying to get out of the bell’s way', 'Leaning back as the bell passes behind you'],
  },
  'single-leg-kettlebell-around-the-world': {
    setup: 'Hold a light kettlebell in front of you and lift one foot just off the floor, standing knee slightly bent.',
    cues: [
      'Grip the floor with your standing foot and keep that hip level.',
      'Pass the bell slowly around your body, swapping hands in front and behind.',
      'Look at one spot on the wall to help you balance.',
      'Do half your reps each way, then change legs. Reps are for each leg.',
    ],
    faults: ['Dropping the hip on the lifted side', 'Rushing the bell round', 'Going as heavy as on two feet'],
  },
  'kettlebell-halo': {
    setup: 'Hold a light kettlebell upside down by the sides of the handle, at your chest. Feet hip width, glutes squeezed.',
    cues: [
      'Circle the bell around your head, close to it, bending your elbows as it goes behind.',
      'Keep your ribs down and your head still — the bell goes round you.',
      'Bring it back to your chest, then circle the other way. Once round is one rep.',
      'Go slowly; this one is for smooth shoulders, not heavy weight.',
    ],
    faults: ['Arching the lower back as the bell goes behind', 'Ducking the head under the bell'],
  },
  'kettlebell-figure-eight': {
    setup: 'Feet wider than your shoulders. Hinge into a quarter squat with a flat back, a kettlebell in one hand between your legs.',
    cues: [
      'Pass the bell between your legs to the other hand, front to back.',
      'Bring it around the outside of that leg and through the middle again.',
      'Stay in the same half-squat with your back flat the whole time.',
      'One full 8 is one rep. Change direction halfway through the set.',
    ],
    faults: ['Rounding the back to reach', 'Standing up and dropping down on each pass'],
  },
  'kettlebell-wood-chop': {
    setup: 'Feet a little wider than your shoulders. Hold one kettlebell with both hands outside one hip, knees bent.',
    cues: [
      'Stand up and turn, sweeping the bell across your body to above the opposite shoulder.',
      'Turn your hips and chest together, and let the back foot pivot.',
      'Keep your arms long but not locked; your trunk does the work.',
      'Lower it along the same line under control. Finish one side, then switch.',
    ],
    faults: ['Twisting only the lower back while the hips stay put', 'Lifting with the arms', 'Letting the bell pull you down'],
  },
  'half-kneeling-cable-chop': {
    setup: 'Set the cable high. Kneel side-on to it with the knee nearest the machine up and the other knee down, both hands on a rope or handle.',
    cues: [
      'Squeeze the glute of the down leg and stay tall.',
      'Pull the handle down and across to your far hip.',
      'Turn your chest with your hands; your hips keep facing forward.',
      'Let it back up slowly. Finish one side, then turn around.',
    ],
    faults: ['Leaning away from the machine', 'Pulling with only the arms', 'Hips turning with the cable'],
  },
  'half-kneeling-cable-lift': {
    setup: 'Set the cable low. Kneel side-on to it with the knee nearest the machine down and the other knee up, both hands on a rope or handle.',
    cues: [
      'Squeeze the glute of the down leg and stay tall.',
      'Pull the handle up and across to above your far shoulder.',
      'Finish with straight arms and your chest turned slightly toward them.',
      'Lower it slowly along the same line. Finish one side, then turn around.',
    ],
    faults: ['Arching the lower back at the top', 'Hips drifting toward the machine'],
  },
  'landmine-rotation': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Stand facing it, holding the free end with both hands at face height, arms nearly straight.',
    cues: [
      'Lower the bar in an arc to the outside of one hip.',
      'Let that side’s hip turn and the opposite foot pivot, arms staying long.',
      'Drive back up through the hips and over to the other side.',
      'Start with the empty bar. Count each side as one rep.',
    ],
    faults: ['Bending the elbows and turning it into a curl', 'Twisting the lower back with both feet glued down'],
  },
  'plank-pull-through': {
    setup: 'Hold a push-up position with feet wide, a dumbbell or kettlebell on the floor just outside one hand.',
    cues: [
      'Reach under your body with the opposite hand and grab the weight.',
      'Drag it across the floor to the other side, hips square to the ground.',
      'Put the hand down, then reach with the other one and drag it back.',
      'Each drag is one rep. Wider feet make it easier.',
    ],
    faults: ['Hips swinging side to side', 'Hips sagging or lifting high', 'Lifting the weight instead of dragging it'],
  },
  'kettlebell-windmill': {
    setup: 'Press a kettlebell overhead with one arm. Feet wide, both turned about 45° away from the bell.',
    cues: [
      'Keep your eyes on the bell and that arm locked straight up.',
      'Push your hip out under the bell and slide your free hand down the front leg.',
      'Go only as low as you can with a flat back, then stand back up.',
      'Learn it with no weight first. Finish one side, then switch.',
    ],
    faults: ['Bending sideways instead of pushing the hip back', 'The top arm drifting forward', 'Looking at the floor'],
  },
  'kettlebell-overhead-march': {
    setup: 'Press one kettlebell overhead and lock that arm out, biceps by your ear. Feet hip width.',
    cues: [
      'Squeeze your stomach so your ribs stay down.',
      'Lift one knee to hip height, pause, and put it down softly.',
      'Stay tall and level — the bell tries to tip you sideways.',
      'Each step is one rep. Do a full set with one arm, then the other.',
    ],
    faults: ['Leaning to one side', 'Arching the lower back', 'Swinging the legs quickly'],
  },
  // Pulling and pressing one side at a time
  'renegade-row': {
    setup: 'Push-up position with each hand on a dumbbell, feet wider than your hips. Use dumbbells that won’t roll.',
    cues: [
      'Shift your weight onto one arm without letting your hips turn.',
      'Row the other dumbbell to your hip, elbow close to your side.',
      'Lower it quietly, then row the other side.',
      'Reps are for each arm. Widen your feet if you wobble.',
    ],
    faults: ['Twisting the hips open to get the weight up', 'Hips sagging', 'Going too heavy to stay still'],
  },
  'single-arm-landmine-row': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Stand beside the loaded end in a split stance, hinge forward with a flat back and grab the bar’s sleeve with one hand.',
    cues: [
      'Brace, with your free hand on your front thigh.',
      'Pull your elbow back toward your hip.',
      'Pause at the top, then lower to a full stretch.',
      'Keep your shoulders level with the floor. Finish one side, then switch.',
    ],
    faults: ['Jerking the weight with the back', 'Opening the chest to the side at the top'],
  },
  'split-stance-cable-row': {
    setup: 'Set the cable at chest height. Hold the handle in one hand and stand facing the machine with the opposite foot forward.',
    cues: [
      'Bend your knees slightly and stand tall through the chest.',
      'Row the handle to your ribs, elbow close.',
      'Keep your hips and shoulders square as the cable tries to turn you.',
      'Reach forward slowly until the arm is long. Finish one side, then switch.',
    ],
    faults: ['Leaning back to move the weight', 'Turning the whole body with the row'],
  },
  'kettlebell-bottoms-up-press': {
    setup: 'Hold a light kettlebell upside down by the handle at shoulder height, bell straight up, elbow under your wrist.',
    cues: [
      'Squeeze the handle hard and brace your stomach.',
      'Press up slowly, keeping the bell balanced over your forearm.',
      'Lower it at the same speed to your shoulder.',
      'Start with about half your normal press weight. If it tips, let it go to the outside.',
    ],
    faults: ['A loose grip', 'Pressing fast', 'Leaning away from the bell'],
  },
  // Sideways, split stance and single leg
  'cossack-squat': {
    setup: 'Stand with feet about twice shoulder width, toes slightly out, holding a dumbbell or kettlebell at your chest.',
    cues: [
      'Shift onto one leg and sit down over that heel.',
      'Keep the other leg straight, letting its toes point up.',
      'Go as low as you can with the heel down and chest up.',
      'Push across to the other side without standing all the way up. Reps are for each leg.',
    ],
    faults: ['Heel of the bent leg lifting', 'Rounding forward to get lower', 'Bending both knees'],
  },
  'lateral-step-up': {
    setup: 'Stand beside a low box or bench with the nearest foot flat on it, dumbbells at your sides.',
    cues: [
      'Lean slightly over the foot on the box.',
      'Stand up through that whole foot without pushing off the floor.',
      'Lower slowly until your other heel taps the floor.',
      'Keep the knee in line with your toes. Finish one leg, then switch.',
    ],
    faults: ['Springing off the bottom foot', 'Knee caving inward', 'A box so high your back rounds'],
  },
  'curtsy-lunge': {
    setup: 'Stand with feet hip width, a dumbbell in each hand or one at your chest.',
    cues: [
      'Step one foot back and across behind the other, like a curtsy.',
      'Bend both knees and lower until the back knee nears the floor.',
      'Keep your hips facing forward and the front knee over your toes.',
      'Push through the front heel to stand. Reps are for each leg.',
    ],
    faults: ['Crossing so far the front knee twists', 'Hips turning toward the back leg'],
  },
  'rotational-lunge': {
    setup: 'Stand with feet hip width, holding a dumbbell close to your chest with both hands.',
    cues: [
      'Step forward and lower until both knees are bent about 90°.',
      'At the bottom, turn your chest over the front leg.',
      'Turn back to the middle before you push up.',
      'Keep the front knee pointing over your toes as you turn. Reps are for each leg.',
    ],
    faults: ['The front knee caving in with the turn', 'Swinging the weight with the arms', 'Turning and standing at the same time'],
  },
  'skater-squat': {
    setup: 'Stand on one leg with a pad or folded mat behind you, the other knee bent back.',
    cues: [
      'Reach your arms forward and sit back over the standing heel.',
      'Lower until the back knee lightly touches the pad.',
      'Stand up without putting the back foot down.',
      'Use a thicker pad to make it easier. Finish one leg, then switch.',
    ],
    faults: ['Dropping onto the back knee', 'Heel of the standing foot lifting', 'Knee caving inward'],
  },
  'split-stance-rdl': {
    setup: 'Hold dumbbells in front of your thighs. Slide one foot back so its toes line up with your front heel, back heel up like a kickstand.',
    cues: [
      'Keep most of your weight on the front foot.',
      'Push your hips straight back and slide the dumbbells down the front leg.',
      'Stop when you feel a strong stretch behind that thigh, back flat.',
      'Drive through the front heel to stand. Finish one side, then switch.',
    ],
    faults: ['Splitting the weight evenly between the feet', 'Squatting instead of hinging', 'Hips opening to the side'],
  },
  'landmine-squat': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Hold the other end in both hands at your chest, feet shoulder width.',
    cues: [
      'Lean very slightly into the bar.',
      'Sit down between your knees with your elbows inside them.',
      'Drive up through your whole foot, keeping the bar at your chest.',
    ],
    faults: ['Letting the bar drift away from the chest', 'Heels lifting'],
  },
  'landmine-reverse-lunge': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Hold the other end at one shoulder, feet hip width.',
    cues: [
      'Step back with the leg on the same side as the bar.',
      'Lower until the back knee nears the floor, leaning slightly into the bar.',
      'Push through the front heel to stand.',
      'Stay square — the bar is only on one side. Finish one side, then switch.',
    ],
    faults: ['Tipping toward the loaded side', 'Pushing off the back foot'],
  },
  'landmine-lateral-lunge': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Face it and hold the other end in both hands at your chest, feet together.',
    cues: [
      'Take a wide step to the side.',
      'Sit back into that hip, other leg straight, both feet flat.',
      'Keep the bar at your chest and close to the middle.',
      'Push off the bent leg to return. Reps are for each leg.',
    ],
    faults: ['Bending both knees', 'Chest dropping toward the bar'],
  },
  'landmine-single-leg-rdl': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Stand on one leg facing it, the bar’s end in the opposite hand.',
    cues: [
      'Soften the standing knee and push your hips back.',
      'Let the free leg rise behind you as the bar goes down.',
      'Stop when your back is about parallel to the floor, hips level.',
      'Squeeze the glute to stand. The bar’s fixed end helps you balance.',
    ],
    faults: ['Hips opening to the side', 'Rounding the back to reach lower'],
  },
  'zercher-lunge': {
    setup: 'Set the bar in a rack at about belly height. Hook it in the crooks of your elbows, hands together, and step back.',
    cues: [
      'Brace and hold the bar tight against your body.',
      'Step one foot back and lower until that knee nears the floor.',
      'Keep your chest up — the bar pulls you forward.',
      'Push through the front heel to stand. A pad on the bar helps your elbows.',
    ],
    faults: ['Upper back rounding', 'The bar sliding down the forearms', 'Very short steps'],
  },
  'zercher-rotational-lunge': {
    setup: 'Hook a light bar in the crooks of your elbows from a rack at belly height, hands together. Step back with space on both sides for the bar to turn.',
    cues: [
      'Step back into a lunge and get steady at the bottom.',
      'Turn your chest and the bar together over the front leg.',
      'Turn back to the middle, then stand.',
      'Start with the empty bar and move slowly. Reps are for each leg.',
    ],
    faults: ['Turning before the lunge is steady', 'Letting the bar’s ends swing you round', 'The front knee caving in'],
  },
  'zercher-carry': {
    setup: 'Set the bar in a rack at about belly height. Hook it in the crooks of your elbows, hands together, and step clear of the rack.',
    cues: [
      'Stand tall with the bar tight against your body.',
      'Brace your stomach and take short, steady steps.',
      'Keep breathing without letting your chest drop.',
      'Leave room to turn, and finish back at the rack.',
    ],
    faults: ['Leaning back to hold the bar up', 'Upper back rounding'],
  },
  // Explosive
  'kettlebell-clean': {
    setup: 'Kettlebell a foot in front of you. Hinge with a flat back and grip it with one hand.',
    cues: [
      'Hike the bell back between your legs.',
      'Snap your hips forward and keep the elbow close to your ribs.',
      'Loosen your grip and let the bell roll around your wrist to your chest.',
      'Finish with a straight wrist and the bell resting on your forearm.',
      'Drop it back between your legs for the next rep. Reps are for each arm.',
    ],
    faults: ['The bell banging the forearm', 'Swinging it out away from the body', 'Curling it up with the arm'],
  },
  'kettlebell-swing-squat-clean': {
    setup: 'Kettlebell a foot in front of you. Hinge with a flat back and grip it with both hands. Be comfortable with a swing and a goblet squat first.',
    cues: [
      'Hike the bell back and do one normal swing.',
      'On the next swing, pull the bell in close as it floats to chest height.',
      'Slide your hands to the sides of the handle and catch it at your chest as you drop into a squat.',
      'Stand up tall, then let the bell fall straight into the next swing.',
      'One swing plus one squat is one rep.',
    ],
    faults: ['Catching the bell far from the body', 'Knees caving in the catch', 'Rounding the back on the way into the next swing'],
  },
  'kettlebell-high-pull': {
    setup: 'Kettlebell a foot in front of you. Hinge with a flat back and grip it with one hand or both.',
    cues: [
      'Hike the bell back and snap your hips forward.',
      'As it floats up, pull your elbow back to bring the bell to chest height.',
      'Keep the wrist straight and the elbow no higher than your shoulder.',
      'Push the bell away and let it swing back down.',
    ],
    faults: ['Lifting with the arm before the hips finish', 'Elbow flying above the shoulder'],
  },
  'kettlebell-snatch': {
    setup: 'Kettlebell a foot in front of you. Hinge with a flat back and grip it with one hand. Learn the clean and the high pull first.',
    cues: [
      'Hike the bell back and snap your hips forward.',
      'Keep it close as it rises, elbow bending slightly.',
      'Punch your hand up through the handle so the bell rolls over softly.',
      'Finish with a locked arm, biceps by your ear.',
      'Let it fall close to you and back between your legs. Reps are for each arm.',
    ],
    faults: ['The bell flipping over and banging the wrist', 'Swinging it in a wide arc', 'Pressing out the last part'],
  },
  'dumbbell-snatch': {
    setup: 'Dumbbell on the floor between your feet, which are shoulder width. Squat down with a flat back and grip it with one hand.',
    cues: [
      'Push the floor away and pull the dumbbell up close to your body.',
      'Jump your hips through hard and shrug.',
      'Pull your elbow high, then punch your hand to the ceiling.',
      'Catch it with a straight arm and soft knees, then stand tall.',
      'Lower it to your shoulder first. Reps are for each arm.',
    ],
    faults: ['Swinging the dumbbell away from the body', 'Pressing it out slowly', 'Rounding the back off the floor'],
  },
  'landmine-squat-to-press': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Hold the other end in both hands at your chest, feet shoulder width.',
    cues: [
      'Squat down with your chest up.',
      'Drive up hard and use that speed to press the bar up and forward.',
      'Finish with straight arms, leaning slightly into the bar.',
      'Bring it back to your chest before the next squat.',
    ],
    faults: ['Pressing before the legs have finished', 'Arching the lower back'],
  },
  'landmine-rotational-press': {
    setup: 'Anchor one end of a barbell in a landmine or a corner. Stand side-on, the bar’s end in both hands by the hip that is farther from the anchor.',
    cues: [
      'Bend your knees and load the back hip.',
      'Drive off the back leg, turn to face the anchor and bring the bar to your shoulder.',
      'Let the turn carry on into a one-arm press, back foot pivoting.',
      'Bring it back the same way. Finish one side, then switch.',
    ],
    faults: ['Muscling it with the arm', 'Back foot stuck to the floor', 'Turning from the lower back'],
  },
  'lateral-bound': {
    setup: 'Stand on one leg with that knee and hip bent, with clear floor to the side.',
    cues: [
      'Swing your arms and jump sideways off that leg.',
      'Land softly on the other foot, sitting back into the hip.',
      'Hold the landing for a second before you jump back.',
      'Only jump as far as you can land still. Reps are for each side.',
    ],
    faults: ['Knee caving in on landing', 'Bouncing straight into the next one', 'Landing stiff-legged'],
  },
  'split-squat-jump': {
    setup: 'Start in a split stance, one foot in front, both knees bent and chest up.',
    cues: [
      'Drop a few inches, then jump straight up.',
      'Switch legs in the air, or land the same way if that is too hard.',
      'Land softly and sink back into the split stance.',
      'Reset for a moment before the next jump. Reps are for each leg.',
    ],
    faults: ['Landing on straight legs', 'Front knee caving in', 'Chest falling forward'],
  },
};

/**
 * Instructions for an exercise, resolving timestamped custom copies of a
 * catalog exercise (back-extensions-1782… → back-extensions). Null for a
 * custom exercise with no catalog namesake — the UI says "No instructions
 * yet" rather than inventing something.
 */
export function instructionsFor(id: string): ExerciseInstructions | null {
  const direct = INSTRUCTIONS[id];
  if (direct) return direct;
  const def = catalogDefFor(id);
  return def ? (INSTRUCTIONS[def.id] ?? null) : null;
}

/** Catalog ids with an entry — exported for the catalog invariant test. */
export const INSTRUCTED_IDS: ReadonlySet<string> = new Set(Object.keys(INSTRUCTIONS));
