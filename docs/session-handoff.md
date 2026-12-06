# Session handoff (written 2026-11-08, updated 2026-12-06)

Start here in a new session. Read `CLAUDE.md` first (how to run tests, push, edit). This file is the state and the gotchas.

## Where things stand
- Everything up to this commit is committed and pushed to origin/main (2026-12-06), and clasp-pushed
  to both workbooks on 2026-12-06, and Set up workbook was run on both (the user confirmed the Shaw copy).
- Tests: pure 478, mock 234; in-Sheet on the **original** workbook: part 1 = 133/133, part 2 = 84/84 (2026-12-06).

## The two workbooks
| | Original "Workout Tracker" | "Workout Tracker - Shaw Test" (the copy the user logs in) |
|---|---|---|
| Sheet ID | `1rmzgSCSz5xGKeZy-M0tlZAuM6QBVflYV5w5ObWhLLcE` | `101RE9-KIIaDa6nAVc0TEIj7ZVoZFV2FTPhUbulaEOjQ` |
| Script ID | in `.clasp.json` | `1K76Q1datip6Z6KpC8buIvbnmIkD1dP0ZXTiLs5Hll5ii2b1iQACOR4z1` |
| Push (user runs it with `!`) | `clasp push --force` | `clasp push --force -P .clasp-shaw.json` |
| Program | still the OLD Upper/Lower template (blank Start Weights) | the user's own 34-row program, Jefferson curl on Friday (their data) |
| Log / Sessions | 16 Log rows from 2026-11-03, week 1 built | 32 Log rows (week 1, 2026-11-07), week 2 built and in progress |

- `.clasp-shaw.json` is an untracked local file (never commit it). `.clasp.json` is tracked.
- Both workbooks run the code up to `d1c477f`. `afee758` (Jefferson curl moves to Tuesday in the default template) only matters
  for Workout > Load program and Reset, so neither needs a push for it.
- The Sheets connector was used read-only. Write to a user's Sheet only on an explicit request, and read it back.
- After a push: Workout > Set up workbook; for new Start Here text, clear cell A1 on that tab first. Sheet tests 1 of 2 and
  2 of 2 only on the original (they overwrite and restore Program, Log, Settings, ...).

## Built on 2026-12-06 (Rep Max rep target from the e1RM, Rec Weight visible, substitute weight; clasp-pushed, in-Sheet 133 + 84 confirmed)
- At Rep Max the weight bump is unchanged; the rep target is now `repTargetAfterBump` (Rollover.gs): Epley e1RM from the last
  weight, reps and Actual RIR, reps to failure at the new weight minus next week's Target RIR, rounded, floor Rep Min + 1, cap
  Rep Max. `nextTarget` takes next week's Target RIR as a 4th argument (`planNextWeek` passes `nextRir`; `planCarryWeights` only
  wants the weight and omits it, which gives Rep Min). 100 x 12 at RIR 1 -> 105 x 10; light lifts land on the floor.
- Tests: pure 459, mock 232 (8 new checks in EffortTests.gs; four old "reset to Rep Min" expectations in Tests.gs,
  FeedbackTests.gs and SheetBaseTests.gs now expect the new value). In-Sheet, all three changes of the day together
  (Rep Max, Rec Weight, substitute weight): 133/133 + 84/84 on the original (previous 132 + 83; +1 each from the Complete Week
  substitute check and the Rec Weight header-note check).
- Docs: both READMEs, CLAUDE.md settled decisions, aspirations (new "New program built from logged / archived e1RM").
- Rec Weight is visible again (Config.gs `SESSION_HIDDEN_COLS` no longer lists it; `setupSessionLayout` calls `showColumns` on it
  once for workbooks where it was hidden; mock got `showColumns`). The Rec Weight edit hook works again. Same push covers it.
- **Substitute weight (new gym), built:** `Substitute.gs` (pure) counts a Log row whose Actual Weight differs from its Rec Weight
  as its effort-equivalent at the Rec Weight (per-set Epley e1RM with Actual RIR); next week stays on the Rec Weight track. Applied
  at the top of `planNextWeek`, `planDeloadWeek` and `planCarryWeights`, so progression, Short weeks, stall detection, the deload
  weight and the new-meso carry all read it. Flags: `Substitute: 90 used for 100, counted as 100 x 8 at RIR 2`; Status lists the
  exercises; "too far apart" (under 1 rep at the Rec Weight) is read as logged and says so. Log and Archive are untouched.
  Rec Weight header note (`REC_WEIGHT_NOTE`, set by `setupSessionLayout`) and a Start Here paragraph (clear Start Here A1, then
  Set up workbook, to get the new text in an existing workbook). **Behaviour change to check in real use:** Short weeks now
  reads the translated row (275 x 11 for 315 x 10 is short, weight lowered to 280). The Rec Weight edit hook still volume-matches.
- Tests after the substitute work: pure 478, mock 234, in-Sheet 133 + 84 (confirmed). New:
  SubstituteTests.gs (+19), a Complete Week check in SheetBaseTests.gs, the header-note check in SessionLayoutTests.gs, mock
  `setNote`/`getNote`. Two fixtures changed: ArchiveTests week 1 types Actual Weight with no Rec Weight (as in real week 1); the
  Shortfall "275 keeps the volume" expectation.

## Built on 2026-12-02 (usage fixes, RIR-gap rule, root README; all pushed)
- Program has no weight column any more: Day, Exercise, Sets, Rep Min, Rep Max. Set up workbook converts an old tab once
  (`migrateProgramStartWeight`, Setup.gs: D dropped, Rep Min/Max move left, cardio H:N untouched). The Shaw copy's typed
  Start Weights are dropped by that (harmless: it is past week 1). Templates lost their weights too.
- Sessions Rec Weight is hidden (still the data behind the gray Actual Weight prefill, Short weeks, cardio target minutes).
  Week 1 Actual Weight is blank; the Rec Weight edit hook only works if the column is unhidden.
- Start New Mesocycle no longer writes Program: `planCarryWeights` (Archive.gs) -> `buildSession({overrides})` prefills
  week 1. A manual rebuild of week 1 drops the carried weights (user accepted).
- Settings: editing Mesocycle length rewrites Target RIR by week (`rirLadderFor`, 3 down to 0, never rising);
  a hand-typed ladder is kept, Status warns (`ladderProblems`, hook `onProgramSetupEdit` in SettingsLayout.gs).
  New/reset workbooks seed 3,3,2,2,1,1,0 for 7 weeks.
- Muscle Summary A1 = "Week".
- Tests: pure 435, mock 231 (part 1 149, part 2 99); new `UsageFixTests.gs`. Sheet fixtures still write six-column
  rows; the harness (`writeProgram` in SheetTests.gs) drops D and builds week 1 with it as an override.
- RIR-gap rule (second commit, same day): gap = Target RIR - Actual RIR decides the rep change before pump (`rirGap`,
  `rirRepChange`, `rirFlag` in Rollover.gs; thresholds in PROGRESSION). 1 under -> reps held, 2+ under -> one fewer, no weight
  raise at Rep Max unless on target; 2+ easier -> +2. Flags `RIR: N under target...` + a Status line. Tests: EffortTests.gs;
  pure 451, mock 232; in-Sheet 132 + 83 confirmed on the original workbook 2026-12-02. Root README.md added for GitHub. Start Here text changed: clear Start Here A1, then Set up workbook.
- Open: the Rep Max weight/rep guess, and a review of hiding Rec Weight after real use (both in `docs/aspirations.md`).

## Built on 2026-11-08
- Default Upper/Lower program = the user's own (Mon lower, Tue upper, Thu lower, Fri upper; 34 rows with their Start Weights;
  Jefferson curl last on Tuesday). The cardio array is untouched.
- Program tab: the Exercise column is sized from the longest default exercise (`PROGRAM_EXERCISE_COL`, `setupProgramColumns`;
  only ever widens).
- Exercise Map: Secondary Muscles has the same warn-only dropdown as Muscle Group (Tertiary stays free text). 16 new library
  exercises (pullup, dips, Copenhagen raises, hip airplanes, B-stance hip thrust, Jefferson curl, ...). The bodyweight-only rule
  and its test are gone.
- **Short weeks** (`Shortfall.gs`, `ShortfallTests.gs`; Settings section SHORT WEEKS, rows 26-28): volume done vs volume
  programmed per Log row; under "Short: % of program" (75) it is short. Always: a `Short:` Flags note on next week's row and a
  line in Complete Week's Status. With "Short: response" = Adjust next week (default), a short lift whose average reps were also
  under Rep Min gets a lower weight (Epley e1RM from weight, reps and logged RIR, solved for Rep Min reps at next week's target
  RIR, rounded to 2.5, never raised) and Rep Target back at Rep Min. Notice only changes nothing. Program is never edited.
  README section "Progression and feedback rules" has the full description.
- "Load exercise library" merges repeated names into one row (the lowest of the user's own rows wins; library rows win their names).
- Start Here text updated (short weeks, Start Weight and Secondary dropdown wording).

## Gotchas learned
- The real Sheet **enforces the Exercise Map duplicate-name rule on script writes too**; the error ("That exercise is already in
  the Exercise Map.") appears at the next read, so the stack points at `readMapBody`. The mock does not evaluate custom-formula
  validation, so it cannot catch this. The pasted-duplicate sheet test clears the rule on column A for that write, then calls
  `setupMapGuard`.
- In-Sheet tests used to assume the default Settings (ladder 3,2,1,0, reps 8-12). `runSheetTests` now sets them itself (the backup
  puts the user's back) and the mock runner uses custom Settings (3,3,2,2,1,1,0 and 4-15) so tests stay Settings-independent.
  An unexpected error in a sheet-test run now logs the first stack lines.
- A sheet-test run restores Settings including the Status cell, so Status shows an old message afterwards. Harmless.
- A write hook in this setup restricts writes to the workspace, Documents/coding and the Obsidian vault. It blocked the plan-mode
  plan file and the Claude memory folder, which is why this handoff lives here.
- clasp 3.4.1 supports `-P <config file>` to push to a second project from the same code.

## Open work (recap 2026-12-06)
Start a session from `projects/04-workout-tracker` (the project memory loads from there), e.g. "pick up the cardio Pass 3 thresholds".

**Next on the list (decisions the user has to make first; nothing is blocked on code)**
- **Cardio Pass 2/3 thresholds** (item 5): confirm Mild = hold cardio only, streak 2 = -1 set, streak 3+ = -2 sets (still Claude's
  defaults). Pass 2 (progression) does not need them, so it can start first.
- **Set-trimming rules** (item 6): ask what the user wants for "still sore" two weeks running before changing anything.
- **Program library** (item 7): needs a design decision (how a program is stored, own workbook, Superset column).
- Smaller follow-ups from 2026-12-06: Rec Weight edit hook still volume-matches (switch to e1RM if it feels inconsistent with the
  substitute rule); new-program starting weights from logged / archived e1RM (`docs/aspirations.md`, "New program built from
  logged / archived e1RM"); optional Complete Week warning when Actual RIR was never touched (the rep target now leans on it).
  The Shaw copy's Set up workbook was run 2026-12-06 (Rec Weight shown, header note present).

**Watch in real use (verified 2026-12-06: Rep Max guess, Rec Weight visible, substitute weight)**
1. **Rep Max guess** (see "Built on 2026-12-06"): the first real Rep Max weeks; tune the Rep Min + 1 floor or rounding if it feels off.
2. **Substitute weight (new gym).** A real different-weight week, and the stricter Short weeks result (275 x 11 for 315 x 10 is
   short now; one-line revert in `planNextWeek`, `docs/aspirations.md` "Substitute weight").
3. **How the RIR-gap rule feels.** 1 under -> reps held, 2+ under -> one fewer; thresholds are single numbers in
   `PROGRESSION` (Config.gs).
4. **Short weeks.** First real use was the Shaw copy's week-2 Complete Week: ask how it behaved.

**Bigger features**
5. **Cardio progression.** Pass 2: minutes / RPE build toward the goals, tendon / soreness / deload rules for cardio.
   Pass 3: a hard Wednesday cardio session eases Thursday's leg work. Plan: `C:\Users\xc_ma\.claude\plans\let-s-look-at-the-wild-cloud.md`
   (outside the repo) and `apps-script/README.md` "Cardio".
6. **Set-trimming rules.** The user asked to review when the tracker cuts sets (e.g. "still sore" two weeks running). The
   RIR rule covered the rep side; set trimming is undecided and ties into Pass 3. Ask what they want before changing it.
7. **Library of saved programs.** Not designed yet (`docs/aspirations.md`).

**Housekeeping (when convenient)**
8. **iPhone checklist** (`docs/iphone-test-checklist.md`), plus: one Tendon tap finishes a cardio row; the new Settings rows.
9. **Original workbook:** still on the old program (the user may run "Load program: Upper/Lower 4-day" there); the 11-03 Log
   rows question was never answered.
10. **Speed:** Complete Week has never been timed; the in-Sheet tests could fit in one run again. Only if either bothers the user.

Never commit `data/`, `.claude/`, `Example_Prompt_Generated.txt`, `.clasp-shaw.json`.
