/**
 * Config.gs — constants only. No exercise or muscle-group names live in code;
 * those come from the "Exercise Map" tab.
 */

var TABS = {
  GUIDE: 'Start Here',
  SETTINGS: 'Settings',
  PROGRAM: 'Program',
  MAP: 'Exercise Map',
  SESSION: 'Sessions',
  LOG: 'Log',
  ARCHIVE: 'Archive',
  SUMMARY: 'Muscle Summary',
  TRENDS: 'Trends'
};

// No weight column: week 1 weights are typed in Sessions > Actual Weight; later weeks come from the Log.
// A workbook still on the old six columns (Start Weight in D) is converted by Set up workbook (migrateProgramStartWeight).
var PROGRAM_HEADERS = ['Day', 'Exercise', 'Sets', 'Rep Min', 'Rep Max'];
var LEGACY_PROGRAM_HEADERS = ['Day', 'Exercise', 'Sets', 'Start Weight', 'Rep Min', 'Rep Max'];
// Program Exercise column (B): sized from the longest exercise name in the default program (ProgramTemplates.gs):
// characters x pxPerChar + padding. Set up workbook only ever widens it.
var PROGRAM_EXERCISE_COL = { col: 2, pxPerChar: 7, padding: 16 };

// Cardio (Cardio.gs): an optional block on the Program tab, columns H:N (G stays blank), one row per cardio session.
// Whole minutes and whole RPE. Goal Min / Goal RPE are where progression stops; blank = hold. The block stays at H even
// though the lifting plan is A:E now (F and G blank), so a cardio block already on a Program tab does not move.
var CARDIO_PROGRAM_COL = 8;
var CARDIO_PROGRAM_HEADERS = ['Day', 'Activity', 'Min', 'RPE', 'Goal Min', 'Goal RPE', 'Description'];
var CARDIO = {
  muscle: 'Cardio',   // goes in a Sessions row's Muscle Group cell: that is what marks the row as cardio
  activities: ['Stairclimber', 'Incline walk', 'Walk', 'Hike', 'Bike', 'Row', 'Run'],
  minFormat: '0" min"',      // Sessions cells that hold minutes (Rec Weight, Actual Weight)
  rpeFormat: '"RPE "0',      // Sessions cells that hold RPE (Target RIR, Actual RIR)
  maxMinutes: 600,
  maxRpe: 10
};
// Settings > CARDIO (one row each, see SETTINGS_ROWS): default and allowed range. A blank or out-of-range cell uses the default.
var CARDIO_SETTINGS = {
  CARDIO_EVERY_WEEKS: { def: 2, min: 1, max: 8, key: 'everyWeeks' },
  CARDIO_STEP_MIN: { def: 2, min: 0, max: 30, key: 'stepMin' },
  CARDIO_STEP_RPE: { def: 1, min: 0, max: 3, key: 'stepRpe' },
  CARDIO_DELOAD_PCT: { def: 70, min: 30, max: 100, key: 'deloadPct' }
};
// Muscle Group = primary muscle. Secondary/Tertiary are optional comma lists (counted when Settings says so).
var MAP_HEADERS = ['Exercise', 'Muscle Group', 'Secondary Muscles', 'Tertiary Muscles'];
// Exercise Map rows 2..MAP_LAST_ROW are the lookup range (Program dropdown, duplicate guard). Add exercises below the last one.
var MAP_LAST_ROW = 1000;
var MAP_DUPLICATE_COLOR = '#f4c7c3';
// Exercise Map column F lists every muscle group in use (script-written); it feeds the Muscle Group dropdown in column B.
var MAP_MUSCLE_LIST = { col: 6, rows: 100, header: 'Muscle groups (auto)', width: 170 };
// A muscle name used by this few exercises that is within `distance` edits of one used by `common`+ exercises is probably a typo.
var MUSCLE_TYPO = { rareUses: 1, commonUses: 3, distance: 2, minLength: 4 };

// 1-based column index of each Session column. Header order is derived from this.
var SESSION_COLS = {
  WEEK: 1, DAY: 2, EXERCISE: 3, MUSCLE: 4, SETS: 5, REC_WEIGHT: 6, REP_RANGE: 7,
  REP_TARGET: 8, RIR: 9, SORENESS: 10, S1: 11, S2: 12, S3: 13, S4: 14, S5: 15,
  ACTUAL_RIR: 16, ACTUAL_WEIGHT: 17, PUMP: 18, TENDON: 19, CONNECTION: 20, NOTES: 21, FLAGS: 22
};
var SESSION_HEADERS = [
  'Week', 'Day', 'Exercise', 'Muscle Group', 'Sets', 'Rec Weight', 'Rep Range',
  'Rep Target', 'Target RIR', 'Soreness', 'S1', 'S2', 'S3', 'S4', 'S5',
  'Actual RIR', 'Actual Weight', 'Pump', 'Tendon', 'Connection', 'Notes', 'Flags'
];
// Cells the user fills while training; a rebuild asks before wiping these.
var SESSION_ENTRY_COLS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
// Rep cells; an exercise counts as completed once any of these has a number.
var SESSION_REP_COLS = [11, 12, 13, 14, 15];
// Script-managed (warning-protected) columns.
var SESSION_PROTECTED_COLS = [1, 2, 3, 4, 5, 7, 9, 22];
// Row tints on Sessions: each day (in order of first appearance) gets the next colour, so a day reads as one table.
var SESSION_DAY_COLORS = ['#e8f0fe', '#fef7e0'];
var SESSION_BLANK_COLOR = '#ffffff';
// Sessions layout (SessionLayout.gs): columns frozen on the left (through Exercise), their widths (narrow, so the entry
// cells keep room on a phone), and the gray of an Actual RIR / Actual Weight that still equals its recommendation.
// Sheets can only freeze from the left, so Week and Day are hidden (still in the data) and Exercise is the one column in view.
// Rep Range and Rep Target are hidden too: the prefilled sets show the target, and the gray look compares against it.
// Rec Weight stays visible (hidden 2026-12-02, shown again 2026-12-06): the recommendation stays on the row once Actual Weight
// is typed over, and it is blank in week 1, where you type Actual Weight.
var SESSION_FROZEN_COLS = SESSION_COLS.EXERCISE;
var SESSION_FROZEN_WIDTHS = [[SESSION_COLS.EXERCISE, 150]];
var SESSION_HIDDEN_COLS = [SESSION_COLS.WEEK, SESSION_COLS.DAY, SESSION_COLS.REP_RANGE, SESSION_COLS.REP_TARGET];
// Note on the Rec Weight header (setupSessionLayout): what to do when the recommended weight is not available.
var REC_WEIGHT_NOTE = 'The weight the plan recommends. Cannot get it in this gym? Type the weight you used in Actual Weight: '
  + 'Complete Week counts it as the equivalent of this weight (from your reps and Actual RIR; next week\'s Flags say how) '
  + 'and the plan stays on this track. Moved to a new gym for good? Type a new weight here instead: '
  + 'the Rep Target is recalculated to match last week\'s volume and the plan continues from it.';
// An exercise is done once all of these are filled in (Pump, Tendon, Connection).
var SESSION_RATING_COLS = [SESSION_COLS.PUMP, SESSION_COLS.TENDON, SESSION_COLS.CONNECTION];
var ACTUAL_DEFAULT_COLOR = '#9aa0a6';

// Log and Archive split the muscle into three columns; Sessions keeps the single primary "Muscle Group" column.
var MUSCLE_HEADERS = ['Primary Muscle', 'Secondary Muscles', 'Tertiary Muscles'];

// Log tab as it sits on the sheet: Date, then the Session columns with Muscle Group replaced by the three muscle columns.
var LOG_HEADERS = ['Date'].concat(
  SESSION_HEADERS.slice(0, SESSION_COLS.MUSCLE - 1), MUSCLE_HEADERS, SESSION_HEADERS.slice(SESSION_COLS.MUSCLE));
// In code a Log row is [Date, ...Session columns, Secondary, Tertiary] so r[SESSION_COLS.X] keeps working;
// LogLayout.gs converts to and from the sheet layout. These are the 0-based indexes of the two extra cells.
var LOG_ROW = { SECONDARY: SESSION_HEADERS.length + 1, TERTIARY: SESSION_HEADERS.length + 2 };

// Archive tab (Archive.gs): chart-ready long format, one row per exercise per day per week, across mesocycles.
var ARCHIVE_COLS = {
  MESO: 1, MESO_WEEK: 2, OVERALL_WEEK: 3, DATE: 4, WEEK_TYPE: 5, DAY: 6, EXERCISE: 7, MUSCLE: 8,
  SECONDARY: 9, TERTIARY: 10,
  SETS_DONE: 11, WEIGHT: 12, AVG_REPS: 13, VOLUME: 14, TARGET_RIR: 15, ACTUAL_RIR: 16,
  SORENESS: 17, PUMP: 18, TENDON: 19, CONNECTION: 20, FLAGS: 21
};
var ARCHIVE_HEADERS = [
  'Mesocycle', 'Meso Week', 'Overall Week', 'Date', 'Week Type', 'Day', 'Exercise'
].concat(MUSCLE_HEADERS, [
  'Sets Done', 'Weight', 'Avg Reps', 'Volume', 'Target RIR', 'Actual RIR',
  'Soreness', 'Pump', 'Tendon', 'Connection', 'Flags'
]);
var ARCHIVE_WEEK_TYPES = { working: 'Working', deload: 'Deload' };

// Settings tab (SettingsLayout.gs): label in column A, value in column B, three sections.
// To move a setting, change its row here; the code only ever uses these names.
var SETTINGS_ROWS = {
  // Actions: where you are, what happened, and one dropdown that runs an action
  WEEK: 2, STATUS: 3, ACTION: 4,
  // Program setup: set once per mesocycle
  MESO_NAME: 7, MESO_WEEKS: 8, RIR_LADDER: 9, REP_MIN: 10, REP_MAX: 11,
  // Preferences: persistent options
  DELOAD_AT_END: 14, INCL_SECONDARY: 15, INCL_TERTIARY: 16, SECONDARY_WEIGHT: 17, TERTIARY_WEIGHT: 18,
  // Cardio: how fast cardio builds (CARDIO_SETTINGS has the defaults)
  CARDIO_EVERY_WEEKS: 21, CARDIO_STEP_MIN: 22, CARDIO_STEP_RPE: 23, CARDIO_DELOAD_PCT: 24,
  // Short weeks: what counts as far under the program and what to do about it (SHORTFALL has the defaults)
  SHORT_PCT: 27, SHORT_RESPONSE: 28
};
// Section title rows (first row) and the last row of each table.
var SETTINGS_SECTIONS = [
  { row: 1, last: 4, title: 'ACTIONS', hint: 'Pick an action to run it' },
  { row: 6, last: 11, title: 'PROGRAM SETUP', hint: 'Set once per mesocycle' },
  { row: 13, last: 18, title: 'PREFERENCES', hint: 'Change any time' },
  { row: 20, last: 24, title: 'CARDIO', hint: 'How fast cardio builds' },
  { row: 26, last: 28, title: 'SHORT WEEKS', hint: 'A lift far under the program' }
];
var SETTINGS_LABELS = {
  WEEK: 'Current week', STATUS: 'Status', ACTION: 'Action',
  MESO_NAME: 'Mesocycle name', MESO_WEEKS: 'Mesocycle length (working weeks)', RIR_LADDER: 'Target RIR by week',
  REP_MIN: 'Default rep min', REP_MAX: 'Default rep max',
  DELOAD_AT_END: 'Deload after last week', INCL_SECONDARY: 'Count secondary muscles',
  INCL_TERTIARY: 'Count tertiary muscles', SECONDARY_WEIGHT: 'Secondary credit per set', TERTIARY_WEIGHT: 'Tertiary credit per set',
  CARDIO_EVERY_WEEKS: 'Cardio: weeks per step', CARDIO_STEP_MIN: 'Cardio: minutes per step',
  CARDIO_STEP_RPE: 'Cardio: RPE per step', CARDIO_DELOAD_PCT: 'Cardio: deload minutes %',
  SHORT_PCT: 'Short: % of program', SHORT_RESPONSE: 'Short: response'
};
// Entries of the Settings > Action dropdown. The cell goes back to NONE as soon as an action starts.
var SETTINGS_ACTIONS = {
  NONE: 'Choose action', BUILD: 'Build Session', WEEK: 'Complete Week', CLEAR: 'Clear Session',
  DELOAD: 'Deload this week', SUMMARY: 'Refresh Muscle Summary', NEW_MESO: 'Start New Mesocycle'
};
// How long a second Action pick waits for the script lock before it gives up with "Busy, try again" (ms).
var ACTION_LOCK_WAIT_MS = 5000;
var ACTION_BUSY_STATUS = 'Busy, try again';
// Row of each persistent value in older layouts; setup moves them to SETTINGS_ROWS once.
// Pre-Pass-8: one list with header "Setting". Pass 8: three tables with a checkbox per action.
var LEGACY_SETTINGS_ROWS = {
  WEEK: 2, MESO_WEEKS: 3, RIR_LADDER: 4, REP_MIN: 5, REP_MAX: 6, DELOAD_AT_END: 12, MESO_NAME: 14,
  INCL_SECONDARY: 16, INCL_TERTIARY: 17, SECONDARY_WEIGHT: 18, TERTIARY_WEIGHT: 19
};
var PASS8_SETTINGS_ROWS = {
  WEEK: 2, MESO_NAME: 13, MESO_WEEKS: 14, RIR_LADDER: 15, REP_MIN: 16, REP_MAX: 17,
  DELOAD_AT_END: 20, INCL_SECONDARY: 21, INCL_TERTIARY: 22, SECONDARY_WEIGHT: 23, TERTIARY_WEIGHT: 24
};

// Rollover rules (Rollover.gs). "Reps" for an exercise = average over the sets entered, rounded.
// Double progression: reps climb toward the row's Rep Max first; reaching it raises the weight and sets reps from the e1RM (repTargetAfterBump, at least Rep Min + 1).
var PROGRESSION = {
  increasePct: 0.05,   // weight bump when it is time to go up
  weightStep: 2.5,     // bumps round to the nearest step (lb)
  minBump: 2.5,        // never bump by less than this, even if 5% rounds to zero
  // Effort first (rirGap in Rollover.gs): gap = Target RIR - Actual RIR of last week's row; positive = harder than planned.
  // The gap decides whether reps go up, hold or come down; pump only adds its extra rep when the RIR was on target.
  rirHoldGap: 1,       // gap >= this: no rep push (target = reps done) and no weight increase at Rep Max
  rirEaseGap: 2,       // gap >= this: target = reps done - rirEaseReps (never under Rep Min)
  rirEaseReps: 1,
  rirEasyGap: 2,       // Actual RIR this many or more ABOVE target: at least +rirEasyBump reps
  rirEasyBump: 2
};

// Feedback rules (Feedback.gs). Rating strings must match OPTIONS below (compared case-insensitively).
// A blank rating counts as the neutral one: mid pump, neutral tendon, no connection flag, no soreness.
var FEEDBACK = {
  pumpRepBump: { great: 1, mid: 1, none: 2 },  // next-week rep target = reps performed + this
  tendonBad: 'bad',                            // -> maintenance: hold weight, drop sets, no rep push
  maintenanceSetDrop: 1,
  connectionMiss: 'not at all',                // 1 week -> technique check, swapAfterWeeks in a row -> swap
  swapAfterWeeks: 2,
  stillSore: 'still sore',                     // Session target RIR gets this much easier
  sorenessRirStep: 1,
  underRecoveredWeeks: 2,                      // still sore this many weeks in a row -> trim-a-set flag
  flags: {
    maintain: 'Maintenance (tendon): weight held, one set fewer, no rep push',
    technique: 'Technique check: no muscle connection last week',
    swap: 'Swap suggested: no muscle connection 2 weeks in a row',
    recovery: 'Under-recovered: still sore 2 weeks in a row, consider trimming a set',
    effortPrefix: 'RIR:',  // + ' N under target last week, reps held' / ', one rep fewer' (rirFlag, Rollover.gs)
    substitutePrefix: 'Substitute:'   // + ' 90 used for 100, counted as 100 x 8 at RIR 2' (substituteEquivalent, Substitute.gs)
  }
};

// Short weeks (Shortfall.gs): an exercise (a substituted weight first counted at its Rec Weight, Substitute.gs) is "short" when the volume done (weight x reps entered) is under pct % of the volume
// programmed (Rec Weight x Rep Target x Sets). A notice is always given. With the "adjust" response, a short exercise whose average
// reps were also under its Rep Min gets a lower weight next week: the Epley one-rep-max estimate (e1rm = w x (1 + reps / 30)) of what
// was done, solved for the weight at which Rep Min reps lands on next week's target RIR. The Program tab is never edited.
var SHORTFALL = {
  pct: { def: 75, min: 10, max: 100 },
  responses: { adjust: 'Adjust next week', notice: 'Notice only' },
  e1rmDivisor: 30,
  flagPrefix: 'Short:'
};

// Deload rules (Deload.gs). A deload week = half the Program sets, weight held, easy effort.
// Recommended when enough exercises stall; also appended after the last mesocycle week (Settings toggle).
var DELOAD = {
  stallWeeks: 3,       // an exercise is stalled after this many logged weeks with no weight or rep gain
  stallShare: 0.5,     // deload recommended when this share of logged exercises is stalled...
  minStalled: 2,       // ...and at least this many
  rir: 4,              // Target RIR for a deload week
  deloadPrefix: 'Deload',
  stalledPrefix: 'Stalled',
  flags: {
    deload: 'Deload week: half sets, weight held, easy effort'
  }
};

var DEFAULTS = {
  week: 1,
  mesoWeeks: 7,   // working weeks; the deload week comes after (week 8)
  rirLadder: [3, 2, 1, 0],   // fallback when the Settings ladder cell is unreadable
  rirTop: 3,                 // rirLadderFor(): first week's Target RIR...
  rirBottom: 0,              // ...and the last week's; the weeks between step down evenly, never up
  repMin: 8,
  repMax: 12,
  sets: 3
};

var OPTIONS = {
  soreness: ['none', 'mild', 'still sore'],
  pump: ['great', 'mid', 'none'],
  tendon: ['bad', 'neutral', 'good'],
  connection: ['great', 'good', 'not at all']
};

var UNKNOWN_MUSCLE = '?? not in Exercise Map';

// Muscle Summary + Trends (MuscleSummary.gs, Trends.gs). Sets = sets actually done (S1-S5 reps entered).
var SUMMARY = {
  secondaryWeight: 0.5,    // default share of a set credited to a secondary muscle (Settings > Preferences overrides)
  tertiaryWeight: 0.25,    // same for tertiary
  headerLabel: 'Week',                          // A1: row 1 holds the week numbers, column A the muscle groups
  mesoRowLabel: 'Mesocycle',
  totalLabel: 'Total',
  deloadSuffix: ' · Deload',
  weekPrefix: 'W',                              // chart axis label: W1, W2, ...
  musclePrefix: 'Muscle: ',                     // Trends item dropdown entries
  exercisePrefix: 'Exercise: ',
  metrics: ['Sets', 'Volume', 'Top weight', 'Avg reps'],
  muscleMetrics: ['Sets', 'Volume']             // weight and reps only make sense per exercise
};

// Trends tab cells (1-based). Chart data and the item list sit to the right of the chart.
var TRENDS_LAYOUT = {
  ITEM_ROW: 1, METRIC_ROW: 2, NOTE_ROW: 3, VALUE_COL: 2, CHART_ROW: 5,
  DATA_COL: 10, ITEMS_COL: 13
};

// Fallback Program written by Set up workbook when Program has no exercises and the Exercise Map lacks the first program
// template's exercises (ProgramTemplates.gs): the Exercise Map rows, in map order, split evenly across these days.
// Rep range stays blank (Settings defaults apply). Edit the Program tab, not this.
// A brand-new Exercise Map tab is filled from the exercise library (ExerciseLibrary.gs); edit the tab, not the library.
var SEED_PROGRAM = { days: ['Mon', 'Wed', 'Fri'], sets: 3 };
