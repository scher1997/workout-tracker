/**
 * ExerciseLibraryTests.gs — tests for the exercise library (ExerciseLibrary.gs) and the program templates (ProgramTemplates.gs).
 * runExerciseLibraryTests() is pure and is called from runPureTests() in Tests.gs.
 * exerciseLibrarySheetTests() runs against the sheet from runSheetTests() (SheetTests.gs, part 1) and restores what it touches.
 */

function runExerciseLibraryTests() {
  var results = [];
  var check = function (name, actual, expected) {
    var a = JSON.stringify(actual), x = JSON.stringify(expected);
    results.push({ name: name, pass: a === x, detail: a === x ? '' : 'expected ' + x + ' got ' + a });
  };
  var lib = exerciseLibrary();
  var allMuscles = LIBRARY_MUSCLES.upper.concat(LIBRARY_MUSCLES.lower, LIBRARY_MUSCLES.spine);
  var isMuscle = function (m) { return allMuscles.indexOf(m) > -1; };

  // The library itself
  check('library: 100 or more exercises', lib.length >= 100, true);
  var seen = {}, dupes = [];
  lib.forEach(function (r) { var k = normalizeName(r[0]); if (seen[k]) dupes.push(r[0]); seen[k] = true; });
  check('library: exercise names are unique (case and spacing ignored)', dupes, []);
  check('library: every row has a name and a primary muscle from the muscle list',
    lib.filter(function (r) { return !cleanName(r[0]) || !isMuscle(cleanName(r[1])); }).map(function (r) { return r[0]; }), []);
  check('library: secondary and tertiary muscles are on the muscle list',
    lib.filter(function (r) { return parseMuscleList(r[2]).concat(parseMuscleList(r[3])).some(function (m) { return !isMuscle(m); }); })
      .map(function (r) { return r[0]; }), []);
  check('library: a muscle is not its own helper and not listed twice in one row',
    lib.filter(function (r) {
      var all = [cleanName(r[1])].concat(parseMuscleList(r[2]), parseMuscleList(r[3]));
      return all.some(function (m, i) { return all.indexOf(m) !== i; });
    }).map(function (r) { return r[0]; }), []);
  check('library: at most one Secondary muscle per row (the rest are Tertiary)',
    lib.filter(function (r) { return parseMuscleList(r[2]).length > 1; }).map(function (r) { return r[0]; }), []);
  var counts = {};
  lib.forEach(function (r) { counts[r[1]] = (counts[r[1]] || 0) + 1; });
  check('library: every muscle group has at least 3 exercises', allMuscles.filter(function (m) { return !(counts[m] >= 3); }), []);
  var built = buildMuscleRoles(lib);
  check('library: Muscle Summary order = the muscle list, spine groups last', built.muscles, allMuscles);
  var addedRows = {
    'Seated Calf Machine': ['Calves', '', ''], 'Cable Hip Airplane': ['Glutes', 'Adductors', ''],
    'Copenhagen Raise': ['Adductors', 'Abs', ''], 'Weighted Copenhagen Raise': ['Adductors', 'Abs', ''],
    'Kettlebell Hip Airplane': ['Glutes', 'Adductors', ''], 'Incline Dumbbell Row': ['Lats', 'Upper Back', ''],
    'B-Stance Smith Machine Hip Thrust': ['Glutes', 'Hamstrings', 'Adductors'], 'Pullup': ['Lats', '', ''], 'Weighted Pullup': ['Lats', '', ''],
    'Dip (Chest Focused)': ['Chest', 'Triceps', ''], 'Weighted Dip (Chest Focused)': ['Chest', 'Triceps', ''],
    'Dip (Tricep Focused)': ['Triceps', 'Chest', ''], 'Weighted Dip (Tricep Focused)': ['Triceps', 'Chest', ''],
    'Smith Machine Side Bend': ['Spinal Side Bend', 'Forearms', ''], 'GHD Reverse Crunch': ['Abs', 'Spinal Flexion', ''],
    'Barbell Jefferson Curl': ['Spinal Extension', 'Spinal Flexion', '']
  };
  var haveRows = {};
  lib.forEach(function (r) { haveRows[r[0]] = [r[1], r[2], r[3]]; });
  check('library: the 16 exercises the user added are in with their muscles',
    Object.keys(addedRows).filter(function (n) { return JSON.stringify(haveRows[n]) !== JSON.stringify(addedRows[n]); }), []);
  var roleOf = function (name) { return built.roles[normalizeName(name)]; };
  check('library: Bulgarian split squat exists as barbell, dumbbell and Smith machine',
    ['Barbell', 'Dumbbell', 'Smith Machine'].map(function (e) { return !!roleOf(e + ' Bulgarian Split Squat'); }), [true, true, true]);
  check('library: hinges credit Spinal Extension as a secondary',
    ['Romanian Deadlift', 'Barbell Good Morning', 'Conventional Deadlift', 'Stiff-Leg Deadlift'].map(function (n) {
      return roleOf(n).secondary.indexOf('Spinal Extension') > -1;
    }), [true, true, true, true]);
  check('library: pad-high hyperextension is Spinal Extension, pad-low (Glute Focus) is Glutes',
    [roleOf('45-Degree Hyperextension (Spine Focus)').primary, roleOf('45-Degree Hyperextension (Glute Focus)').primary,
      roleOf('GHD Back Extension (Pad High)').primary], ['Spinal Extension', 'Glutes', 'Spinal Extension']);
  check('library: rotation and side bend examples', [roleOf('Cable Trunk Rotation').primary, roleOf('GHD Side Bend').primary, roleOf('Farmer\'s Carry').primary],
    ['Spinal Rotation', 'Spinal Side Bend', 'Spinal Side Bend']);

  // Duplicate guard (ExerciseMapGuard.gs)
  var dupMap = [['Zork Press'], [''], ['zork  PRESS'], ['Wibble Row'], ['Zork Press'], ['Wibble Curl']];
  check('duplicates: case and spacing ignored, blanks skipped, sheet row numbers (header is row 1)',
    duplicateExercises(dupMap), [{ name: 'Zork Press', rows: [2, 4, 6] }]);
  check('duplicates: none in a clean list, and none in the library', [duplicateExercises([['A'], ['B'], ['']]), duplicateExercises(lib)], [[], []]);
  check('duplicates: the Status line names the exercise and its rows',
    [duplicateWarning(duplicateExercises(dupMap)), duplicateWarning([])],
    ['Duplicate in Exercise Map: "Zork Press" (rows 2, 4, 6). Delete or rename one.', '']);
  check('duplicates: a long list is cut to three names',
    duplicateWarning(duplicateExercises([['a'], ['a'], ['b'], ['b'], ['c'], ['c'], ['d'], ['d'], ['e'], ['e']])).indexOf('and 2 more') > -1, true);
  check('duplicates: the validation formula covers the whole lookup range and compares trimmed, lower-case names',
    duplicateCountFormula('A2'), 'SUMPRODUCT(--(LOWER(TRIM($A$2:$A$' + MAP_LAST_ROW + '))=LOWER(TRIM(A2))))');

  // Merging into an Exercise Map (invented names)
  var small = [['Zork Press', 'Chest', 'Triceps', ''], ['Wibble Row', 'Lats', '', '']];
  var fresh = planLibraryMerge([], small);
  check('merge: empty map -> the library, all added', [fresh.rows, fresh.added, fresh.updated, fresh.kept, fresh.changed],
    [[['Zork Press', 'Chest', 'Triceps', ''], ['Wibble Row', 'Lats', '', '']], 2, 0, 0, true]);
  var mine = [['wibble  row', 'Back', '', ''], ['My Lift', 'Biceps', '', ''], ['', '', '', ''], ['zork press', 'Chest', 'Triceps', '']];
  var merged = planLibraryMerge(mine, small);
  check('merge: library first in library order, your own rows after, library wins on a same-name row',
    merged.rows.map(function (r) { return r.slice(0, 2).join(':'); }), ['Zork Press:Chest', 'Wibble Row:Lats', 'My Lift:Biceps']);
  check('merge: counts', [merged.added, merged.updated, merged.kept, merged.changed], [0, 1, 1, true]);
  check('merge: running it again changes nothing', planLibraryMerge(merged.rows, small).changed, false);
  check('merge: a reordered map counts as a change', planLibraryMerge([small[1], small[0]], small).changed, true);
  check('merge: nothing of yours is dropped', planLibraryMerge(mine, small).rows.length, 3);
  var twins = [['My Lift', 'Biceps', '', ''], ['Other', 'Lats', '', ''], ['my  lift', 'Triceps', '', ''], ['wibble row', 'Back', '', ''], ['WIBBLE ROW', 'Lats', '', '']];
  var cleaned = planLibraryMerge(twins, small);
  check('merge: identical names become one row (library wins its own, your lowest wins the rest, in the first one\'s place)',
    [cleaned.rows.map(function (r) { return r[0] + ':' + r[1]; }), cleaned.kept, cleaned.duplicates, duplicateExercises(cleaned.rows).length],
    [['Zork Press:Chest', 'Wibble Row:Lats', 'my lift:Triceps', 'Other:Lats'], 2, 2, 0]);
  check('merge: a map with a repeated name counts as changed, and a clean run afterwards changes nothing',
    [cleaned.changed, planLibraryMerge(cleaned.rows, small).changed, planLibraryMerge(cleaned.rows, small).duplicates], [true, false, 0]);

  // Primaries first in the Muscle Summary even when a helper muscle shows up earlier (hinge before calves, spine last)
  check('muscle order: a secondary-only muscle never jumps ahead of a later primary',
    buildMuscleRoles([['A', 'Hamstrings', 'Spinal Extension', ''], ['B', 'Calves', '', '']]).muscles, ['Hamstrings', 'Calves', 'Spinal Extension']);

  // Program templates
  var tpl = findProgramTemplate();
  check('template: first template is the Upper/Lower 4-day', [tpl.name, tpl.days.map(function (d) { return d.day; })], ['Upper/Lower 4-day', ['Mon', 'Tue', 'Thu', 'Fri']]);
  check('template: lookup ignores case and spacing, unknown name -> null',
    [findProgramTemplate(' upper/lower  4-DAY ') === tpl, findProgramTemplate('Nope')], [true, null]);
  var progRows = templateProgramRows(tpl);
  check('template: Program rows have six cells and a numeric Start Weight (Day, Exercise, Sets, Start Weight, Rep Min, Rep Max)',
    [progRows.every(function (r) { return r.length === PROGRAM_HEADERS.length && typeof r[3] === 'number' && r[3] > 0; }), progRows[0], progRows.length],
    [true, ['Mon', 'Leg Extension', 4, 165, 4, 10], 34]);
  check('template: days in order Mon Tue Thu Fri, Tuesday ends with the Jefferson curl',
    [tpl.days.map(function (d) { return d.day + ':' + d.rows.length; }), tpl.days[1].rows[tpl.days[1].rows.length - 1][0]],
    [['Mon:8', 'Tue:9', 'Thu:8', 'Fri:9'], 'Barbell Jefferson Curl']);
  check('program column: the Exercise column is sized from the longest default exercise (38 characters)',
    [longestTemplateExercise(), programExerciseWidth()], [38, 38 * PROGRAM_EXERCISE_COL.pxPerChar + PROGRAM_EXERCISE_COL.padding]);
  check('template: every exercise is in the library', templateMissingExercises(tpl, lib.map(function (r) { return r[0]; })), []);
  check('template: an empty map is missing every distinct exercise', templateMissingExercises(tpl, []).length, 33);   // 34 rows, Seated Calf Machine twice
  var dayKeys = {}, dupRows = [];
  progRows.forEach(function (r) { var k = overrideKey(r[0], r[1]); if (dayKeys[k]) dupRows.push(k); dayKeys[k] = true; });
  check('template: no exercise twice on a day', dupRows, []);
  check('template: sets 1-6 and a rep range of 4-20 with min below max',
    progRows.filter(function (r) { return !(r[2] >= 1 && r[2] <= 6 && r[4] >= 4 && r[5] <= 20 && r[4] < r[5]); }).map(function (r) { return r[1]; }), []);

  var primaryOf = function (name) { return roleOf(name).primary; };
  var lowerSet = LIBRARY_MUSCLES.lower.concat(LIBRARY_MUSCLES.spine);
  var upperSet = LIBRARY_MUSCLES.upper.concat(['Abs'], LIBRARY_MUSCLES.spine);   // an upper day may also carry core and spine work
  check('template: 8 to 10 exercises a day, in pairs whose two muscles differ (an odd day ends on a single)',
    tpl.days.map(function (d) {
      var ok = d.rows.length >= 8 && d.rows.length <= 10;
      for (var i = 0; i + 1 < d.rows.length; i += 2) if (primaryOf(d.rows[i][0]) === primaryOf(d.rows[i + 1][0])) ok = false;
      return ok;
    }), [true, true, true, true]);
  check('template: upper days train upper-body muscles (plus abs and spine), lower days only lower body, abs and spine',
    tpl.days.map(function (d) {
      var allowed = d.focus === 'upper' ? upperSet : lowerSet;
      return d.rows.every(function (r) { return allowed.indexOf(primaryOf(r[0])) > -1; });
    }), [true, true, true, true]);
  var weekly = {};
  progRows.forEach(function (r) { weekly[primaryOf(r[1])] = (weekly[primaryOf(r[1])] || 0) + r[2]; });
  var main = ['Chest', 'Lats', 'Side Delts', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves'];   // this program has no direct Upper Back or Rear Delts work
  check('template: the main muscles get 6-16 direct sets a week',
    main.filter(function (m) { return !(weekly[m] >= 6 && weekly[m] <= 16); }).map(function (m) { return m + '=' + weekly[m]; }), []);
  return results;
}

/**
 * Sheet side: load the library into an empty map, load it again, merge with your own rows, load the program (which
 * builds Sessions), then log one exercise that has no Start Weight and roll the week. Backs up and restores everything.
 */
function exerciseLibrarySheetTests(ss, check, helpers) {
  var map = ss.getSheetByName(TABS.MAP), program = ss.getSheetByName(TABS.PROGRAM), session = ss.getSheetByName(TABS.SESSION);
  var settingsSheet = ss.getSheetByName(TABS.SETTINGS), logSheet = ss.getSheetByName(TABS.LOG);
  var lib = exerciseLibrary();
  var backup = captureTestBackup(ss);
  var statusOf = function () { return String(settingsSheet.getRange(SETTINGS_ROWS.STATUS, 2).getValue()); };
  try {
    clearBody(map, MAP_HEADERS.length);
    var first = loadExerciseLibrary({ interactive: false });
    var rows = helpers.rowsOf(map, MAP_HEADERS.length);
    check('library load: an empty Exercise Map gets the whole library in order',
      [first.ok, first.added, rows.length, rows[0][0], rows[rows.length - 1][0]], [true, lib.length, lib.length, lib[0][0], lib[lib.length - 1][0]]);
    var again = loadExerciseLibrary({ interactive: false });
    check('library load: a second load changes nothing and says so', [again.changed, statusOf().indexOf('already has') > -1], [false, true]);

    var edited = rows.map(function (r) { return r.slice(); });
    var pec = edited.map(function (r) { return r[0]; }).indexOf('Pec Deck Fly');
    edited[pec][1] = 'Back';
    edited.push(['My Cable Thing', 'Biceps', '', '']);
    clearBody(map, MAP_HEADERS.length);
    map.getRange(2, 1, edited.length, MAP_HEADERS.length).setValues(edited);
    var merged = loadExerciseLibrary({ interactive: false });
    var after = helpers.rowsOf(map, MAP_HEADERS.length);
    check('library load: a changed muscle is updated, your own row is kept after the library',
      [merged.updated, merged.kept, merged.added, after[pec][1], after[after.length - 1][0]], [1, 1, 0, 'Chest', 'My Cable Thing']);

    // Duplicate guard: the validation rule and red tint are on the whole lookup range; a pasted duplicate is named in Status
    var dv = map.getRange(2, 1).getDataValidation(), dvLast = map.getRange(MAP_LAST_ROW, 1).getDataValidation();
    var cf = map.getConditionalFormatRules();
    check('duplicate guard: column A rejects a typed duplicate across rows 2 to ' + MAP_LAST_ROW,
      [!!dv && String(dv.getCriteriaType()), !!dv && dv.getAllowInvalid(), !!dv && String(dv.getCriteriaValues()[0]).indexOf('SUMPRODUCT') > -1, !!dvLast],
      ['CUSTOM_FORMULA', false, true, true]);
    check('duplicate guard: one red-tint rule on column A', [cf.length, cf.length === 1 && String(cf[0].getBooleanCondition().getCriteriaType())], [1, 'CUSTOM_FORMULA']);
    // A real paste skips the rule, but the real Sheet also rejects a script write that breaks it (the error shows up at the next read),
    // so take the rule off column A for this one write, as a paste would, and put it back right after.
    map.getRange(2, 1, MAP_LAST_ROW - 1, 1).clearDataValidations();
    map.getRange(after.length + 2, 1, 1, MAP_HEADERS.length).setValues([['barbell  CURL', 'Biceps', '', '']]);
    SpreadsheetApp.flush();
    setupMapGuard(ss);
    onSettingsEdit({ range: map.getRange(after.length + 2, 1) });
    check('duplicate guard: a pasted duplicate is named in Status with its rows', statusOf().indexOf('Duplicate in Exercise Map: "Barbell Curl" (rows') > -1, true);
    var healed = loadExerciseLibrary({ interactive: false });   // with the rule back on, writing the pasted duplicate back would be rejected
    check('library load: a repeated name is merged into one row without an error, and Status says so',
      [healed.ok, healed.duplicates, duplicateExercises(helpers.rowsOf(map, MAP_HEADERS.length)).length, statusOf().indexOf('1 repeated name(s) merged') > -1],
      [true, 1, 0, true]);
    check('duplicate guard: the rule is back on column A after the paste',
      [String(map.getRange(2, 1).getDataValidation().getCriteriaType()), map.getConditionalFormatRules().length], ['CUSTOM_FORMULA', 1]);

    // Muscle spelling: Muscle Group has a warn-only dropdown fed by the list in column F; a typo'd muscle is named in Status
    var dvMuscle = map.getRange(2, 2).getDataValidation();
    check('muscle dropdown: column B offers the muscle list but still lets you type a new group',
      [!!dvMuscle && String(dvMuscle.getCriteriaType()), !!dvMuscle && dvMuscle.getAllowInvalid(), map.getRange(1, MAP_MUSCLE_LIST.col).getValue(),
        map.getRange(2, MAP_MUSCLE_LIST.col).getValue(), map.getRange(1 + LIBRARY_MUSCLES.upper.length + LIBRARY_MUSCLES.lower.length + LIBRARY_MUSCLES.spine.length, MAP_MUSCLE_LIST.col).getValue()],
      ['VALUE_IN_RANGE', true, MAP_MUSCLE_LIST.header, 'Chest', 'Spinal Rotation']);
    var dvSecondary = map.getRange(2, 3).getDataValidation(), dvSecondaryLast = map.getRange(MAP_LAST_ROW, 3).getDataValidation();
    var dvTertiary = map.getRange(2, 4).getDataValidation();
    check('muscle dropdown: column C (Secondary) offers the same list and still lets you type a new group; Tertiary stays free text',
      [!!dvSecondary && String(dvSecondary.getCriteriaType()), !!dvSecondary && dvSecondary.getAllowInvalid(), !!dvSecondaryLast, dvTertiary],
      ['VALUE_IN_RANGE', true, true, null]);
    var programSheet = ss.getSheetByName(TABS.PROGRAM), wide = programExerciseWidth(), keepWidth = programSheet.getColumnWidth(PROGRAM_EXERCISE_COL.col);
    programSheet.setColumnWidth(PROGRAM_EXERCISE_COL.col, 100);
    setupProgramColumns(ss);
    var widened = programSheet.getColumnWidth(PROGRAM_EXERCISE_COL.col);
    programSheet.setColumnWidth(PROGRAM_EXERCISE_COL.col, wide + 50);
    setupProgramColumns(ss);
    check('program column: Set up widens a narrow Exercise column to the longest default exercise and never narrows a wider one',
      [widened, programSheet.getColumnWidth(PROGRAM_EXERCISE_COL.col)], [wide, wide + 50]);
    programSheet.setColumnWidth(PROGRAM_EXERCISE_COL.col, keepWidth);   // leave the user's column as it was
    map.getRange(after.length + 2, 1, 1, MAP_HEADERS.length).setValues([['Typo Curl', 'Tricep', '', '']]);
    onSettingsEdit({ range: map.getRange(after.length + 2, 1) });
    check('muscle dropdown: a misspelled muscle is named in Status', statusOf().indexOf('"Tricep" looks like "Triceps"') > -1, true);

    clearBody(map, MAP_HEADERS.length);
    clearBody(program, PROGRAM_HEADERS.length);
    clearBody(session, SESSION_HEADERS.length);
    settingsSheet.getRange(SETTINGS_ROWS.WEEK, 2).setValue(1);
    settingsSheet.getRange(SETTINGS_ROWS.MESO_WEEKS, 2).setValue(6);
    var loaded = loadProgramTemplate({ interactive: false });
    var prog = helpers.rowsOf(program, PROGRAM_HEADERS.length);
    var sess = helpers.rowsOf(session, SESSION_HEADERS.length);
    var col = function (c) { return sess.map(function (r) { return r[c - 1]; }); };
    check('program load: the library came along, Program holds 34 rows, Sessions are built for week 1 (34 lifts + 3 cardio sessions)',
      [loaded.ok, helpers.rowsOf(map, MAP_HEADERS.length).length, prog.length, sess.length, sess[0][SESSION_COLS.WEEK - 1]], [true, lib.length, 34, 37, 1]);
    check('program load: seven days in order (cardio on Wed, Sat, Sun), pairs side by side, nothing unknown',
      [col(SESSION_COLS.DAY).filter(function (d, i, a) { return a.indexOf(d) === i; }), sess[0][SESSION_COLS.EXERCISE - 1], sess[1][SESSION_COLS.EXERCISE - 1],
        sess[0][SESSION_COLS.MUSCLE - 1], col(SESSION_COLS.MUSCLE).indexOf(UNKNOWN_MUSCLE)],
      [['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], 'Leg Extension', 'Seated Calf Machine', 'Quads', -1]);
    check('program load: the Start Weights come through, and Status does not say any are blank',
      [sess[0][SESSION_COLS.REC_WEIGHT - 1], statusOf().indexOf('Start Weight is blank') > -1], [165, false]);

    // A row with no Start Weight: blank it and rebuild, then the weight typed in week 1 is what counts
    program.getRange(2, 4).setValue('');
    buildSession({ interactive: false });
    sess = helpers.rowsOf(session, SESSION_HEADERS.length);
    check('blank Start Weight: the Sessions row has no Rec Weight', sess[0][SESSION_COLS.REC_WEIGHT - 1], '');
    helpers.enter(2, { S1: 10, S2: 9, S3: 8, S4: 8, ACTUAL_WEIGHT: 135 });   // leg extension: no Start Weight, so the weight typed is what counts
    var rolled = completeWeek({ interactive: false });
    var week2 = helpers.rowsOf(session, SESSION_HEADERS.length);
    check('blank-weight week: Complete Week logs the typed weight and rolls to week 2 keeping it',
      [rolled.ok, settingsSheet.getRange(SETTINGS_ROWS.WEEK, 2).getValue(), helpers.rowsOf(logSheet, LOG_HEADERS.length).length, week2[0][SESSION_COLS.REC_WEIGHT - 1]],
      [true, 2, 1, 135]);
  } finally {
    restoreTestBackup(ss, backup);
  }
}
