/**
 * SessionBuilder.gs — builds the Session tab from Program for the current week.
 * planSessionRows() is pure (no SpreadsheetApp) so it runs under Node tests.
 * buildSession() is the sheet-facing wrapper.
 */

/** "3,2,1,0" or [3,2,1,0] -> [3,2,1,0]; falls back to the default ladder. */
function parseRirLadder(value) {
  var parts = Array.isArray(value) ? value : String(value == null ? '' : value).split(/[,\s;]+/);
  var ladder = [];
  parts.forEach(function (p) {
    var n = parseNumber(p);
    if (n !== null && n >= 0) ladder.push(Math.round(n));
  });
  return ladder.length ? ladder : DEFAULTS.rirLadder.slice();
}

/**
 * Target RIR ladder for a mesocycle of `weeks` working weeks: DEFAULTS.rirTop down to DEFAULTS.rirBottom in even
 * steps, rounded, so it never rises week to week. 4 -> 3,2,1,0; 5 -> 3,2,2,1,0; 7 -> 3,3,2,2,1,1,0; 1 -> 3.
 */
function rirLadderFor(weeks) {
  var n = Math.max(1, Math.round(Number(weeks) || 1));
  var top = DEFAULTS.rirTop, bottom = DEFAULTS.rirBottom;
  var out = [];
  for (var i = 0; i < n; i++) out.push(n === 1 ? top : Math.round(top - (top - bottom) * i / (n - 1)));
  return out;
}

/** Status warning for a typed ladder: not one value per week, or a week that rises. '' when it is fine. */
function ladderProblems(ladder, weeks) {
  var problems = [];
  if (ladder.length !== weeks) problems.push(ladder.length + ' value(s) for ' + weeks + ' week(s)');
  for (var i = 1; i < ladder.length; i++) {
    if (ladder[i] > ladder[i - 1]) { problems.push('week ' + (i + 1) + ' goes up (' + ladder[i - 1] + ' to ' + ladder[i] + ')'); break; }
  }
  if (!problems.length) return '';
  return 'Check "Target RIR by week": ' + problems.join(', ') + '. It needs one value per working week and should never go up'
    + ' (for ' + weeks + ' weeks, e.g. ' + rirLadderFor(weeks).join(',') + ').';
}

/** Target RIR for a 1-based week; weeks past the ladder reuse its last entry. */
function rirForWeek(ladder, week) {
  var idx = Math.min(Math.max(week, 1), ladder.length) - 1;
  return ladder[idx];
}

/** Exercise Map rows [[exercise, muscle]] -> {normalizedExercise: muscle}. */
function buildMuscleLookup(mapRows) {
  var lookup = {};
  mapRows.forEach(function (r) {
    var key = normalizeName(r[0]);
    var muscle = cleanName(r[1]);
    if (key && muscle) lookup[key] = muscle;
  });
  return lookup;
}

/** Key used to match a Program row to a rollover override (Pass 3). */
function overrideKey(day, exercise) {
  return normalizeName(day) + '|' + normalizeName(exercise);
}

/** planSessionRows overrides that only set a weight: weights[i] for programRows[i] (blank or missing = none). */
function weightOverrides(programRows, weights) {
  var out = {};
  programRows.forEach(function (r, i) {
    var w = parseNumber(weights[i]);
    var key = overrideKey(r[0], r[1]);
    if (w !== null && !out[key]) out[key] = { weight: w };
  });
  return out;
}

/** Rep range of a Program row: row values, else Settings defaults; reversed ranges are swapped. */
function rowRepRange(r, settings, ov) {
  ov = ov || {};
  var min = ov.repMin != null ? ov.repMin : (parseNumber(r[3]) || settings.repMin);
  var max = ov.repMax != null ? ov.repMax : (parseNumber(r[4]) || settings.repMax);
  return min > max ? { min: max, max: min, swapped: true } : { min: min, max: max, swapped: false };
}

/**
 * programRows: [[day, exercise, sets, repMin, repMax], ...]  (no weight: it comes from overrides, else stays blank)
 * settings:    {week, rirLadder, repMin, repMax, rirWeek?, cardioRows?}  (rirWeek: the ladder position, default week; see workingWeekNumber;
 *              cardioRows: Program H:N rows, merged into the result by Cardio.gs)
 * overrides:   optional {overrideKey: {weight, sets, repMin, repMax, repTarget, rir, flags}}
 * Returns {rows, unknown, duplicates, warnings, rir (the ladder Target RIR used)}.
 */
function planSessionRows(programRows, lookup, settings, overrides) {
  overrides = overrides || {};
  var out = { rows: [], unknown: [], duplicates: [], warnings: [] };
  var seen = {};
  var rir = rirForWeek(settings.rirLadder, settings.rirWeek != null ? settings.rirWeek : settings.week);   // rirWeek: working-week number
  out.rir = rir;

  programRows.forEach(function (r, i) {
    var exercise = cleanName(r[1]);
    if (!exercise) return; // blank / spacer row
    var day = cleanName(r[0]);
    var where = 'Program row ' + (i + 2) + ' (' + exercise + ')';

    var key = overrideKey(day, exercise);
    var ov = overrides[key] || {};

    var sets = ov.sets != null ? ov.sets : toPosInt(r[2], null);
    if (sets === null) {
      sets = DEFAULTS.sets;
      out.warnings.push(where + ': no valid Sets, used ' + DEFAULTS.sets);
    }

    var range = rowRepRange(r, settings, ov);
    if (range.swapped) out.warnings.push(where + ': Rep Min above Rep Max, swapped');
    var repMin = range.min, repMax = range.max;

    var weight = ov.weight != null ? ov.weight : null;   // week 1 / never logged: blank, typed in Actual Weight
    var repTarget = ov.repTarget != null ? ov.repTarget : repMin;

    var muscle = lookup[normalizeName(exercise)];
    if (!muscle) {
      muscle = UNKNOWN_MUSCLE;
      if (out.unknown.indexOf(exercise) === -1) out.unknown.push(exercise);
    }

    if (seen[key]) out.duplicates.push(day + ' / ' + exercise);
    seen[key] = true;

    var row = new Array(SESSION_HEADERS.length);
    for (var c = 0; c < row.length; c++) row[c] = '';
    row[SESSION_COLS.WEEK - 1] = settings.week;
    row[SESSION_COLS.DAY - 1] = day;
    row[SESSION_COLS.EXERCISE - 1] = exercise;
    row[SESSION_COLS.MUSCLE - 1] = muscle;
    row[SESSION_COLS.SETS - 1] = sets;
    row[SESSION_COLS.REC_WEIGHT - 1] = weight === null ? '' : weight;
    row[SESSION_COLS.REP_RANGE - 1] = repMin + '–' + repMax; // en dash: Sheets won't read it as a date
    row[SESSION_COLS.REP_TARGET - 1] = repTarget;
    row[SESSION_COLS.RIR - 1] = ov.rir != null ? ov.rir : rir;
    row[SESSION_COLS.FLAGS - 1] = ov.flags || '';
    out.rows.push(row);
  });
  // Optional cardio (Cardio.gs): settings.cardioRows are the Program H:N rows; they join their day block, or form their own day.
  out.cardioCount = 0;
  if (settings.cardioRows && settings.cardioRows.length) {
    var cardio = planCardioRows(settings.cardioRows, settings);
    out.rows = mergeCardioRows(out.rows, cardio.rows);
    out.cardioCount = cardio.rows.length;
    out.duplicates = out.duplicates.concat(cardio.duplicates);
    out.warnings = out.warnings.concat(cardio.warnings);
  }
  return out;
}

/** Read the Settings tab into the shape planSessionRows expects. */
function readSettings(ss) {
  var sh = ss.getSheetByName(TABS.SETTINGS);
  var col = sh.getRange(1, 2, SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1].last, 1).getValues();   // one read, not one per setting
  var val = function (row) { return col[row - 1][0]; };
  var repMin = toPosInt(val(SETTINGS_ROWS.REP_MIN), DEFAULTS.repMin);
  var repMax = toPosInt(val(SETTINGS_ROWS.REP_MAX), DEFAULTS.repMax);
  return {
    week: toPosInt(val(SETTINGS_ROWS.WEEK), DEFAULTS.week),
    mesoWeeks: toPosInt(val(SETTINGS_ROWS.MESO_WEEKS), DEFAULTS.mesoWeeks),
    rirLadder: parseRirLadder(val(SETTINGS_ROWS.RIR_LADDER)),
    deloadAtEnd: val(SETTINGS_ROWS.DELOAD_AT_END) !== false,   // blank (older workbook) counts as on
    mesoName: cleanName(val(SETTINGS_ROWS.MESO_NAME)),
    includeSecondary: val(SETTINGS_ROWS.INCL_SECONDARY) === true,
    includeTertiary: val(SETTINGS_ROWS.INCL_TERTIARY) === true,
    secondaryWeight: toWeight(val(SETTINGS_ROWS.SECONDARY_WEIGHT), SUMMARY.secondaryWeight),
    tertiaryWeight: toWeight(val(SETTINGS_ROWS.TERTIARY_WEIGHT), SUMMARY.tertiaryWeight),
    repMin: Math.min(repMin, repMax),
    repMax: Math.max(repMin, repMax),
    cardio: cardioSettingsFromColumn(col),   // {everyWeeks, stepMin, stepRpe, deloadPct}; defaults when a cell is blank
    shortfall: shortfallSettingsFromColumn(col)   // {ratio, adjust}; defaults when a cell is blank
  };
}

function setStatus(ss, message) {
  ss.getSheetByName(TABS.SETTINGS).getRange(SETTINGS_ROWS.STATUS, 2).setValue(message);
}

/** True if the Session tab holds anything the user typed during training. */
function sessionHasUserInput(sessionSheet) {
  var last = sessionSheet.getLastRow();
  if (last < 2) return false;
  var data = sessionSheet.getRange(2, 1, last - 1, SESSION_HEADERS.length).getValues();
  return data.some(rowHasUserInput);   // Actual RIR / Weight still equal to their defaults do not count
}

/**
 * Empty the Session tab body (headers, dropdowns and protection stay).
 * Completed exercises not yet in Log: the phone checkbox refuses; the menu asks first.
 */
function clearSession(opts) {
  var interactive = !opts || opts.interactive !== false;
  var ss = SpreadsheetApp.getActive();
  var session = ss.getSheetByName(TABS.SESSION);
  if (!session) return;
  if (!interactive) {
    var gaps = weekGaps(readSessionBody(session));
    if (gaps.unfinished.length) { setStatus(ss, 'Not cleared: ' + unfinishedMessage(gaps)); return; }
  }
  var unlogged = countUnlogged(ss);
  if (unlogged && !interactive) {
    completeSession({ interactive: false });   // phone: log first so nothing is lost, then clear
    unlogged = countUnlogged(ss);
    if (unlogged) { setStatus(ss, 'Not cleared: ' + unlogged + ' completed exercise(s) could not be logged.'); return; }
  }
  if (interactive && sessionHasUserInput(session)) {
    var ui = SpreadsheetApp.getUi();
    var msg = unlogged
      ? unlogged + ' completed exercise(s) are NOT in Log yet and will be lost. Clear anyway?\n\n(Cancel, then pick Complete Week to log it.)'
      : 'This deletes data entered in Session.';
    if (ui.alert('Clear Session?', msg, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  }
  var hadEntries = sessionHasUserInput(session);
  if (sessionHasCardio(session)) resetCardioFormats(session);   // the next build may have no cardio: no unit format may linger
  if (session.getLastRow() > 1) {
    session.getRange(2, 1, session.getLastRow() - 1, SESSION_HEADERS.length).clearContent();
  }
  paintSessionDays(session, []);
  setStatus(ss, 'Session cleared' + (hadEntries ? ' (entered data discarded).' : '.'));
}

/** Pure: one background colour per row; a day keeps its colour wherever its rows sit, the next new day takes the next colour. */
function dayBackgrounds(days) {
  var order = [];
  return days.map(function (d) {
    var key = normalizeName(d);
    if (order.indexOf(key) === -1) order.push(key);
    return SESSION_DAY_COLORS[(order.indexOf(key)) % SESSION_DAY_COLORS.length];
  });
}

/** Tint the Session body by day; everything below the rows goes back to blank. */
function paintSessionDays(session, rows) {
  var width = SESSION_HEADERS.length;
  if (session.getMaxRows() > 1) session.getRange(2, 1, session.getMaxRows() - 1, width).setBackground(SESSION_BLANK_COLOR);
  if (!rows.length) return;
  var colors = dayBackgrounds(rows.map(function (r) { return r[SESSION_COLS.DAY - 1]; }));
  session.getRange(2, 1, rows.length, width).setBackgrounds(colors.map(function (c) {
    return SESSION_HEADERS.map(function () { return c; });
  }));
}

/** Replace the Session body with planned rows. */
function writeSession(session, rows) {
  var hadCardio = sessionHasCardio(session);   // read before the body is cleared: a cardio row leaves its number formats behind
  if (session.getLastRow() > 1) {
    session.getRange(2, 1, session.getLastRow() - 1, SESSION_HEADERS.length).clearContent();
  }
  session.getRange(2, 1, rows.length, SESSION_HEADERS.length).setValues(fillSessionDefaults(rows));
  formatCardioCells(session, rows, hadCardio);
  paintSessionDays(session, rows);
}

/**
 * Rebuild the Session tab for the current week.
 * opts.interactive (default true): ask before overwriting entered data. From the
 * phone checkbox trigger no dialog is possible, so it refuses instead.
 * opts.overrides (optional, planSessionRows shape): e.g. the weights Start New Mesocycle carries into week 1.
 */
function buildSession(opts) {
  var interactive = !opts || opts.interactive !== false;
  var ss = SpreadsheetApp.getActive();
  var session = ss.getSheetByName(TABS.SESSION);
  var program = ss.getSheetByName(TABS.PROGRAM);
  var map = ss.getSheetByName(TABS.MAP);
  if (!session || !program || !map) {
    setStatus(ss, 'Run Setup first (Workout menu > Set up workbook).');
    return;
  }

  var settings = readSettings(ss);
  settings.cardioRows = readCardioRows(ss);
  var progRows = program.getLastRow() > 1
    ? program.getRange(2, 1, program.getLastRow() - 1, PROGRAM_HEADERS.length).getValues() : [];
  var mapRows = map.getLastRow() > 1
    ? map.getRange(2, 1, map.getLastRow() - 1, 2).getValues() : [];

  var log = ss.getSheetByName(TABS.LOG);
  settings.rirWeek = workingWeekNumber(log ? readLogRows(log) : [], settings.week);   // earlier deload weeks use no ladder step
  var plan = planSessionRows(progRows, buildMuscleLookup(mapRows), settings, opts && opts.overrides);
  if (!plan.rows.length) {
    setStatus(ss, 'Program has no exercises. Add rows to Program, then build again.');
    return;
  }

  if (sessionHasUserInput(session)) {
    var unlogged = countUnlogged(ss);
    if (!interactive) {
      if (unlogged) completeSession({ interactive: false });   // phone: log first so nothing is lost
      setStatus(ss, 'Not rebuilt: Sessions has entered data. Pick Clear Session first (it logs completed exercises), or rebuild from the menu.');
      return;
    }
    var ui = SpreadsheetApp.getUi();
    var msg = unlogged
      ? unlogged + ' completed exercise(s) are NOT in Log yet and will be lost. Rebuild anyway?\n\n(Cancel, then pick Complete Week to log it.)'
      : 'This replaces data already entered in Session.';
    if (ui.alert('Rebuild Session?', msg, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  }

  writeSession(session, plan.rows);

  var notes = ['Built week ' + settings.week + ': ' + (plan.rows.length - plan.cardioCount) + ' exercises'
    + (plan.cardioCount ? ' + ' + plan.cardioCount + ' cardio' : '') + ', target RIR ' + plan.rir + '.'];
  if (plan.unknown.length) notes.push('Not in Exercise Map: ' + plan.unknown.join(', ') + '.');
  if (plan.duplicates.length) notes.push('Duplicates: ' + plan.duplicates.join(', ') + '.');
  var mapDuplicates = duplicateExercises(mapRows);
  if (mapDuplicates.length) notes.push(duplicateWarning(mapDuplicates));
  notes = notes.concat(plan.warnings);
  setStatus(ss, notes.join(' '));
  ss.toast(notes[0], 'Workout Tracker', 5);
}
