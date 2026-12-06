# Workout Tracker

A hypertrophy training log that lives in a single Google Sheet and is built to be used from a phone at the gym.
You write your program once. Each week a script builds the week's sessions, you fill in what you actually did, and
**Complete Week** logs it and plans the next week: weights, rep targets and effort (RIR) adjust automatically from
how the week went.

Everything is Google Apps Script bound to the Sheet (`apps-script/`), developed locally and pushed with
[clasp](https://github.com/google/clasp). It has no server and no database; the Sheet is the app.

## What it does

- **Plans each week from a program.** The Program tab lists day, exercise, sets and rep range. Sessions are built per day,
  with sets, Actual RIR and Actual Weight prefilled in gray so you only type over what differed.
- **Progresses automatically.** Double progression (reps first, then weight), driven first by **effort**: how your
  Actual RIR compared with the week's Target RIR. Secondary ratings (pump, tendon, connection, soreness) adjust it.
- **Periodises a mesocycle.** Target RIR steps down week by week (the ladder fills itself from the mesocycle length),
  with a deload week at the end and stall detection that recommends an earlier deload.
- **Keeps history.** A Log of every completed exercise, an Archive across mesocycles, a Muscle Summary of weekly sets per
  muscle group (primary, secondary and tertiary muscles get partial credit) and a Trends chart.
- **Works on a phone.** The Sheets app has no script menus, so every action (Build Session, Complete Week, Deload, Start
  New Mesocycle, ...) runs from a dropdown on the Settings tab. Number cells bring up the number pad, and the Sessions
  layout keeps one frozen column.
- **Optional cardio.** Cardio sessions sit inside their training day; done means a single rating.
- **Ships with a 225-exercise library** and a ready-made 4-day upper/lower program.

## A training week

1. **Week 1 of a program:** Actual Weight is blank, so type the weight you use. After that it comes prefilled from the
   Log.
2. **During each exercise:** type the reps you actually did. If a set was closer to failure than the Target RIR (for
   example you could not reach the target reps), lower **Actual RIR**. Then rate **Pump**, **Tendon** and
   **Connection**; with all three filled in, the exercise is done.
3. **End of the week:** pick **Complete Week**. It logs everything, builds next week and writes a Status summary
   (weights raised, reps held, anything that fell short).

## How next week is decided

"Reps" means the average over the sets you entered. **Gap = Target RIR - Actual RIR**: positive means harder than
planned.

| Gap | Next week's rep target | Reached Rep Max? |
|---|---|---|
| 2 or more (much harder) | reps done - 1 (not below Rep Min) | weight held |
| 1 (a bit harder) | reps done (next week's lower RIR already asks for more) | weight held |
| 0 or -1 (on target) | reps done + 1 (+2 after a "none" pump) | weight +5% (min 2.5 lb), reps from the e1RM (below) |
| -2 or less (much easier) | reps done + 2 | weight +5% (min 2.5 lb), reps from the e1RM (below) |

**After a weight increase** the rep target is not a reset to Rep Min. It is the number of reps that should leave next
week's Target RIR in the tank at the new weight, estimated from last week's weight, reps and Actual RIR (Epley e1RM).
It is never below Rep Min + 1 and never above Rep Max. Example: 100 lb x 12 at RIR 1 becomes 105 lb x 10 when next week's
Target RIR is 1. This is why you should update Actual RIR: the estimate is only as good as the number you log.

Then the secondary signals apply:
- **Tendon "bad"** overrides everything for safety: weight held, one set fewer, no rep push.
- **Soreness "still sore"** makes that session's Target RIR one step easier.
- **No muscle connection** flags a technique check, and suggests a swap if it happens twice in a row.
- **A week far under the program** can lower the weight, using an e1RM estimate.
- **A different weight than recommended** (a new gym, other equipment): type what you used in Actual Weight. It is counted as
  the effort-equivalent at the recommended weight (e1RM with your Actual RIR), so the plan stays on its own track, and next
  week's Flags say how it was counted.

The full rules, with the numbers behind them, are in [`apps-script/README.md`](apps-script/README.md#progression-and-feedback-rules).

## Repository layout

| Path | What is there |
|---|---|
| `apps-script/` | The Apps Script project: one `.gs` file per area (`Rollover.gs` progression, `Feedback.gs` ratings, `Deload.gs`, `Archive.gs`, `MuscleSummary.gs`, `Cardio.gs`, ...), the `*Tests.gs` suites, and the detailed [README](apps-script/README.md) |
| `apps-script/Config.gs` | Every tunable number and layout constant (progression steps, RIR gap thresholds, deload rules, tab and column layout) |
| `gs-tests/` | Node runners: pure-logic tests and the whole Sheet flow on an in-memory SpreadsheetApp mock |
| `docs/` | `session-handoff.md` (current state), `aspirations.md` (ideas and open TODOs), `iphone-test-checklist.md` |
| `CLAUDE.md` | Working notes for the AI assistant used to build this (how to run, test and push) |

## Setting it up

1. Install clasp and log in: `npm install -g @google/clasp`, then `clasp login`.
2. Create a Sheet-bound script: `clasp create --type sheets --title "Workout Tracker" --rootDir apps-script`. This writes
   your own `.clasp.json`. Or point the existing `.clasp.json` at your script ID.
3. Run `clasp push --force`. Only `*.gs` and `appsscript.json` are pushed (see `.claspignore`).
4. In the Sheet, run **Workout > Set up workbook** and authorize once. It creates the tabs, dropdowns, the phone trigger,
   the exercise library and a starter program. It is idempotent and migrates older layouts in place.
5. Optionally run **Workout > Load program: Upper/Lower 4-day**, then adjust the Program tab.

## Testing

```
node gs-tests/run-node.js          # pure logic
node gs-tests/run-sheet-tests.js   # full flow on a SpreadsheetApp mock (--part=1|2, --verbose)
```
In the Sheet: **Workout > Run sheet tests 1 of 2** and **2 of 2**. These back up your data to a hidden tab and restore it
afterwards. Even so, run them on a copy you don't mind losing.

## Status and roadmap

In use for real training. Open items live in [`docs/aspirations.md`](docs/aspirations.md):
- a better weight/rep guess when a lift reaches Rep Max
- cardio progression (Passes 2-3)
- a library of saved programs
