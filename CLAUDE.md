# Workout Tracker

Google Sheets workout logger written in Apps Script (`apps-script/`), bound to a Sheet with clasp.
The old Python tracker was removed in Pass 11 (it is in git history before that commit); there is no Python here.

## How to run
- Pure tests: `node gs-tests/run-node.js`
- Sheet tests on an in-memory SpreadsheetApp mock: `node gs-tests/run-sheet-tests.js`
  (add `--verbose` for script logs; `MOCK_TRACE=1` shows the cell and call stack for any
  rejected write). Its total is the in-Sheet total plus a few runner-only checks.
- Node is at `C:\Program Files\nodejs`: `export PATH="$PATH:/c/Program Files/nodejs"`.
- Push: the user runs clasp themselves with the `!` prefix (auto mode denies it from Claude); give
  them both commands, one per workbook: `clasp push --force` and `clasp push --force -P .clasp-shaw.json`.
  Then in the Sheet: Workout > Set up workbook, then
  Run sheet tests 1 of 2 and 2 of 2 (the whole suite exceeds Apps Script's 6-minute limit, and a
  killed run never restores the user's data). Report both counts before calling a pass done.
  Timing per section goes to the Executions log. `run-sheet-tests.js --part=1|2` runs one half.
- The sheet tests overwrite Program, Session, Log, Archive, Exercise Map and Settings. They first save a
  backup to a hidden "Test Backup" tab (TestBackup.gs); a normal run restores and deletes it, and the
  next run restores from it if the previous one was killed. Never run them on a workbook without that tab logic.
- Ideas not scheduled: docs/aspirations.md.
- New `.gs` file: add it to `gs-tests/gs-files.js` (shared by both runners).

## Session start
- Run `git status` and `git log -3`; say what is uncommitted before starting.
- Then read `docs/session-handoff.md`: current state, test counts, both workbooks, gotchas and the "Open work" list.
  When work changes the state, update it in the same commit. Ideas and TODOs with reasoning: `docs/aspirations.md`.
- Commit each finished, verified pass. Do not push unless asked.

## Working style
The user trains with this tracker for real and wants control over behaviour changes and their data.
- One pass or fix at a time; run the tests and report the counts before moving on. A pass is done only once the user
  reports the in-Sheet counts (sheet tests 1 of 2 and 2 of 2 on the original workbook).
- Avoid refactoring or restructuring existing code; if a change needs it, explain the trade-off and ask first.
- On rule changes (progression, set trimming, cardio), present the current rules and a proposal and let the user choose.
- Google Sheets connector: read-only unless the user explicitly asks for a write; read back every write. API writes do
  not fire the onEdit trigger.
- Cardio Pass 2/3 design (approved 2026-11-06) lives outside the repo: `C:\Users\xc_ma\.claude\plans\let-s-look-at-the-wild-cloud.md`.
  Its Pass 3 thresholds (Mild = hold cardio only; streak 2 = -1 set, 3+ = -2 sets) are Claude's defaults, not yet
  confirmed by the user. Source program: `data/raw/4-Day Upper-Lower Hypertrophy with Cardio Plan.md`.

## Settled decisions
Chosen by the user; don't re-propose the rejected option unless they reopen it.
- Weight: minimum bump stays 2.5 lb. At Rep Max the weight goes up and the rep target comes from the e1RM at next week's
  Target RIR, floor Rep Min + 1, cap Rep Max (2026-12-06; `repTargetAfterBump`, Rollover.gs). Not a reset to Rep Min.
- Substitute weight (2026-12-06): a lift at another weight than its Rec Weight is counted as the e1RM-with-RIR equivalent at the
  Rec Weight (`Substitute.gs`), not by volume; next week stays on the Rec Weight track and Flags say how it was counted. Volume
  is for the dashboard/analysis side. Rec Weight edit (rebase) is the one rule still volume-matched.
- Effort drives reps: the Target vs Actual RIR gap rule (2026-12-02). Pump/tendon/connection are secondary; tendon "bad"
  still overrides for safety.
- Week 1 weight is typed in Actual Weight; Program has no weight column.
- Sessions Rec Weight is visible again (hidden 2026-12-02, unhidden 2026-12-06 after real use; Set up workbook shows it once).
  Week/Day/Rep Range/Rep Target stay hidden.
- New mesocycle carries each lift's next weight into week 1 (not a blank week 1); a manual week-1 rebuild drops them.
- Untouched Actual RIR logs as the Target RIR. Week/Day/Rep Range/Rep Target stay hidden columns; only Exercise is frozen.
- Mesocycle length counts working weeks; a mid-meso deload uses no ladder step and no week (option B, Pass 11).
- Archive: one chart-ready long tab, no Est. 1RM column. Hidden "Test Backup" tab for sheet tests.
- Library/program: equipment-first names; spine groups last; one Secondary per row, multi-entry Tertiary kept;
  Upper/Lower 4-day built as superset pairs with no Superset column; a saved-programs library is deferred.
- Cardio: no cardio Log tab for now. Wed->Thu interference uses "prior session" = the last lift session before the
  cardio day that trained the muscle.

## Editing .gs files
- Write multi-line edit scripts with the Write tool into the scratchpad, never as
  `node -e` or heredocs: quoting and `\n` get mangled. Scripts must treat CRLF and LF
  alike (files are mixed).
- No top-level code in one `.gs` file that reads another file's globals: Apps Script does
  not guarantee load order. Derived constants go in `Config.gs`.
- Keep pure logic above a "Sheet side" marker so `run-node.js` covers it.

## Mock fidelity
- If the in-Sheet result differs from the mock, change the mock to reproduce it before
  fixing the code. Known gaps: no chart rendering, no protection enforcement, no onEdit
  triggers, conditional formats and custom-formula data validation (the Exercise Map duplicate guard) are stored but not evaluated.

## Docs
- `apps-script/README.md` was rewritten in Pass 11 and describes the current behaviour. Update the
  matching section in the same commit as any change to a rule, a menu item, a tab or the test tooling.

## File editing discipline
- Read a file once before a sequence of edits. Plan all changes mentally, 
  then run them. Do not re-read the same file between edits in the same task.

## Clarifying questions
- Use the AskUserQuestion tool only for true binary choices. If the answer
  is likely "make it configurable" or involves a third option, ask in plain 
  text and default to the more flexible implementation.

## Context hygiene for large projects
- When writing files >300 lines, prefer multiple smaller files over one 
  monolithic file. Monolithic files re-read repeatedly are the primary 
  driver of context exhaustion in long sessions.
