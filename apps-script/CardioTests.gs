/**
 * CardioTests.gs — tests for Pass 14 (cardio foundation, Cardio.gs): the Program H:N block, cardio rows in Sessions,
 * the done / started rules, and keeping cardio out of the log and the lift feedback rules.
 * runCardioTests() is pure (called from runPureTests() in Tests.gs); cardioSheetTests() runs against the sheet from
 * runSheetTests() (SheetTests.gs, part 2) and restores what it touches.
 */

var CARDIO_TEST_PROGRAM = [   // Program H:N rows
  ['Wed', 'Stairclimber', 40, 7, '', 9, 'Norwegian 4x4'],
  ['Sat', 'Incline walk', 30, 4, 60, 5, 'Steady incline'],
  ['Sun', 'Hike', 60, 3, 120, 4, 'Long walk']
];

function runCardioTests() {
  var results = [];
  var check = function (name, actual, expected) {
    var a = JSON.stringify(actual), x = JSON.stringify(expected);
    results.push({ name: name, pass: a === x, detail: a === x ? '' : 'expected ' + x + ' got ' + a });
  };
  var row = function (vals) {
    var r = [];
    for (var i = 0; i < SESSION_HEADERS.length; i++) r.push('');
    Object.keys(vals).forEach(function (k) { r[SESSION_COLS[k] - 1] = vals[k]; });
    return r;
  };
  var lift = function (day, exercise) { return row({ WEEK: 1, DAY: day, EXERCISE: exercise, MUSCLE: 'Chest', SETS: 3, REP_TARGET: 10, RIR: 3, REC_WEIGHT: 100 }); };
  var days = function (rows) { return rows.map(function (r) { return r[SESSION_COLS.DAY - 1]; }); };
  var names = function (rows) { return rows.map(function (r) { return r[SESSION_COLS.EXERCISE - 1]; }); };
  var built = function (extra) {   // a cardio row as built (defaults filled), then what the person did
    var r = fillSessionDefaults(planCardioRows([CARDIO_TEST_PROGRAM[0]], { week: 1 }).rows)[0];
    Object.keys(extra || {}).forEach(function (k) { r[SESSION_COLS[k] - 1] = extra[k]; });
    return r;
  };

  // Settings
  var col = function (vals) {   // a Settings value column with the cardio rows set
    var c = [];
    for (var i = 0; i < SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1].last; i++) c.push(['']);
    Object.keys(vals).forEach(function (k) { c[SETTINGS_ROWS[k] - 1] = [vals[k]]; });
    return c;
  };
  check('cardio settings: blank cells give the defaults',
    cardioSettingsFromColumn(col({})), { everyWeeks: 2, stepMin: 2, stepRpe: 1, deloadPct: 70 });
  check('cardio settings: typed values are used, 0 is allowed for the steps',
    cardioSettingsFromColumn(col({ CARDIO_EVERY_WEEKS: 3, CARDIO_STEP_MIN: 0, CARDIO_STEP_RPE: 2, CARDIO_DELOAD_PCT: 60 })),
    { everyWeeks: 3, stepMin: 0, stepRpe: 2, deloadPct: 60 });
  check('cardio settings: text, negatives and out-of-range values fall back to the default',
    cardioSettingsFromColumn(col({ CARDIO_EVERY_WEEKS: 'often', CARDIO_STEP_MIN: -1, CARDIO_STEP_RPE: 9, CARDIO_DELOAD_PCT: 5 })),
    { everyWeeks: 2, stepMin: 2, stepRpe: 1, deloadPct: 70 });
  check('cardio settings: a short column (older workbook) gives the defaults', cardioSettingsFromColumn([['']]).everyWeeks, 2);
  check('cardio settings: the four rows sit in the CARDIO section',
    Object.keys(CARDIO_SETTINGS).every(function (k) { var s = SETTINGS_SECTIONS[3]; return SETTINGS_ROWS[k] > s.row && SETTINGS_ROWS[k] <= s.last; }), true);

  // Cardio rows from the Program block
  var planned = planCardioRows(CARDIO_TEST_PROGRAM, { week: 3 });
  var wed = planned.rows[0];
  check('plan: one Session row per cardio row, Program order', names(planned.rows), ['Stairclimber', 'Incline walk', 'Hike']);
  check('plan: Week, Day, Muscle Group marker, minutes in Rec Weight, RPE in Target RIR',
    [wed[SESSION_COLS.WEEK - 1], wed[SESSION_COLS.DAY - 1], wed[SESSION_COLS.MUSCLE - 1], wed[SESSION_COLS.REC_WEIGHT - 1], wed[SESSION_COLS.RIR - 1]],
    [3, 'Wed', 'Cardio', 40, 7]);
  check('plan: description in hidden Rep Range and in Notes; Sets and S1..S5 blank',
    [wed[SESSION_COLS.REP_RANGE - 1], wed[SESSION_COLS.NOTES - 1], wed[SESSION_COLS.SETS - 1], wed.slice(SESSION_COLS.S1 - 1, SESSION_COLS.S5).join('')],
    ['Norwegian 4x4', 'Norwegian 4x4', '', '']);
  check('plan: every cardio row is recognised and a lift row is not', [planned.rows.every(isCardioRow), isCardioRow(lift('Mon', 'Bench'))], [true, false]);
  var odd = planCardioRows([['', '', '', '', '', '', ''], ['Wed', 'Bike', '', 6, '', '', ''], ['', 'Row', 20, 5, '', '', ''],
    ['Fri', 'Run', 25.6, 'hard', '', '', ' x  y '], ['Fri', 'run', 10, 12, '', '', '']], { week: 1 });
  check('plan: spacer ignored; no Min or no Day skipped with a warning', odd.rows.length, 2);
  check('plan: whole minutes, a bad or out-of-range RPE is left blank with a warning, description tidied',
    [odd.rows[0][SESSION_COLS.REC_WEIGHT - 1], odd.rows[0][SESSION_COLS.RIR - 1], odd.rows[0][SESSION_COLS.NOTES - 1], odd.rows[1][SESSION_COLS.RIR - 1]],
    [26, '', 'x y', '']);
  check('plan: warnings name the Program cardio row', odd.warnings.length === 4 && odd.warnings.every(function (w) { return w.indexOf('Program cardio row') === 0; }), true);
  check('plan: same day + activity twice is reported', odd.duplicates, ['Fri / run']);
  check('plan: no rows -> nothing', planCardioRows([], { week: 1 }).rows, []);

  // Where cardio goes in the week
  var week = [lift('Mon', 'A'), lift('Mon', 'B'), lift('Tue', 'C'), lift('Thu', 'D'), lift('Fri', 'E')];
  var merged = mergeCardioRows(week, planned.rows);
  check('merge: Wed between Tue and Thu, Sat and Sun after Fri', days(merged), ['Mon', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  check('merge: inputs are not changed', [week.length, planned.rows.length], [5, 3]);
  var sameDay = mergeCardioRows(week, planCardioRows([['Thu', 'Walk', 20, 3, '', '', ''], ['Thu', 'Bike', 20, 5, '', '', '']], { week: 1 }).rows);
  check('merge: a cardio row on a lifting day goes after that day\'s lifts, Program order kept',
    names(sameDay), ['A', 'B', 'C', 'D', 'Walk', 'Bike', 'E']);
  check('merge: Sun listed before Sat still ends up Sat, Sun',
    days(mergeCardioRows(week, planCardioRows([CARDIO_TEST_PROGRAM[2], CARDIO_TEST_PROGRAM[1]], { week: 1 }).rows)).slice(5), ['Sat', 'Sun']);
  check('merge: full day names and spacing are understood, other names go last',
    days(mergeCardioRows(week, planCardioRows([['Wednesday', 'Walk', 20, 3, '', '', ''], ['Rest day', 'Walk', 20, 3, '', '', '']], { week: 1 }).rows)),
    ['Mon', 'Mon', 'Tue', 'Wednesday', 'Thu', 'Fri', 'Rest day']);
  check('merge: no lift rows -> just the cardio rows; no cardio rows -> the lift rows', [mergeCardioRows([], planned.rows).length, mergeCardioRows(week, []).length], [3, 5]);
  check('weekday names', ['Mon', 'tuesday', ' WED ', 'Thurs', 'fri', 'Sat.', 'Sun', 'Day 1', ''].map(weekdayIndex), [0, 1, 2, 3, 4, -1, 6, -1, -1]);

  // planSessionRows takes the cardio block through settings
  var prog = [['Mon', 'Zork Curl', 3, 15, 8, 12], ['Thu', 'Zork Row', 3, 20, 8, 12]];
  var lookup = { 'zork curl': 'Biceps', 'zork row': 'Back' };
  var settings = { week: 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 };
  var without = planSessionRows(prog, lookup, settings);
  var withCardio = planSessionRows(prog, lookup, Object.assign({ cardioRows: CARDIO_TEST_PROGRAM }, settings));
  check('session plan: cardio rows are added, the lift rows are exactly the same',
    [withCardio.rows.length, withCardio.cardioCount, without.cardioCount, withCardio.rows.filter(function (r) { return !isCardioRow(r); })], [5, 3, 0, without.rows]);
  check('session plan: cardio is not looked up in the Exercise Map', withCardio.unknown, []);
  check('session plan: a bad cardio row warns and is skipped',
    planSessionRows(prog, lookup, Object.assign({ cardioRows: [['Wed', 'Bike', '', 5, '', '', '']] }, settings)).warnings.length, 1);

  // Prefill, done and started
  var d = built();
  check('prefill: Actual Weight = target minutes, Actual RIR = target RPE, no sets prefilled',
    [d[SESSION_COLS.ACTUAL_WEIGHT - 1], d[SESSION_COLS.ACTUAL_RIR - 1], d.slice(SESSION_COLS.S1 - 1, SESSION_COLS.S5).join('')], [40, 7, '']);
  check('untouched cardio row: not started, not done, not user input', [rowStarted(d), rowIsDone(d), rowHasUserInput(d)], [false, false, false]);
  check('the prefilled Notes (the Description) do not count as a note', rowStarted(built({ NOTES: 'Norwegian 4x4' })), false);
  check('a different note starts the row', rowStarted(built({ NOTES: 'knee felt off' })), true);
  check('cardio is done with Tendon alone; Pump and Connection are not needed',
    [rowIsDone(built({ TENDON: 'good' })), missingRatings(d), rowUnfinished(built({ TENDON: 'good' }))], [true, ['tendon'], false]);
  check('shorter or easier than planned without Tendon -> started but unfinished',
    [rowUnfinished(built({ ACTUAL_WEIGHT: 32 })), rowUnfinished(built({ ACTUAL_RIR: 6 }))], [true, true]);
  check('typing the planned value again changes nothing', rowStarted(built({ ACTUAL_WEIGHT: 40, ACTUAL_RIR: 7 })), false);
  check('soreness alone is user input (a rebuild must ask) but does not start the row', [rowStarted(built({ SORENESS: 'mild' })), rowHasUserInput(built({ SORENESS: 'mild' }))], [false, true]);
  check('a lift row still needs all three ratings', [rowIsDone(lift('Mon', 'A')), missingRatings(row({ EXERCISE: 'A', PUMP: 'mid' }))], [false, ['tendon', 'connection']]);

  // Cardio stays out of the log and the lift feedback
  var doneLift = fillSessionDefaults([row({ WEEK: 1, DAY: 'Mon', EXERCISE: 'A', MUSCLE: 'Chest', SETS: 3, REP_TARGET: 10, RIR: 3, REC_WEIGHT: 100, PUMP: 'mid', TENDON: 'good', CONNECTION: 'good' })])[0];
  var logPlan = planLogRows([doneLift, built({ TENDON: 'good' })], {}, '2026-11-09', null);
  check('log: a done cardio row is not logged and not counted as skipped', [logPlan.rows.length, logPlan.skipped, logPlan.rows[0][SESSION_COLS.EXERCISE]], [1, 0, 'A']);
  var gaps = weekGaps([doneLift, built(), built({ DAY: 'Sat', EXERCISE: 'Hike' })]);
  check('gaps: untouched cardio is not a warning and not in the total', [gaps.total, gaps.notDone, gaps.unfinished], [1, [], []]);
  check('gaps: started cardio without Tendon stops Complete Week and names it',
    weekGaps([doneLift, built({ ACTUAL_WEIGHT: 35 })]).unfinished, ['Wed Stairclimber (tendon)']);
  check('gaps: finished cardio is fine', weekGaps([doneLift, built({ ACTUAL_WEIGHT: 35, TENDON: 'good' })]).unfinished, []);
  var sore = planSorenessUpdate([built({ SORENESS: 'still sore' }), lift('Mon', 'A')], [0], [3, 2, 1, 0], []);
  check('soreness: the lift RIR ladder never rewrites a cardio target RPE', [sore.changed, sore.rows[0][SESSION_COLS.RIR - 1], sore.rows[0][SESSION_COLS.FLAGS - 1]], [[], 7, '']);

  // The template and the Program headers
  var tpl = findProgramTemplate();
  var tplCardio = templateCardioRows(tpl);
  check('template: cardio rows are Program H:N wide, valid, and on days with no lifting',
    [tplCardio.length > 0, tplCardio.every(function (r) { return r.length === CARDIO_PROGRAM_HEADERS.length; }),
      tplCardio.every(function (r) { return wholeInRange(r[2], 1, CARDIO.maxMinutes) !== null && wholeInRange(r[3], 1, CARDIO.maxRpe) !== null; }),
      tplCardio.filter(function (r) { return tpl.days.some(function (d) { return normalizeName(d.day) === normalizeName(r[0]); }); }).length], [true, true, true, 0]);
  check('template: goals are not below the start', tplCardio.every(function (r) {
    return (r[4] === '' || r[4] >= r[2]) && (r[5] === '' || r[5] >= r[3]);
  }), true);
  check('template: copies, so editing them leaves the template alone', (function () { templateCardioRows(tpl)[0][2] = 999; return tpl.cardio[0][2]; })(), 40);
  check('template with no cardio -> no rows', templateCardioRows({ name: 'x', days: [] }), []);
  check('cardio block sits right of Program with one blank column between',
    [CARDIO_PROGRAM_COL, CARDIO_PROGRAM_COL > PROGRAM_HEADERS.length + 1, CARDIO_PROGRAM_HEADERS.length], [8, true, 7]);
  return results;
}

/**
 * Cardio in a live Sheet: the headers and dropdowns Set up workbook writes, a built week with cardio rows (order, units,
 * done rule), Complete Week with cardio, and a rebuild without cardio (the units go away). Restores everything.
 */
function cardioSheetTests(ss, check, h) {
  var program = ss.getSheetByName(TABS.PROGRAM), session = ss.getSheetByName(TABS.SESSION), logSheet = ss.getSheetByName(TABS.LOG);
  var backup = captureTestBackup(ss);
  var at = function (r, key) { return session.getRange(r, SESSION_COLS[key]); };
  try {
    check('cardio setup: header row H1:N1 with G1 left blank',
      [program.getRange(1, CARDIO_PROGRAM_COL, 1, CARDIO_PROGRAM_HEADERS.length).getValues()[0], program.getRange(1, CARDIO_PROGRAM_COL - 1).getValue()],
      [CARDIO_PROGRAM_HEADERS, '']);
    var activityRule = program.getRange(2, CARDIO_PROGRAM_COL + 1).getDataValidation();
    var minRule = program.getRange(2, CARDIO_PROGRAM_COL + 2).getDataValidation();
    check('cardio setup: Activity dropdown (a new activity may be typed), Min takes numbers only',
      [activityRule && activityRule.getCriteriaValues()[0], activityRule && activityRule.getAllowInvalid(), minRule && minRule.getCriteriaType().toString()],
      [CARDIO.activities, true, 'NUMBER_BETWEEN']);
    var settingsSheet = ss.getSheetByName(TABS.SETTINGS);
    check('cardio setup: the four cadence settings hold their defaults',
      Object.keys(CARDIO_SETTINGS).map(function (k) { return settingsSheet.getRange(SETTINGS_ROWS[k], 2).getValue(); }), [2, 2, 1, 70]);
    check('cardio setup: readSettings returns them', readSettings(ss).cardio, { everyWeeks: 2, stepMin: 2, stepRpe: 1, deloadPct: 70 });

    // A week with cardio between the lifting days (start from an empty Log and week 1: earlier sections leave theirs behind)
    clearBody(logSheet, LOG_HEADERS.length);
    settingsSheet.getRange(SETTINGS_ROWS.WEEK, 2).setValue(1);
    h.writeProgram([['Mon', h.exA, 3, 20, 8, 12], ['Thu', h.exB, 3, 20, 8, 12]]);
    writeCardioProgram(program, CARDIO_TEST_PROGRAM);
    var rows = h.buildAndRead();
    check('cardio build: Mon, Wed, Thu, Sat, Sun in weekday order', rows.map(function (r) { return r[SESSION_COLS.DAY - 1]; }), ['Mon', 'Wed', 'Thu', 'Sat', 'Sun']);
    check('cardio build: Wed row has minutes, RPE, the marker and the description; actuals prefilled',
      [rows[1][SESSION_COLS.EXERCISE - 1], rows[1][SESSION_COLS.MUSCLE - 1], rows[1][SESSION_COLS.REC_WEIGHT - 1], rows[1][SESSION_COLS.RIR - 1],
        rows[1][SESSION_COLS.ACTUAL_WEIGHT - 1], rows[1][SESSION_COLS.ACTUAL_RIR - 1], rows[1][SESSION_COLS.NOTES - 1]],
      ['Stairclimber', 'Cardio', 40, 7, 40, 7, 'Norwegian 4x4']);
    // A real Sheet reports "0.###############" for a cell with no format, so compare with the unit formats, never with ''.
    var isMin = function (r, key) { return at(r, key).getNumberFormat() === CARDIO.minFormat; };
    var isRpe = function (r, key) { return at(r, key).getNumberFormat() === CARDIO.rpeFormat; };
    check('cardio build: units show on the Wed cardio cells only (lift rows Mon and Thu have none)',
      [isMin(3, 'REC_WEIGHT'), isRpe(3, 'RIR'), isMin(3, 'ACTUAL_WEIGHT'), isRpe(3, 'ACTUAL_RIR'),
        isMin(2, 'REC_WEIGHT') || isRpe(2, 'RIR') || isMin(2, 'ACTUAL_WEIGHT') || isRpe(2, 'ACTUAL_RIR'),
        isMin(4, 'REC_WEIGHT') || isRpe(4, 'RIR') || isMin(4, 'ACTUAL_WEIGHT') || isRpe(4, 'ACTUAL_RIR')],
      [true, true, true, true, false, false]);
    check('cardio build: a fresh week is not "entered data"', sessionHasUserInput(session), false);
    // Regression (real-Sheet run 2026-11-06): clearFormat() on these columns deleted their gray-while-default rules.
    var grayRules = function () { return session.getConditionalFormatRules().map(function (r) { return r.getRanges()[0].getColumn(); }); };
    check('cardio build: the gray-while-default rules on Actual RIR and Actual Weight are still there',
      grayRules(), defaultLookPairs().map(function (p) { return p[0]; }));

    // Finish: the lift needs its three ratings, the cardio rows only Tendon
    h.enter(2, { S1: 12 });
    at(3, 'ACTUAL_WEIGHT').setValue(32);   // started: shorter than planned, no Tendon yet
    var blocked = h.completeWeek({ interactive: false });
    check('cardio week: a started session without Tendon stops Complete Week and names it',
      [blocked.ok, String(blocked.message).indexOf('Wed Stairclimber (tendon)') > -1], [false, true]);
    at(3, 'TENDON').setValue('good');
    var finished = h.completeWeek({ interactive: false });
    var logged = h.rowsOf(logSheet, LOG_HEADERS.length);
    check('cardio week: Complete Week logs the lift only, and week 2 comes back with all five rows (L = lift, C = cardio)',
      [finished.ok, logged.length, logged.some(function (r) { return r.indexOf('Stairclimber') > -1; }),
        h.rowsOf(session, SESSION_HEADERS.length).map(function (r) { return isCardioRow(r) ? 'C' : 'L'; }).join('')],
      [true, 1, false, 'LCLCC']);
    check('cardio week: next week\'s cardio rows are rebuilt from Program (week 2, nothing typed carried over)',
      [at(3, 'WEEK').getValue(), at(3, 'ACTUAL_WEIGHT').getValue(), at(3, 'TENDON').getValue()], [2, 40, '']);

    // No cardio any more: Clear Session (the real one, which resets the units), then a plain rebuild
    writeCardioProgram(program, []);
    clearSession({ interactive: false });
    var plain = h.buildAndRead();
    var anyUnit = false;
    for (var r = 2; r <= 8; r++) {
      anyUnit = anyUnit || isMin(r, 'REC_WEIGHT') || isRpe(r, 'RIR') || isMin(r, 'ACTUAL_WEIGHT') || isRpe(r, 'ACTUAL_RIR');
    }
    check('cardio removed: the rebuilt week has lifts only and no cell keeps a unit format', [plain.length, anyUnit], [2, false]);
    check('cardio removed: the gray-while-default rules survived Clear Session and the rebuild',
      grayRules(), defaultLookPairs().map(function (p) { return p[0]; }));

    // The test backup keeps the cardio block
    writeCardioProgram(program, CARDIO_TEST_PROGRAM);
    var saved = captureTestBackup(ss);
    writeCardioProgram(program, []);
    restoreTestBackup(ss, saved);
    check('test backup: the cardio block comes back', readCardioRowsNonEmpty(ss), CARDIO_TEST_PROGRAM);
  } finally {
    restoreTestBackup(ss, backup);
  }
}
