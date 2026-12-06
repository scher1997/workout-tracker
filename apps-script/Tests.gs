/**
 * Tests.gs — pure-logic tests. Run in Sheets via Workout > Run tests, or locally:
 *   node tests/run-node.js
 */

function runPureTests() {
  var results = [];
  var check = function (name, actual, expected) {
    var a = JSON.stringify(actual), x = JSON.stringify(expected);
    results.push({ name: name, pass: a === x, detail: a === x ? '' : 'expected ' + x + ' got ' + a });
  };
  var base = { week: 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 };
  var col = function (rows, c) { return rows.map(function (r) { return r[c - 1]; }); };

  // RIR ladder
  check('RIR weeks 1-4', [1, 2, 3, 4].map(function (w) { return rirForWeek([3, 2, 1, 0], w); }), [3, 2, 1, 0]);
  check('RIR clamps past ladder', rirForWeek([3, 2, 1, 0], 7), 0);
  check('ladder parses text', parseRirLadder('3, 2 ,1;0'), [3, 2, 1, 0]);
  check('ladder bad text -> default', parseRirLadder('abc'), [3, 2, 1, 0]);

  // Lookup uses invented names: nothing is hard-coded in the script
  var lookup = buildMuscleLookup([['Zork Curl', 'Zorceps'], [' wibble  press ', 'Wibbles'], ['', 'x']]);
  var plan = planSessionRows([
    [' Mon ', 'zork curl', 3, '', ''],
    ['Mon', 'Wibble Press', '4', 6, 10],
    ['', '', '', '', ''],            // spacer row
    ['Tue', 'Mystery Lift', '', 12, 8]
  ], lookup, base);
  check('rows built, blank skipped', plan.rows.length, 3);
  check('muscle from map, case/space-insensitive', col(plan.rows, SESSION_COLS.MUSCLE), ['Zorceps', 'Wibbles', UNKNOWN_MUSCLE]);
  check('day trimmed', plan.rows[0][SESSION_COLS.DAY - 1], 'Mon');
  check('default rep range', plan.rows[0][SESSION_COLS.REP_RANGE - 1], '8–12');
  check('custom rep range', plan.rows[1][SESSION_COLS.REP_RANGE - 1], '6–10');
  check('rep target = rep min', col(plan.rows, SESSION_COLS.REP_TARGET), [8, 6, 8]);
  check('no weight column on Program: Rec Weight blank until a plan sets one', col(plan.rows, SESSION_COLS.REC_WEIGHT), ['', '', '']);
  check('sets parsed, blank -> default', col(plan.rows, SESSION_COLS.SETS), [3, 4, 3]);
  check('RIR week 1', col(plan.rows, SESSION_COLS.RIR), [3, 3, 3]);
  check('unknown flagged not dropped', plan.unknown, ['Mystery Lift']);
  check('swapped reversed rep range', plan.rows[2][SESSION_COLS.REP_RANGE - 1], '8–12');
  check('warnings for bad sets + swap', plan.warnings.length, 2);

  // Week changes RIR; same program
  var w3 = planSessionRows([['Mon', 'Zork Curl', 3, '', '']], lookup, { week: 3, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 });
  check('week 3 -> RIR 1', w3.rows[0][SESSION_COLS.RIR - 1], 1);
  check('week stamped on row', w3.rows[0][SESSION_COLS.WEEK - 1], 3);

  // Duplicates reported, kept
  var dup = planSessionRows([['Mon', 'Zork Curl', 3, '', ''], ['mon', 'zork curl', 2, '', '', '']], lookup, base);
  check('duplicates kept', dup.rows.length, 2);
  check('duplicates reported', dup.duplicates.length, 1);

  // Overrides hook (used by rollover pass)
  var ov = {};
  ov[overrideKey('Mon', 'Zork Curl')] = { weight: 30, repTarget: 10, sets: 2 };
  var o = planSessionRows([['Mon', 'Zork Curl', 3, '', '']], lookup, base, ov);
  check('override applied', [o.rows[0][SESSION_COLS.REC_WEIGHT - 1], o.rows[0][SESSION_COLS.REP_TARGET - 1], o.rows[0][SESSION_COLS.SETS - 1]], [30, 10, 2]);

  // Empty program
  check('empty program', planSessionRows([], lookup, base).rows.length, 0);

  // Logger: completed exercises become Log rows
  var logSess = planSessionRows([
    ['Mon', 'Zork Curl', 3, '', ''],
    ['Mon', 'Wibble Press', 4, '', ''],
    ['Tue', 'Mystery Lift', 3, '', '']
  ], lookup, base).rows;
  var put = function (row, vals) { Object.keys(vals).forEach(function (k) { row[SESSION_COLS[k] - 1] = vals[k]; }); };
  put(logSess[0], { S1: 10, S2: 9, S3: 8, ACTUAL_RIR: 2, ACTUAL_WEIGHT: 27.5, PUMP: 'great', TENDON: 'good', CONNECTION: 'good' });
  put(logSess[1], { REC_WEIGHT: 40, S1: 8, ACTUAL_RIR: 3, PUMP: 'mid', TENDON: 'neutral', CONNECTION: 'good' });   // blank Actual Weight -> falls back to rec weight
  var logPlan = planLogRows(logSess, {}, 'D');
  check('log: completed rows only', logPlan.rows.length, 2);
  check('log: untouched exercise counted as skipped', logPlan.skipped, 1);
  check('log: date leads, then session columns', logPlan.rows[0].length, LOG_HEADERS.length);
  check('log: row values', [logPlan.rows[0][0], logPlan.rows[0][SESSION_COLS.WEEK], logPlan.rows[0][SESSION_COLS.EXERCISE],
    logPlan.rows[0][SESSION_COLS.SETS], logPlan.rows[0][SESSION_COLS.S1], logPlan.rows[0][SESSION_COLS.S3],
    logPlan.rows[0][SESSION_COLS.ACTUAL_RIR], logPlan.rows[0][SESSION_COLS.ACTUAL_WEIGHT]], ['D', 1, 'Zork Curl', 3, 10, 8, 2, 27.5]);
  check('log: weight falls back to rec', logPlan.rows[1][SESSION_COLS.ACTUAL_WEIGHT], 40);
  var existing = {};
  existing[logKey(1, ' MON', 'zork  curl')] = true;
  var again = planLogRows(logSess, existing, 'D');
  check('log: already-logged goes to duplicates', [again.rows.length, again.duplicates.length], [1, 1]);
  check('log: repeated key inside one session', planLogRows([logSess[0], logSess[0]], {}, 'D').duplicates.length, 1);
  check('log: empty session', planLogRows([], {}, 'D').rows.length, 0);

  // Rollover (Pass 3). Log row = [date].concat(Session columns).
  var logRow = function (week, day, exercise, weight, reps) {
    var r = [];
    for (var i = 0; i < LOG_HEADERS.length; i++) r.push('');
    r[0] = 'D'; r[SESSION_COLS.WEEK] = week; r[SESSION_COLS.DAY] = day; r[SESSION_COLS.EXERCISE] = exercise;
    r[SESSION_COLS.ACTUAL_WEIGHT] = weight;
    reps.forEach(function (n, i) { r[SESSION_COLS.S1 + i] = n; });
    return r;
  };
  var nextWeek = function (program, log, week) {
    return planNextWeek(program, log, lookup, { week: week || 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 });
  };
  var prog = [['Mon', 'Zork Curl', 3, '', '']];
  var cell = function (plan, c) { return plan.rows[0][SESSION_COLS[c] - 1]; };

  var wk2 = nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [10, 10, 10])]);
  check('rollover: week 1 -> 2 stamps week and RIR 2', [cell(wk2, 'WEEK'), cell(wk2, 'RIR')], [2, 2]);
  check('rollover: week 3 -> 4 gives RIR 0',
    cell(nextWeek(prog, [logRow(3, 'Mon', 'Zork Curl', 15, [10, 10, 10])], 3), 'RIR'), 0);
  check('rollover: below Rep Max keeps weight, +1 rep', [cell(wk2, 'REC_WEIGHT'), cell(wk2, 'REP_TARGET')], [15, 11]);
  check('rollover: rep target climbs to Rep Max 12 (average 11 + 1)',
    cell(nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [11, 11, 12])]), 'REP_TARGET'), 12);
  check('rollover: reps below range -> rep min',
    cell(nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [5, 5, 5])]), 'REP_TARGET'), 8);

  // Double progression: weight only goes up once the average reps reach Rep Max (12 here); reps then reset to Rep Min
  var up = nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [12, 12, 12])]);
  check('rollover: Rep Max reached -> weight increase', up.summary.increase.length, 1);
  check('rollover: Rep Max reached never stays at old weight', cell(up, 'REC_WEIGHT') > 15, true);
  check('rollover: reps beyond Rep Max also raise the weight',
    nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [14, 14, 13])]).summary.increase.length, 1);
  check('rollover: reps averaged over sets (12,10,10 holds at the old weight)',
    [nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [12, 10, 10])]).summary.hold.length, cell(nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [12, 10, 10])]), 'REC_WEIGHT')], [1, 15]);
  var wide = [['Mon', 'Dink Raise', 3, 10, 15]];   // the row's own range decides, not a global number
  check('rollover: own rep range 10-15: 13 reps holds, +1 rep',
    [cell(nextWeek(wide, [logRow(1, 'Mon', 'Dink Raise', 10, [13, 13, 13])]), 'REC_WEIGHT'), cell(nextWeek(wide, [logRow(1, 'Mon', 'Dink Raise', 10, [13, 13, 13])]), 'REP_TARGET')], [10, 14]);
  var wideUp = nextWeek(wide, [logRow(1, 'Mon', 'Dink Raise', 10, [15, 15, 15])]);
  check('rollover: own rep range 10-15: 15 reps -> weight up, reps at the Rep Min + 1 floor (11)', [cell(wideUp, 'REC_WEIGHT'), cell(wideUp, 'REP_TARGET')], [12.5, 11]);

  // 15 lb x 15 = 225 volume; 20 lb -> 11.25 reps
  check('volume match 15x15 at 20 lb -> 11 reps', matchReps(15, 15, 20, 13), 11);
  check('bump: 5% rounds to zero -> min 2.5', [bumpedWeight(15), bumpedWeight(20), bumpedWeight(40)], [17.5, 22.5, 42.5]);
  check('bump: 5% of 100 -> 5, 60 -> 2.5 step', [bumpedWeight(100), bumpedWeight(60), bumpedWeight(150)], [105, 62.5, 157.5]);
  check('increase: 15 lb -> 17.5 lb, reps at the Rep Min + 1 floor (9) with Rep Min 8', [cell(up, 'REC_WEIGHT'), cell(up, 'REP_TARGET')], [17.5, 9]);
  check('increase: matched reps capped at ceiling', matchReps(100, 15, 105, 13), 13);

  // Overriding the weight recalculates reps
  var prevRow = logRow(1, 'Mon', 'Zork Curl', 15, [15, 15, 15]);
  check('override 20 lb -> 11 reps', recalcRepTarget(prevRow, 20, 12), 11);
  check('override 30 lb -> 8 reps', recalcRepTarget(prevRow, 30, 12), 8);
  check('override: no history -> null', recalcRepTarget(logRow(1, 'Mon', 'Zork Curl', '', []), 20, 12), null);
  check('rep range text parses', [parseRepRange('8–12'), parseRepRange('x')], [{ min: 8, max: 12 }, null]);

  // Skipped / never-logged exercises
  var two = [['Mon', 'Zork Curl', 3, '', ''], ['Tue', 'Wibble Press', 3, '', '']];
  var mixed = nextWeek(two, [logRow(1, 'Mon', 'Zork Curl', 15, [10, 10, 10])]);
  check('rollover: never-logged exercise gets a blank weight (typed in Actual Weight)',
    [mixed.rows[1][SESSION_COLS.REC_WEIGHT - 1], mixed.summary.fresh], ['', ['Wibble Press']]);
  var carried = nextWeek(prog, [logRow(1, 'Mon', 'zork curl', 20, [10, 10, 10])], 2);
  check('rollover: skipped last week repeats latest weight/reps',
    [cell(carried, 'REC_WEIGHT'), cell(carried, 'REP_TARGET'), carried.summary.carry.length], [20, 10, 1]);
  check('rollover: latest week wins over older',
    cell(nextWeek(prog, [logRow(1, 'Mon', 'Zork Curl', 15, [10, 10, 10]), logRow(2, 'Mon', 'Zork Curl', 17.5, [11, 11, 11])], 2), 'REC_WEIGHT'), 17.5);
  check('rollover: same exercise on two days tracked separately',
    nextWeek([['Mon', 'Zork Curl', 3, '', ''], ['Wed', 'Zork Curl', 3, '', '']],
      [logRow(1, 'Mon', 'Zork Curl', 20, [15, 15, 15]), logRow(1, 'Wed', 'Zork Curl', 20, [8, 8, 8])])
      .rows.map(function (r) { return r[SESSION_COLS.REC_WEIGHT - 1]; }), [22.5, 20]);

  // Header / column constants stay in sync
  check('header count matches cols', SESSION_HEADERS.length, Object.keys(SESSION_COLS).length);
  check('col index matches header', SESSION_HEADERS[SESSION_COLS.PUMP - 1], 'Pump');
  // Starter Program from the Exercise Map
  var seeded = planSeedProgram([['A'], ['B'], ['C'], ['D'], ['E'], ['']], ['Mon', 'Wed', 'Fri'], 3);
  check('seed program: map order, days split evenly, blanks skipped',
    seeded.map(function (r) { return r[0] + ':' + r[1]; }), ['Mon:A', 'Mon:B', 'Wed:C', 'Wed:D', 'Fri:E']);
  check('seed program: sets set, reps blank (five columns)', seeded[0].slice(2), [3, '', '']);
  check('seed program: empty map -> no rows', planSeedProgram([], ['Mon'], 3), []);
  // Settings tab layout: three tables, every setting in the right one, nothing overlapping
  var rowOf = function (keys) { return keys.map(function (k) { return SETTINGS_ROWS[k]; }); };
  var inSection = function (i, keys) {
    var s = SETTINGS_SECTIONS[i];
    return rowOf(keys).every(function (r) { return r > s.row && r <= s.last; });
  };
  var allRows = Object.keys(SETTINGS_ROWS).map(function (k) { return SETTINGS_ROWS[k]; });
  check('settings: 5 sections titled Actions / Program setup / Preferences / Cardio / Short weeks',
    SETTINGS_SECTIONS.map(function (s) { return s.title; }), ['ACTIONS', 'PROGRAM SETUP', 'PREFERENCES', 'CARDIO', 'SHORT WEEKS']);
  check('settings: every row unique and not a title row',
    [allRows.length, allRows.filter(function (r, i) { return allRows.indexOf(r) !== i; }).length,
      allRows.filter(function (r) { return SETTINGS_SECTIONS.some(function (s) { return s.row === r; }); }).length], [Object.keys(SETTINGS_ROWS).length, 0, 0]);
  check('settings: week, status and the Action dropdown are in Actions',
    inSection(0, ['WEEK', 'STATUS', 'ACTION']), true);
  var actionNames = Object.keys(SETTINGS_ACTIONS).map(function (k) { return SETTINGS_ACTIONS[k]; });
  check('settings: action names are unique and include the neutral one',
    [actionNames.length, actionNames.filter(function (n, i) { return actionNames.indexOf(n) !== i; }).length, actionNames.indexOf(SETTINGS_ACTIONS.NONE) >= 0], [7, 0, true]);
  check('settings: one-time program setup is in Program setup',
    inSection(1, ['MESO_NAME', 'MESO_WEEKS', 'RIR_LADDER', 'REP_MIN', 'REP_MAX']), true);
  check('settings: misc options are in Preferences',
    inSection(2, ['DELOAD_AT_END', 'INCL_SECONDARY', 'INCL_TERTIARY', 'SECONDARY_WEIGHT', 'TERTIARY_WEIGHT']), true);
  check('settings: every row has a label and every label a row',
    Object.keys(SETTINGS_LABELS).sort(), Object.keys(SETTINGS_ROWS).sort());
  check('settings: secondary/tertiary options are contiguous (edit hook uses the range)',
    [SETTINGS_ROWS.INCL_TERTIARY - SETTINGS_ROWS.INCL_SECONDARY, SETTINGS_ROWS.SECONDARY_WEIGHT - SETTINGS_ROWS.INCL_TERTIARY,
      SETTINGS_ROWS.TERTIARY_WEIGHT - SETTINGS_ROWS.SECONDARY_WEIGHT], [1, 1, 1]);
  check('settings: migration only moves keys the new layout has',
    Object.keys(LEGACY_SETTINGS_ROWS).concat(Object.keys(PASS8_SETTINGS_ROWS)).filter(function (k) { return SETTINGS_ROWS[k] === undefined; }), []);
  return results.concat(runFeedbackTests(), runShortfallTests(), runDeloadTests(), runArchiveTests(), runMuscleSummaryTests(), runExerciseLibraryTests(), runCardioTests(), runResetTests(), runLogLayoutTests(), runWeekFlowTests(), runSessionLayoutTests(), runTestBackupTests(), runUsageFixTests(), runEffortTests(), runSubstituteTests());
}

function runAllTests() {
  var results = runPureTests();
  var failed = results.filter(function (r) { return !r.pass; });
  var summary = (results.length - failed.length) + '/' + results.length + ' passed';
  failed.forEach(function (r) { Logger.log('FAIL ' + r.name + ': ' + r.detail); });
  Logger.log(summary);
  try { SpreadsheetApp.getActive().toast(summary + (failed.length ? ' — see Executions log' : ''), 'Tests', 6); } catch (e) {}
  return results;
}
