# Aspirations

Things that would be nice but are not needed now. Not scheduled; pick one up when it starts to hurt.

## Measure Complete Week speed
Pass 11 item 3. Complete Week was never timed after Pass 9. It prints `completeWeek total ...` and
`refreshAllSummaries total ...` lines (stage times) to Extensions > Apps Script > Executions; the user
skipped the measurement on 2026-11-01 because nothing felt slow on the phone. If it ever does:
read those lines first. Only if the "summary + chart" stage dominates, suspect `drawTrendChart`
(Trends.gs) deleting and recreating the chart, and update the existing chart in place instead.
Cheaper first step: Complete Week reads the Log about 5 times (`readLogRows`); pass the rows along.

## Faster in-Sheet tests
The full suite is about 8,000 Sheets calls and passes Apps Script's 6-minute limit, so it runs as two
menu items (1 of 2, 2 of 2). Per-section seconds are logged to the Executions log. The heaviest
sections are Deload (about 2,000 calls) and Muscle Summary (about 1,500). Trimming repeated
Complete Week loops there would let it fit in one run again.

## Program library (saved and alternate programs)
Raised in Pass 12. `PROGRAM_TEMPLATES` (ProgramTemplates.gs) holds one built-in program in code. A real library of old and
potential programs (save the current Program under a name, switch between them, share them) probably belongs in its own
workbook rather than as tabs here. Not designed yet: decide how a program is stored (rows plus Settings like rep ladder and
mesocycle length?), how it is loaded into this workbook, and whether a Superset column is worth adding then.

## New program built from logged / archived e1RM (raised 2026-12-06)
When a new program is built (a new mesocycle with different exercises, or one loaded from the library below), use the e1RM
already in the Log and Archive to suggest starting weights, instead of typing week 1 by hand. Per exercise: take its latest
working Log/Archive row, e1RM = weight x (1 + (reps + Actual RIR) / 30) (the same Epley as `estimatedOneRepMax`,
Shortfall.gs), then the week 1 weight for the new rep range at week 1's Target RIR, rounded to 2.5 (the reverse of
`repTargetAfterBump`, Rollover.gs). An exercise never logged stays blank. Decide first: the best of the last few weeks or the
latest week, what a new rep range or a swapped exercise does, and whether it only prefills Actual Weight (like the carried
weights of Start New Mesocycle, `planCarryWeights`) or also shows the e1RM. No Est. 1RM column in Archive is needed (that
stays a settled decision): compute it from the rows. The e1RM is only as honest as Actual RIR, which defaults to the Target.

## Rep Max reached: next weight / reps guess (DONE 2026-12-06)
Built as option A: the weight bump is unchanged (+5%, at least 2.5 lb) and the rep target comes from the e1RM at next week's
Target RIR, floor Rep Min + 1, cap Rep Max (`repTargetAfterBump`, Rollover.gs; tests in EffortTests.gs; README
"Progression and feedback rules"). Example: 100 lb x 12 at RIR 1 -> 105 lb x 10 (was 105 x 8, about RIR 3). On a light lift
(15 lb -> 17.5 lb is +17%) the e1RM says fewer reps, so the Rep Min + 1 floor decides. Not compared on real Log rows beforehand
(the Log is in the Sheet, no export here): watch the first real Rep Max weeks, and tune the floor or the rounding if it feels
off. Interacts with the RIR-driven rule below.

## Actual RIR as the main driver of rep changes (discussion, raised 2026-12-02)
User wants Actual RIR vs Target RIR to decide whether reps go up or down; pump / tendon / connection become secondary.
Current rules (`nextTarget` Rollover.gs, Feedback.gs, Shortfall.gs; "reps" = average of the sets entered):
tendon "bad" -> weight and reps held, one set fewer; skipped -> repeat; reps >= Rep Max -> weight +5%, reps to Rep Min;
otherwise weight held and rep target = reps + 1 (+2 after a "none" pump), clamped to the range; short week (volume
< 75% and reps < Rep Min) -> weight lowered via Epley (the only place Actual RIR is used); still sore -> that session's
Target RIR +1; connection -> flags only. Actual RIR never drives rep progression today.
BUILT 2026-12-02 as proposed (user approved; `rirGap` / `rirRepChange` in Rollover.gs, EffortTests.gs, README "Effort first").
Proposal as built: gap = Target RIR - Actual RIR (positive = harder than planned).
gap <= 0 -> progress as now (+1, or +2 when Actual RIR >= Target + 2); gap = 1 -> hold (next target = reps done, no
bump; the lower ladder RIR next week already makes it harder); gap >= 2 -> reps -1 (floor Rep Min; under Rep Min the
short-week weight drop applies). The Rep Max weight jump only when gap <= 0. Pump only adds its extra rep when RIR was on
target. Tendon "bad" still overrides everything.

## Revisit: hiding Rec Weight on Sessions (raised 2026-12-02, after some real use)
Rec Weight was hidden on 2026-12-02 (Actual Weight shows the recommendation, prefilled and gray). Revisit once the user has
trained with it for a while and gathered feedback. The concern: as a lifter you may want to see what you are supposed to
lift so the Rep Target makes sense, and only change Actual Weight when the machine or the plates did not allow it. Once
Actual Weight is typed over, the recommendation is no longer visible anywhere on the row.
Questions for the review:
- Unhide Rec Weight (one line: drop it from `SESSION_HIDDEN_COLS`, Config.gs), or keep it hidden and show the
  recommendation another way (e.g. a note or the Flags text when Actual Weight differs)?
- Week 1 has no recommendation, so a visible Rec Weight would be blank there; is that confusing?
- Next-week planning should use the actual reps and the actual weight and judge how far off the recommendation they were.
  Today: progression uses Actual Weight + reps + the RIR gap; Short weeks compares volume done with volume programmed
  (Rec Weight x Rep Target x Sets). Check whether an explicit "weight changed from the recommendation" signal is wanted
  (e.g. a lighter machine: volume-match the Rep Target, as the Rec Weight edit hook does).
