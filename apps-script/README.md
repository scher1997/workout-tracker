# Workout Tracker (Google Sheets + Apps Script)

A workout logger that lives in one Google Sheet and works from a phone. You plan the program once; each week the script
builds a **Sessions** tab, you fill it in while training, and **Complete Week** logs it and builds the next week with
the progression rules applied. Everything is a bound Apps Script (`apps-script/`), pushed with clasp.

## Using it

**Each week**
1. Open the Sheet. The **Sessions** tab holds this week, one block per training day (rows tinted by day).
   Sets, Actual RIR and Actual Weight are prefilled with the plan and shown in gray; type over only what differed.
2. Before training, optionally pick **Soreness** for a muscle group. After each exercise pick **Pump**, **Tendon** and
   **Connection**; an exercise counts as **done** once all three are filled in. Notes are optional.
3. When the week is finished, pick **Complete Week**. It logs every done exercise and builds the next week.

**Running actions.** Desktop: the **Workout** menu. Phone: the Sheets app does not show Apps Script menus, so use the
**Action** dropdown at the top of the **Settings** tab (Build Session, Complete Week, Clear Session, Deload this week,
Refresh Muscle Summary, Start New Mesocycle). The dropdown resets to "Choose action" at once, and **Status** shows
"Working: ..." and then the result or the reason it refused. Picks run through one installable trigger
(`onSettingsEdit`, created by Set up workbook; there should be exactly one). Offline picks run once the edit syncs.
Two picks at once are serialised by a script lock: the second waits 5 seconds, then Status says "Busy, try again" and
nothing runs. Phone paths never show dialogs; where the menu would ask, they refuse and say why in Status.

**Complete Week** (menu "Complete week (roll to next week)")
- Logs the whole week at once: one Log row per done exercise, keyed by week + day + exercise (never twice). A blank
  Actual Weight logs the Rec Weight. Exercises logged with only the prefill log as shown (Actual RIR = Target RIR).
- **Untouched** exercises only warn ("N of M were not done and will not be logged"); the rest of the week still rolls.
  **Started but missing a rating** (you changed a set, weight, RIR, notes or a rating) stops it and names them.
  Soreness does not count as started (it is chosen before training). Nothing logged at all also refuses, which blocks double-ticks.
- Then it builds next week's Sessions from the Log and Program and bumps **Current week**. Program is not modified.
- Clear Session and Build Session (phone) log done exercises first so nothing is lost; Build refuses if Sessions holds
  entries. Start New Mesocycle and Clear refuse on started-but-unrated exercises too.

## Tabs

| Tab | What it is |
|---|---|
| **Start Here** | One-page guide for a new user (first-time setup, a training day, Complete Week, phone, adding exercises). Written once by Set up workbook so a copy carries it; Reset for a new user rewrites it. Text is built from `guideLines()` in `Guide.gs`. |
| **Settings** | Actions (Current week, Status, Action dropdown), Program setup (Mesocycle name and length, Target RIR by week, default rep min/max; changing **Mesocycle length** rewrites **Target RIR by week** to one value per week that never rises, e.g. 5 weeks -> 3,2,2,1,0, from `rirLadderFor`; typing your own ladder is kept, but Status warns when it does not fit the length or goes up), Preferences (Deload after last week, count secondary / tertiary muscles and their credit per set), Cardio (how fast cardio builds, see "Cardio" below), Short weeks (what counts as far under the program and what to do about it). Rows live in `SETTINGS_ROWS`; code only uses the names. |
| **Program** | You edit this: Day, Exercise, Sets, Rep Min, Rep Max (blank rep cells use the Settings defaults). There is no weight column: in week 1 you type the weight in Sessions > Actual Weight; after that it comes from the Log. Set up workbook converts an old Program tab (Start Weight in D) once: D is dropped, Rep Min / Rep Max move left, the cardio block stays in H:N. The Exercise column is sized to the longest exercise in the default program (`PROGRAM_EXERCISE_COL`; Set up workbook only widens it). The source of truth for what a week contains. Optional cardio block to the right in columns H:N (see "Cardio"). |
| **Exercise Map** | Exercise to **Muscle Group** (primary), optional **Secondary** and **Tertiary** muscles (comma lists). No exercise or muscle names live in code: add a row, or a new muscle group, and everything follows. A new workbook starts with the built-in library (below). |
| **Sessions** | The current week. Exercise is the one frozen column; Week, Day, Rep Range and Rep Target are hidden (still in the data; unhide from the column header, Set up workbook hides them again). Rec Weight stays visible: Actual Weight is prefilled with it (gray), so you can still see the recommendation after typing a different weight; both are blank in week 1, where you type Actual Weight. Set up workbook also shows Rec Weight once in a workbook where it was hidden. Script-managed columns are warning-protected. Cardio sessions sit in their day (see "Cardio"). |
| **Log** | One row per logged exercise: Date, Week, Day, Exercise, Primary / Secondary / Tertiary muscle, then the Sessions columns. Secondary / tertiary are copied from the map when logged. |
| **Archive** | Long-term, chart-ready view across mesocycles (below). |
| **Muscle Summary** | Sets per muscle group per week (below); A1 says "Week" (row 1 holds the week numbers). Script-written. |
| **Trends** | Pick an item and a metric, get a chart (below). |

## Progression and feedback rules

Numbers are in `PROGRESSION`, `FEEDBACK`, `DELOAD` and `DEFAULTS` (Config.gs). "Reps" = the average over the sets entered.

- **Effort first: Target RIR vs Actual RIR** (`rirGap`, `rirRepChange`, Rollover.gs; numbers in `PROGRESSION`). Actual RIR
  comes prefilled with the Target RIR; lower it when a set was closer to failure than planned (for example when you could not
  reach the target reps). **Gap = Target RIR - Actual RIR** (positive = harder than planned; blank = on target) decides next
  week's reps before any other rating:

  | Gap | Meaning | Next week's Rep Target | Weight at Rep Max |
  |---|---|---|---|
  | 2 or more | much harder than planned | reps done - 1 (never under Rep Min) | held |
  | 1 | a bit harder | reps done (no push; next week's lower ladder RIR already asks for more) | held |
  | 0 or -1 | on target / a bit easier | reps done + 1 (+2 after a "none" pump) | +5%, reps from the e1RM (below) |
  | -2 or less | much easier | reps done + 2 | +5%, reps from the e1RM (below) |

  A harder-than-planned row gets a Flags note on next week's row (`RIR: 2 under target last week, one rep fewer`) and
  Complete Week's Status lists it. Rep Targets stay inside the row's Rep Min..Rep Max.
- **Double progression** (`nextTarget`, Rollover.gs), per exercise, with that row's own Rep Range:
  average reps at or above **Rep Max** at an on-target effort -> weight +5% (rounded to 2.5 lb, at least +2.5) and the rep
  target comes from the e1RM (`repTargetAfterBump`, Rollover.gs): e1RM = weight x (1 + (reps + Actual RIR) / 30), solved
  for the reps to failure at the new weight, minus next week's Target RIR, rounded, kept between **Rep Min + 1** and
  **Rep Max** (100 x 12 at RIR 1 -> 105 x 10 at next RIR 1; a light lift where +2.5 lb is a big jump lands on the floor);
  below Rep Max -> weight held and the rep target moves as in the table above.
  An exercise skipped this week repeats its latest logged weight and reps; one never logged has a blank weight (type it in Actual Weight).
- **Target RIR** comes from the Settings ladder by *working* week (a new workbook gets 3,3,2,2,1,1,0 for its 7 weeks; weeks past the end repeat the last).
- **Rec Weight override.** Typing a different Rec Weight in Sessions recalculates Rep Target so weight x reps matches last
  week's logged volume (capped at Rep Max), and moves prefilled sets and an untouched Actual Weight with it. This is the way to
  rebase for good, for example after moving to a new gym (it is the one rule that still matches volume, not effort).
- **Substitute weight** (`Substitute.gs`; tests in SubstituteTests.gs). When the recommended weight is not available, the lifter
  types the weight used in Actual Weight and the plan stays on its own track. At Complete Week a Log row whose Actual Weight differs
  from its Rec Weight (Rec Weight filled in, so not week 1) is counted as its **effort-equivalent at the Rec Weight**: the
  Epley e1RM of each set (`weight x (1 + (reps + Actual RIR) / 30)`), solved for the reps it gives at the Rec Weight, minus that
  RIR, rounded. 90 lb x 12 at RIR 2 for a recommended 100 counts as 100 x 8 (weaker on this equipment); 105 x 8 counts as
  100 x 10 (exactly the plan). Every rule below (hold / weight up, the RIR gap, Short weeks, stall detection, the deload
  weight, the weights carried into a new mesocycle) then reads that equivalent row, so next week's Rec Weight stays on the
  original track and the user substitutes again as needed. The Log and the Archive keep what was really lifted (volume
  analysis uses those). Next week's Flags column says how it was counted (`Substitute: 90 used for 100, counted as 100 x 8 at RIR 2`)
  and Complete Week's Status lists the exercise. When the weights are too far apart for a set to have an equivalent (under 1 rep at the
  Rec Weight) the row is read as logged, so the plan rebases to the weight used, and the flag says so. A note on the Rec Weight
  header in Sessions and a paragraph in Start Here explain the options to the user.
- **The other ratings come second.** **Pump**: great / mid -> +1 rep, none -> +2, only when the RIR was on target or easier.
  **Tendon** "bad" overrides everything (safety) -> maintenance next week: weight held,
  Program sets minus 1, no rep push, no increase (ends after one neutral / good week). **Connection** "not at all" ->
  "Technique check" flag; twice in a row -> "Swap suggested". **Soreness** "still sore" (per muscle group per day) -> that
  session's Target RIR one step easier, the rating spreads to rows with the same Day + muscle, sets never change; still
  sore two weeks running -> "Under-recovered, consider trimming a set". Blank ratings count as neutral. Messages land in
  the **Flags** column.

- **Short weeks** (`Shortfall.gs`; `SHORTFALL` in Config.gs; Settings > SHORT WEEKS). At Complete Week each exercise that is on the
  normal "hold" path is compared with its own Log row: volume done (Actual Weight x the reps entered) against volume programmed
  (Rec Weight x Rep Target x Sets). Under **Short: % of program** (default 75) it is *short*: next week's Sessions row gets a
  `Short: last week 3 reps at 315, programmed 8 at 315` flag and Complete Week's Status line lists it. A lift done at another
  weight is first counted as its effort-equivalent at the Rec Weight (Substitute weight, above), so 275 lb for 11 reps in place
  of 315 for 10 counts as about 315 x 6 and is short (before 2026-12-06 it compared raw volume and was not). Not judged: tendon-maintenance weeks, exercises carried from an
  earlier week, deload weeks, rows with no weight, no reps or no Rep Target. A blank Rec Weight (week 1)
  judges the reps at the weight used.
  **Short: response** = *Adjust next week* (default) or *Notice only*. Adjust only acts when the average reps were also **under
  Rep Min** (the weight was too heavy for the range): next week's weight becomes the Epley one-rep-max estimate of what was done
  (`e1rm = weight x (1 + (reps + Actual RIR) / 30)`), solved for Rep Min reps at next week's target RIR, rounded to 2.5 lb, and
  Rep Target goes back to Rep Min (315 x 3 with 1 left, Rep Min 8, next RIR 2 -> 267.5 x 8). It never raises the weight. A
  shortfall inside the range (fewer sets, or reps between Rep Min and the target) is notice only. The script never edits the
  Program tab; with *Notice only*, ease the Program yourself between weeks. Typing a different Rec Weight in Sessions still
  volume-matches the Rep Target as before.

## Deload and mesocycle length

- **Mesocycle length counts working weeks** (default 7). A deload week uses neither a week of that length nor a step of
  the RIR ladder: after a deload at week 3 the next working week takes the RIR step the deload replaced, and the
  mesocycle still gets its full count of working weeks. Statuses say "working week x of N".
- A **deload week** = half the Program sets (rounded up), weight held, reps = last performed, Target RIR 4, flag
  "Deload week". It is derived from the Log (a week is a deload if its rows carry the flag); nothing else is stored.
- **Stalled**: no weight or rep gain for 3 logged weeks in a row (maintenance weeks are skipped, counting restarts after a
  deload) -> "Stalled N weeks" flag. When at least half the logged exercises (minimum 2) are stalled, the Complete Week
  status says "Deload recommended"; it never converts anything itself.
- **Deload this week** (menu "Make this week a deload", or the Action dropdown) rewrites the current, not-yet-started week
  from Log history up to last week. Refuses if Sessions has entries or is already a deload. After a deload, progression
  resumes from the last working week.
- **End of the mesocycle.** With **Deload after last week** on (default), completing the last working week builds the next
  week as a deload, and completing that deload ends the mesocycle (Complete Week refuses; use Start New Mesocycle).
  With it off, completing the last working week ends it.

## Archive and new mesocycle

**Start New Mesocycle** (menu, or the Action dropdown): logs done exercises, appends to Archive and verifies the row
count, works out each lift's week 1 weight with the same rule as progression (its last working weight; an exercise whose
average reached its Rep Max goes up a step; the status lists them; deloads are ignored; never-logged exercises get none),
clears Sessions and Log, advances **Mesocycle name** ("Meso 1" -> "Meso 2"), sets Current week to 1 and builds week 1 with
those weights prefilled in Actual Weight (`planCarryWeights`). Program is not written. The carried weights live only in
that week 1 build: rebuilding week 1 by hand (Build Session) drops them. The Log is cleared only
after the Archive copy checks out, and Archive refuses a label it already holds, so a double pick cannot duplicate rows.
The phone only runs it once the mesocycle is finished; the menu can end an unfinished one after a confirmation.

**Archive** has one row per exercise per day per week: Mesocycle, Meso Week, **Overall Week** (keeps counting across
mesocycles, a time axis), Date (the week's earliest logged date), Week Type (Working / Deload), Day, Exercise, the three
muscle columns, Sets Done, Weight, Avg Reps, **Volume** (weight x total reps), Target RIR, Actual RIR, the four ratings and
Flags. Notes and the raw S1-S5 reps stay out.

## Muscle Summary and Trends

- **Muscle Summary**: rows = muscle groups (every name in the Exercise Map's three muscle columns), columns = Overall
  Week, cells = **sets actually done**, plus a Total row; darker green = more sets. Data = Archive + the current Log, so
  weeks keep counting after a new mesocycle. The muscle comes from the Exercise Map when the summary refreshes (editing
  the map fixes old rows); an exercise no longer in the map keeps the muscle on its Log row; anything unknown gets its own
  last row so totals always add up.
- **Counting**: primary counts 1. Tick *Count secondary / tertiary muscles* in Settings and set the credit per set
  (defaults 0.5 and 0.25; 1 = a full set each). A muscle named in several roles of one exercise counts once, at the highest
  role switched on. A caption under the table says what is counted.
- **Trends**: pick an item in B1 (*Muscle: x* or *Exercise: x*) and a metric in B2 (Sets, Volume, Top weight, Avg reps).
  Muscles only have Sets and Volume (other metrics fall back to Sets with a note). Chart below, data in J:K, item list in M.
- **Refresh** is automatic after Complete Week and Start New Mesocycle, and when you edit the Exercise Map, the Settings
  preferences or the Trends dropdowns. Manual: menu "Refresh muscle summary + trends" or the Action dropdown. A refresh
  error is logged and never blocks logging.

## Exercise library and programs

- **Workout > Load exercise library** puts about 240 hypertrophy exercises into the Exercise Map. Names are equipment first
  (`Barbell`, `Dumbbell`, `Smith Machine Bulgarian Split Squat` are three different rows). Bodyweight movements are allowed (pullups, dips, the GHD /
  45-degree hyperextension / side-bend family, Copenhagen raises); no rule or test excludes them. The data is in
  `ExerciseLibraryUpper.gs` and `ExerciseLibraryLower.gs`.
- **Muscle groups (20), in Muscle Summary order:** Chest, Lats, Upper Back, Traps, Front Delts, Side Delts, Rear Delts, Biceps,
  Triceps, Forearms, Quads, Hamstrings, Glutes (hip abduction too), Adductors, Calves, Abs, then the spine groups **Spinal
  Extension, Spinal Flexion, Spinal Side Bend, Spinal Rotation** (lower-back work, not hypertrophy volume). Hinges (RDL, deadlift,
  good morning) credit Spinal Extension as a *secondary*. A pad-high GHD / 45-degree hyperextension is Spinal Extension primary;
  `45-Degree Hyperextension (Glute Focus)` (pad low) is Glutes primary. Crunches are Abs with Spinal Flexion as secondary.
- **One Secondary, the rest Tertiary.** Each library row names one Secondary muscle; further helpers go in Tertiary (bench:
  Triceps secondary, Front Delts tertiary). Hinges keep Spinal Extension as the Secondary, with Glutes in Tertiary.
- **The library wins on a merge.** Loading rewrites the Exercise Map as the library in library order, then your own exercises
  (names not in the library) after it. A same-name row takes the library's muscles. Nothing is deleted; it asks first when the tab
  already has rows, and a second load changes nothing. Muscle Summary lists every primary in map order first, then muscles that
  are only ever secondary / tertiary, which keeps the spine groups at the bottom.
- **Workout > Load program: Upper/Lower 4-day** replaces Program with a 4-day split (Mon Lower A, Tue Upper A, Thu Lower B, Fri
  Upper B; 8 exercises on Mon and Thu, 9 on Tue and Fri) and builds Sessions for the current week. If the Map lacks any of its exercises, the library loads
  first. Rows come in **superset pairs** (1+2, 3+4, ...): two muscles that don't compete. There is no Superset column; the
  order carries it. Rows are `[Exercise, Sets, Rep Min, Rep Max]`, no weight: type the weight you use in Actual Weight in week 1 and the rules
  take it from there. The template also brings its **cardio block** (Wed stairclimber 4x4, Sat incline walk, Sun hike):
  loading or resetting replaces the cardio block along with the lifts.
- More programs: add an entry to `PROGRAM_TEMPLATES` in `ProgramTemplates.gs` (a test checks that every exercise exists in the
  library and that upper days stay upper). A menu item per program is one line in `Setup.gs`. Both loaders are menu-only
  (the iPhone does not run Apps Script menus); they are one-time desktop setup.
- A brand-new workbook (new Exercise Map tab) is filled from the library, and an empty Program from the first template.
- **Adding your own exercises:** type them in the next empty row of the Exercise Map (Exercise, Muscle Group, optional
  Secondary / Tertiary). That is all: the Program Exercise dropdown reads rows 2 to 1000 of the map (`MAP_LAST_ROW`), Sessions and Log
  look the muscles up by name, and the Muscle Summary and Trends refresh on the edit. A new muscle group works the same way:
  just type it (spell it the same way each time, or you get two groups). Reloading the library later keeps your rows, after the
  library.
- **No duplicates.** Typing an exercise that is already in the map (any case or spacing) is rejected. A paste or a script
  skips that rule, so a duplicate that gets in turns red and Status names it and its rows, on a Map edit and when Sessions are
  built. Lookups use the lowest of two identical rows; delete or rename the other, or run Workout > Load exercise library, which merges repeated names into one row (your lowest wins).
- **Muscle spelling.** The Muscle Group column has a dropdown of the groups in use (a list the script keeps in column F of the
  Exercise Map; warn-only, so a new group can still be typed). The Secondary Muscles column has the same dropdown (also warn-only; one muscle per cell); Tertiary cells stay free text. After a Map edit, a
  muscle used by one exercise that is within two letters of a name used by three or more (Tricep vs Triceps, Quad vs Quads) is
  named in Status as a likely typo. A real new group far from every existing name is never flagged.
- **Partial credit for helper muscles:** tick **Count secondary muscles** / **Count tertiary muscles** in Settings > Preferences
  (credit per set 0.5 and 0.25 by default, editable). Then a bench set counts 1 for Chest, 0.5 for Triceps and 0.25 for Front Delts
  in the Muscle Summary, and its Total row sums credit, not sets done. Both are ticked by default in a new workbook (an existing choice is never changed; untick them to count main muscles only).

## Cardio

Optional. Hypertrophy stays the priority; cardio is a second, separate set of sessions that never touches the lifting
rules. Code: `Cardio.gs` (pure above its "Sheet side" marker), tests: `CardioTests.gs`.

- **Program, columns H:N** (G stays blank): Day, Activity, Min, RPE, Goal Min, Goal RPE, Description. One row per cardio
  session. Whole minutes and whole RPE. For an interval session Min is the total time and RPE is the effort of the work bouts;
  the Description carries the structure. Use the same Day names as the lifting rows (a cardio row joins its day; a day with
  only cardio becomes its own block, placed by weekday: Wed between Tue and Thu, Sat and Sun last). The lifting plan is A:E
  (`PROGRAM_HEADERS`); F and G stay blank.
- **Sessions:** a cardio row has Muscle Group `Cardio`, which is what marks it. Columns are reused: **Rec Weight = target
  minutes, Target RIR = target RPE, Actual Weight = actual minutes, Actual RIR = actual RPE** (prefilled and gray like a
  lift's, shown as `40 min` and `RPE 7` by cell number formats). The hidden Rep Range holds the Description and Notes is
  prefilled with it (a note you write over it counts as input). Sets, S1..S5, Pump and Connection stay blank.
- **Done = Tendon filled in.** A session that went to plan is one tap. Started but without Tendon stops Complete Week like an
  unrated lift. An untouched cardio row is never a warning.
- **Not logged.** Cardio does not go to Log, Archive, Muscle Summary or Trends, and the progression, stall, soreness-ladder and
  deload rules skip it. Next week's cardio is rebuilt from Program.
- **Settings > CARDIO** (rows 21-24): weeks per step (2), minutes per step (2), RPE per step (1), deload minutes % (70). A blank
  or out-of-range cell uses the default. **Read but not applied yet**, together with Goal Min / Goal RPE.
- **Planned next:** progression toward the goals on that cadence; soreness and tendon dial-back; the deload factor; and the
  Wed to Thu rule (leg soreness after cardio dials cardio back first, then trims sets in the earlier lift session).
- Number formats are per cell, so anything that empties Sessions (`writeSession`, Clear Session, Reset, a test restore)
  resets the four columns to plain numbers first; a lift row must never show `40 min`.

## Handing the workbook to a tester

1. **Make the clean master.** File > Make a copy of your workbook (the copy includes the script), open the copy, run
   **Workout > Set up workbook**, then **Workout > Reset for a new user (copy only)** and type RESET. Reset erases Log, Archive
   and Sessions, puts Exercise Map back to the library and Program to the first template, resets the week, mesocycle name,
   length, RIR ladder and rep defaults, drops a leftover Test Backup tab and rewrites Start Here. **Settings > Preferences
   stay** (the counting options are ticked by default; set them how testers should start).
2. **Share the master** so testers can use File > Make a copy (view access with copying allowed is enough).
3. **Each tester** opens Start Here in their copy and follows the first-time steps. A copy carries the script but not its
   trigger or permissions, so they run Set up workbook once and approve Google's authorization prompt (it says the app is
   not verified because the script is not published). Until then the Action dropdown on the phone does nothing.
4. Never run Reset on the workbook you train in.

## Setup and upgrading

```
cd projects/04-workout-tracker
clasp push --force        # first time: clasp login, then clasp create --type sheets --title "Workout Tracker" --rootDir apps-script
```
Then open the Sheet and run **Workout > Set up workbook** (authorize once). It is idempotent and never wipes data:
creates missing tabs, headers, dropdowns, number-only validation (so the phone shows the number pad), protection, hiding of
the five Sessions columns and the phone trigger; fills a new Exercise Map from the library and writes the Start Here guide once, seeds an empty Program (first
program template, else an even split of the map); and migrates older
layouts in place (single-list or tick-box Settings, the old *Session* tab name, the Log / Archive muscle columns).
Run it after every push that changes layout (a push that adds Settings rows, like SHORT WEEKS, fills them with their defaults and leaves your values alone). `.claspignore` pushes only `*.gs` and `appsscript.json`.

## Testing

| What | How |
|---|---|
| Pure logic (rules, planning, layout, serialising) | `node gs-tests/run-node.js`, or **Workout > Run tests** |
| The whole Sheet flow on an in-memory SpreadsheetApp mock | `node gs-tests/run-sheet-tests.js` (`--verbose` for script logs, `MOCK_TRACE=1` for the cell and stack of a rejected write, `--part=1` / `--part=2` for one half) |
| The same flow on the real Sheet | **Workout > Run sheet tests 1 of 2**, then **2 of 2** |

Node lives at `C:\Program Files\nodejs`. A new `.gs` file must be added to `gs-tests/gs-files.js`. The mock enforces data
validation like Sheets does; it does not render charts, enforce protection, or fire onEdit triggers. The full in-Sheet suite
is about 8,000 Sheets calls and passes Apps Script's 6-minute limit, so it runs in two halves (section times go to
Extensions > Apps Script > Executions). After the 2026-12 usage fixes and the RIR-gap rule: pure 451, mock 232; in-Sheet 132 + 83
(confirmed 2026-12-02 on the original workbook). The mock total is the in-Sheet total plus 17 checks only
the runner can do: setup and its counting defaults, the action lock, recovery of a killed run.

**The sheet tests overwrite Program, Sessions, Log, Archive, Exercise Map and Settings.** Before touching anything they save
a backup to a hidden **Test Backup** tab; a normal run restores from memory and deletes the tab, and the next run restores
from the tab first if the previous run was killed. **Load sample week** (menu) also replaces Map, Program, Sessions and Log
with no backup: use it on a copy of the workbook only.

## Files

| File | Role |
|---|---|
| `Config.gs` | Constants only: tabs, headers, Settings rows, rules, dropdown lists |
| `Utils.gs` | Name / number helpers, `stageTimer`, `withSummaryPaused` |
| `Setup.gs` | Menu, `setupWorkbook()`, protection, phone trigger, `onSettingsEdit` and the locked action dispatch |
| `SettingsLayout.gs` | Settings tab layout, migration from older layouts |
| `SessionBuilder.gs` | `planSessionRows()` (pure), `buildSession()`, `readSettings()` |
| `SessionLayout.gs` | Prefill, done / started rules, Sessions look (tints, frozen and hidden columns, gray defaults) |
| `Logger.gs` | `planLogRows()`, `weekGaps()`, `completeSession()` (internal: Complete Week, New Mesocycle, phone Clear / Build call it) |
| `LogLayout.gs` | Log sheet layout vs the code row (`[Date, ...Sessions, Secondary, Tertiary]`) |
| `Rollover.gs` | Progression rules, `planNextWeek()` (pure), `completeWeek()`, Rec Weight edit hook |
| `Feedback.gs` | Pump, tendon, connection and soreness rules |
| `Shortfall.gs` | A lift far under the program: volume check, notice flag, lowered weight (Epley), short-week settings |
| `Substitute.gs` | A lift done at another weight than its Rec Weight, counted as its effort-equivalent at the Rec Weight (pure) |
| `Deload.gs` | Stall detection, deload plan, working-week numbering, `makeDeloadWeek()` |
| `Archive.gs` | Archive transform, carried week 1 weights, `startNewMesocycle()` |
| `MuscleSummary.gs` | Summary pivot, roles from the Exercise Map, `refreshSummarySafe()` |
| `ExerciseLibraryUpper.gs`, `ExerciseLibraryLower.gs` | Data only: the exercise library rows (Exercise, Primary, Secondary, Tertiary) |
| `ExerciseLibrary.gs` | `LIBRARY_MUSCLES`, `planLibraryMerge()` (pure), `loadExerciseLibrary()` |
| `ExerciseMapGuard.gs` | `duplicateExercises()`, `muscleTypos()` (pure); `setupMapGuard()` (validation + red tint), `setupMuscleList()` / `refreshMuscleList()` (Muscle Group dropdown), `reportMapProblems()` |
| `Cardio.gs` | Optional cardio: `isCardioRow()`, `planCardioRows()`, `mergeCardioRows()` (pure); Program H:N reader / writer, headers, validation, cardio number formats |
| `Guide.gs`, `Reset.gs` | The Start Here tab text and writer; `resetForNewUser()` (menu, copy only, asks for RESET) |
| `ProgramTemplates.gs` | `PROGRAM_TEMPLATES` (superset-paired days), `loadProgramTemplate()` |
| `Trends.gs` | Trends series (pure), chart, dropdown hook |
| `SampleWeek.gs` | Sample-week loader (copy only); its data also drives the week-flow tests |
| `*Tests.gs`, `SheetBaseTests.gs`, `TestBackup.gs`, `Tests.gs` | Tests per area; `Tests.gs` collects the pure ones; `TestBackup.gs` protects your data during sheet tests |

## Notes for changing the code

- Pure logic goes above a "Sheet side" marker so Node covers it. When the real Sheet and the mock disagree, fix the mock first.
- A Log row in code is `[Date, ...Session columns, Secondary, Tertiary]`; anything reading the Log sheet directly must go
  through `logRowFromSheet` / `logRowToSheet`.
- No top-level code in one `.gs` file may read another file's globals (load order is not guaranteed): derived constants go in `Config.gs`.
- Never call `clearFormat()` on a Sessions range: on the real Sheet it also deletes the conditional-format rules in that range
  (the gray-while-default look) and did not reset a number format. Reset number formats with `setNumberFormat`; Set up workbook
  re-creates the rules. The mock reproduces this.
- Rep Range and the hidden Sessions columns are hidden, not deleted, because the gray compare, progression and override
  recalculation use them.
- Phone checklist and results: `docs/iphone-test-checklist.md`. Ideas not scheduled: `docs/aspirations.md`.
