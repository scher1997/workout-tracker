/**
 * ProgramTemplates.gs — ready-made programs that Workout > Load program writes into the Program tab.
 * Each day lists its exercises in superset pairs (rows 1+2, 3+4, ...): muscles that don't compete.
 * Rows are [Exercise, Sets, Start Weight, Rep Min, Rep Max] (Program columns C:F). A blank Start Weight ('') means
 * "type the weight you use in Actual Weight in week 1".
 * Every exercise name must exist in the exercise library (a test checks it). focus = 'upper' or 'lower' (a test checks the muscles;
 * an upper day may also hold abs and spine work). Add another program by adding an entry to PROGRAM_TEMPLATES.
 */
var PROGRAM_TEMPLATES = [
  {
    name: 'Upper/Lower 4-day',
    days: [
      { day: 'Mon', focus: 'lower', rows: [   // Lower A
        ['Leg Extension', 4, 165, 4, 10], ['Seated Calf Machine', 3, 220, 5, 12],
        ['Leg Press', 3, 300, 6, 12], ['Weighted GHD Back Extension (Pad High)', 3, 10, 8, 12],
        ['Weighted GHD Sit-Up', 3, 10, 10, 15], ['Seated Leg Curl', 3, 200, 5, 10],
        ['Cable Trunk Rotation', 3, 45, 4, 10], ['Cable Hip Airplane', 3, 45, 4, 10]
      ] },
      { day: 'Tue', focus: 'upper', rows: [   // Upper A
        ['Machine Chest Press', 3, 160, 4, 8], ['Machine Lat Pulldown', 3, 175, 4, 10],
        ['Machine High Row', 2, 275, 8, 12], ['Pec Deck Fly', 2, 145, 8, 12],
        ['EZ-Bar Preacher Curl', 3, 50, 6, 12], ['Overhead Dumbbell Triceps Extension', 3, 30, 6, 12],
        ['Cable Crunch', 3, 90, 10, 15], ['Cable Lateral Raise', 3, 17.5, 6, 10],
        ['Barbell Jefferson Curl', 3, 45, 7, 15]
      ] },
      { day: 'Thu', focus: 'lower', rows: [   // Lower B
        ['GHD Reverse Crunch', 2, 185, 6, 12], ['GHD Side Bend', 2, 185, 6, 12],
        ['Romanian Deadlift', 3, 185, 6, 12], ['Copenhagen Raise', 3, 25, 6, 12],
        ['Smith Machine Bulgarian Split Squat', 3, 75, 6, 12], ['B-Stance Smith Machine Hip Thrust', 3, 135, 6, 15],
        ['Seated Calf Machine', 3, 185, 10, 20], ['Kettlebell Hip Airplane', 3, 45, 6, 12]
      ] },
      { day: 'Fri', focus: 'upper', rows: [   // Upper B
        ['Incline Dumbbell Press', 3, 60, 8, 12],
        ['Incline Dumbbell Row', 3, 60, 8, 15], ['Machine Lateral Raise', 3, 115, 6, 10],
        ['Pullup', 3, 185, 8, 12], ['Dip (Tricep Focused)', 3, 185, 10, 20],
        ['Incline Dumbbell Curl', 3, 30, 6, 10], ['Triceps Bar Pushdown', 3, 55, 8, 12],
        ['Smith Machine Side Bend', 3, 135, 6, 12], ['GHD Back Extension (Pad High)', 3, 185, 8, 15]
      ] }
    ],
    // Optional cardio, Program H:N order: Day, Activity, Min, RPE, Goal Min, Goal RPE, Description. RPE is the work-bout effort.
    // Wed falls between Tue and Thu, Sat and Sun are the easy days. A blank goal = hold that value.
    cardio: [
      ['Wed', 'Stairclimber', 40, 7, '', 9, 'Norwegian 4x4: 10 easy, 4 x 4 min hard (3 easy between), 5 cooldown. Back upright, no rails.'],
      ['Sat', 'Incline walk', 30, 4, 60, 5, 'Steady incline 8-12% at 3-3.5 mph, full sentences. Daily steps do not count.'],
      ['Sun', 'Hike', 60, 3, 120, 4, 'Long walk or hike, time on feet. Shorten it if you are tired heading into Monday.']
    ]
  }
];

/** A template by name (case/space-insensitive); no name -> the first one. null when not found. */
function findProgramTemplate(name) {
  if (!name) return PROGRAM_TEMPLATES[0] || null;
  var key = normalizeName(name);
  for (var i = 0; i < PROGRAM_TEMPLATES.length; i++) if (normalizeName(PROGRAM_TEMPLATES[i].name) === key) return PROGRAM_TEMPLATES[i];
  return null;
}

/** Program rows (PROGRAM_HEADERS order: Day, Exercise, Sets, Start Weight, Rep Min, Rep Max) for a template. */
function templateProgramRows(template) {
  var out = [];
  template.days.forEach(function (d) {
    d.rows.forEach(function (r) { out.push([d.day, r[0], r[1], r[2], r[3], r[4]]); });
  });
  return out;
}

/** Widest exercise name (characters) over all templates: what the Program tab's Exercise column is sized for. */
function longestTemplateExercise() {
  var longest = 0;
  PROGRAM_TEMPLATES.forEach(function (t) {
    templateProgramRows(t).forEach(function (r) { longest = Math.max(longest, String(r[1]).length); });
  });
  return longest;
}

/** Pixel width of the Program tab's Exercise column: the longest template exercise name plus padding. */
function programExerciseWidth() {
  return longestTemplateExercise() * PROGRAM_EXERCISE_COL.pxPerChar + PROGRAM_EXERCISE_COL.padding;
}

/** Exercises of a template that are not in the given Exercise Map names (any case/spacing). */
function templateMissingExercises(template, mapNames) {
  var have = {};
  mapNames.forEach(function (n) { have[normalizeName(n)] = true; });
  var missing = [];
  templateProgramRows(template).forEach(function (r) {
    if (!have[normalizeName(r[1])] && missing.indexOf(r[1]) === -1) missing.push(r[1]);
  });
  return missing;
}

// ---- Sheet side -------------------------------------------------------------------------------------------------

/**
 * Replace the Program tab with a template, then build Sessions for the current week.
 * Exercises the template needs that Exercise Map lacks are added by loading the library first.
 * opts.name (default: the first template), opts.interactive (default true) asks before replacing a Program that has rows.
 */
function loadProgramTemplate(opts) {
  var interactive = !opts || opts.interactive !== false;
  var ss = SpreadsheetApp.getActive();
  var program = ss.getSheetByName(TABS.PROGRAM), map = ss.getSheetByName(TABS.MAP);
  if (!program || !map || !ss.getSheetByName(TABS.SESSION)) {
    setStatus(ss, 'Run Setup first (Workout menu > Set up workbook).');
    return { ok: false };
  }
  var template = findProgramTemplate(opts && opts.name);
  if (!template) {
    setStatus(ss, 'No program called "' + (opts && opts.name) + '".');
    return { ok: false };
  }
  if (interactive && program.getLastRow() > 1) {
    var ui = SpreadsheetApp.getUi();
    var ask = 'This REPLACES the Program tab with "' + template.name + '" and rebuilds Sessions for the current week.\n\nContinue?';
    if (ui.alert('Load program?', ask, ui.ButtonSet.YES_NO) !== ui.Button.YES) return { ok: false, cancelled: true };
  }
  var mapNames = readMapBody(map).map(function (r) { return r[0]; });
  if (templateMissingExercises(template, mapNames).length) loadExerciseLibrary({ interactive: false });

  var rows = templateProgramRows(template);
  if (program.getLastRow() > 1) program.getRange(2, 1, program.getLastRow() - 1, PROGRAM_HEADERS.length).clearContent();
  program.getRange(2, 1, rows.length, PROGRAM_HEADERS.length).setValues(rows);
  var cardio = templateCardioRows(template);
  writeCardioProgram(program, cardio);   // the cardio block is replaced too (empty when the template has none)
  buildSession({ interactive: interactive });

  var built = String(ss.getSheetByName(TABS.SETTINGS).getRange(SETTINGS_ROWS.STATUS, 2).getValue());
  var done = 'Program "' + template.name + '" loaded (' + rows.length + ' exercises over ' + template.days.length + ' days'
    + (cardio.length ? ', ' + cardio.length + ' cardio sessions' : '') + '). '
    + built + (rows.some(function (r) { return r[3] === ''; }) ? ' Where Start Weight is blank, enter the weight you use in Actual Weight.' : '');
  setStatus(ss, done);
  ss.toast('Program "' + template.name + '" loaded', 'Workout Tracker', 6);
  return { ok: true, rows: rows.length };
}

/** Set up workbook step: the Program Exercise column (B) is wide enough for the longest template exercise. Never narrows a column you widened yourself. */
function setupProgramColumns(ss) {
  var sh = ss.getSheetByName(TABS.PROGRAM);
  var width = programExerciseWidth();
  if (sh.getColumnWidth(PROGRAM_EXERCISE_COL.col) < width) sh.setColumnWidth(PROGRAM_EXERCISE_COL.col, width);
}

function loadProgramUpperLower() { return loadProgramTemplate({ name: 'Upper/Lower 4-day' }); }
