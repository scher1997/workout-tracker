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

## Rep Max reached: a better next weight / reps guess (TODO, raised 2026-12-02)
Today (`nextTarget`, Rollover.gs): when the average reps reach Rep Max the weight goes up 5% (at least 2.5 lb, rounded to
2.5) and the rep target resets to Rep Min. That is what was asked for originally, but in use the intensity drops sharply
(e.g. 12 reps -> 8 reps at +2.5 lb is far easier). Find a better guess. Idea to evaluate: estimate e1RM from the top week
(Epley, `e1rm = w x (1 + (reps + Actual RIR) / 30)`, as `reducedWeight` in Shortfall.gs does), then pick the new weight for
a mid-range rep target (or Rep Min + 2) at next week's target RIR, rounded to 2.5 and never below weight + minBump.
Compare both rules on a few real Log rows before choosing. Interacts with the RIR-driven rule below.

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
