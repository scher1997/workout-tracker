/**
 * UsageFixTests.gs — the 2026-12 usage fixes: Program without a weight column (and the old-layout migration), Rec Weight
 * hidden, the Target RIR ladder that follows Mesocycle length, Muscle Summary A1 = "Week".
 */

function runUsageFixTests() {
  var results = [];
  var check = function (name, actual, expected) {
    var a = JSON.stringify(actual), x = JSON.stringify(expected);
    results.push({ name: name, pass: a === x, detail: a === x ? '' : 'expected ' + x + ' got ' + a });
  };

  // Target RIR ladder from Mesocycle length
  check('rir ladder: 1, 4, 5 and 7 weeks', [rirLadderFor(1), rirLadderFor(4), rirLadderFor(5), rirLadderFor(7)],
    [[3], [3, 2, 1, 0], [3, 2, 2, 1, 0], [3, 3, 2, 2, 1, 1, 0]]);
  var bad = [];
  for (var n = 1; n <= 16; n++) {
    var l = rirLadderFor(n);
    var rises = l.some(function (v, i) { return i > 0 && v > l[i - 1]; });
    if (l.length !== n || rises || l[0] !== DEFAULTS.rirTop || (n > 1 && l[n - 1] !== DEFAULTS.rirBottom)) bad.push(n);
  }
  check('rir ladder: 1-16 weeks: one value per week, starts at the top, ends at the bottom, never rises', bad, []);
  check('rir ladder: blank or junk length counts as 1 week', [rirLadderFor(''), rirLadderFor('x')], [[3], [3]]);
  check('ladder check: a fitting ladder has no problem', ladderProblems([3, 2, 2, 1, 0], 5), '');
  var short = ladderProblems([3, 2, 1, 0], 5), rising = ladderProblems([3, 2, 3, 1, 0], 5);
  check('ladder check: wrong length and a rising week are named, with a suggestion',
    [short.indexOf('4 value(s) for 5 week(s)') > -1, rising.indexOf('week 3 goes up (2 to 3)') > -1, rising.indexOf('3,2,2,1,0') > -1, rising.indexOf('value(s) for') > -1],
    [true, true, true, false]);
  check('settings seed: the ladder matches the default mesocycle length',
    parseRirLadder(settingsSeed().RIR_LADDER).length, DEFAULTS.mesoWeeks);

  // Program without a weight column
  check('program headers: Day, Exercise, Sets, Rep Min, Rep Max', PROGRAM_HEADERS, ['Day', 'Exercise', 'Sets', 'Rep Min', 'Rep Max']);
  check('rep range read from columns D and E', rowRepRange(['Mon', 'X', 3, 6, 10], { repMin: 8, repMax: 12 }), { min: 6, max: 10, swapped: false });
  check('old six-column rows: Start Weight dropped, rep range moves left',
    dropStartWeightColumn([['Mon', 'X', 3, 100, 6, 10], ['', '', '', '', '', '']]), [['Mon', 'X', 3, 6, 10], ['', '', '', '', '']]);
  var lookup = buildMuscleLookup([['Zork Curl', 'Zorceps']]);
  var base = { week: 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 };
  var prog = [['Mon', 'Zork Curl', 3, 8, 12], ['Tue', 'Zork Curl', 3, 8, 12]];
  var ow = weightOverrides(prog, [40, '']);
  check('weight overrides: one per row with a weight, blank skipped', ow, { 'mon|zork curl': { weight: 40 } });
  check('week 1 build: Rec Weight only where an override gives one',
    planSessionRows(prog, lookup, base, ow).rows.map(function (r) { return r[SESSION_COLS.REC_WEIGHT - 1]; }), [40, '']);
  check('sessions: Rec Weight is a visible column (shown again 2026-12-06)', SESSION_HIDDEN_COLS.indexOf(SESSION_COLS.REC_WEIGHT), -1);
  check('muscle summary: A1 says Week', SUMMARY.headerLabel, 'Week');
  return results;
}

/**
 * Sheet checks, called from runSheetTests() (part 2). The caller restores Program A:E, the cardio block and Settings;
 * this cleans up the old Rep Max column (F) it writes for the migration check.
 */
function usageFixSheetTests(ss, check, h) {
  var program = ss.getSheetByName(TABS.PROGRAM);
  var settings = ss.getSheetByName(TABS.SETTINGS);
  var status = function () { return String(settings.getRange(SETTINGS_ROWS.STATUS, 2).getValue()); };
  try {
    // An old Program tab: Start Weight in D, a cardio block in H:N
    clearBody(program, LEGACY_PROGRAM_HEADERS.length);
    program.getRange(1, 1, 1, LEGACY_PROGRAM_HEADERS.length).setValues([LEGACY_PROGRAM_HEADERS]);
    program.getRange(2, 1, 2, LEGACY_PROGRAM_HEADERS.length).setValues([['Mon', h.exA, 3, 100, 6, 10], ['Tue', h.exB, 4, '', '', '']]);
    writeCardioProgram(program, [['Wed', 'Walk', 30, 4, '', '', 'easy']]);
    var converted = migrateProgramStartWeight(ss);
    setupHeaderTab(ss, TABS.PROGRAM, PROGRAM_HEADERS);
    check('migration: Start Weight dropped, rep range moved left, F emptied, cardio block untouched',
      [converted, program.getRange(1, 1, 1, LEGACY_PROGRAM_HEADERS.length).getValues()[0],
       program.getRange(2, 1, 2, LEGACY_PROGRAM_HEADERS.length).getValues(), readCardioRowsNonEmpty(ss).length, program.getRange(2, CARDIO_PROGRAM_COL + 1).getValue()],
      [2, PROGRAM_HEADERS.concat(['']), [['Mon', h.exA, 3, 6, 10, ''], ['Tue', h.exB, 4, '', '', '']], 1, 'Walk']);
    check('migration: runs once (the new layout is left alone)', migrateProgramStartWeight(ss), 0);
    writeCardioProgram(program, []);

    // Mesocycle length rewrites the Target RIR ladder; a typed ladder that does not fit only warns
    var meso = settings.getRange(SETTINGS_ROWS.MESO_WEEKS, 2), ladder = settings.getRange(SETTINGS_ROWS.RIR_LADDER, 2);
    meso.setValue(5);
    check('settings: Mesocycle length 5 -> Target RIR by week 3,2,2,1,0',
      [onProgramSetupEdit(meso), String(ladder.getValue()), status().indexOf('set to 3,2,2,1,0 for 5 week(s)') > -1], [true, '3,2,2,1,0', true]);
    ladder.setValue('3,1,2,0');
    check('settings: a hand-typed ladder that rises or does not fit is kept and Status warns',
      [onProgramSetupEdit(ladder), String(ladder.getValue()), status().indexOf('week 3 goes up') > -1, status().indexOf('4 value(s) for 5 week(s)') > -1],
      [true, '3,1,2,0', true, true]);
    check('settings: other Settings cells are not this hook\'s business', onProgramSetupEdit(settings.getRange(SETTINGS_ROWS.REP_MIN, 2)), false);
  } finally {
    clearBody(program, LEGACY_PROGRAM_HEADERS.length);
    program.getRange(1, LEGACY_PROGRAM_HEADERS.length).clearContent();
    setupHeaderTab(ss, TABS.PROGRAM, PROGRAM_HEADERS);
  }
}
