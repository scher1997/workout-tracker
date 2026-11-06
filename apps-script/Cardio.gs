/**
 * Cardio.gs — optional cardio sessions (Pass 14, foundation).
 *  - Program tab, columns H:N (G blank): Day, Activity, Min, RPE, Goal Min, Goal RPE, Description. One row per session.
 *    Program A:F (PROGRAM_HEADERS) is untouched, so every reader of the lifting plan keeps working.
 *  - Sessions: a cardio row sits in its day block. Muscle Group says "Cardio" (that marks the row). The columns are reused:
 *      Rec Weight = target minutes, Target RIR = target RPE, Actual Weight = actual minutes, Actual RIR = actual RPE
 *      (prefilled and gray like a lift's), Rep Range (hidden) = the Description, Notes = the Description as a prefill.
 *    Sets, S1..S5 and Pump / Connection stay blank. A cardio row is done once Tendon is filled in.
 *  - Cardio never goes to Log, Archive, Muscle Summary or Trends, and the lifting progression, stall and deload rules skip it.
 * Everything above "Sheet side" is pure (no SpreadsheetApp) so it runs under Node tests.
 */

/** True for a Sessions row that holds a cardio session. */
function isCardioRow(row) {
  return normalizeName(row[SESSION_COLS.MUSCLE - 1]) === normalizeName(CARDIO.muscle);
}

/**
 * Cardio settings from the Settings value column (one-column 2D array, row n at index n-1).
 * A blank, non-numeric or out-of-range cell gives the default, so an older workbook works before Set up workbook runs.
 */
function cardioSettingsFromColumn(col) {
  var out = {};
  Object.keys(CARDIO_SETTINGS).forEach(function (name) {
    var spec = CARDIO_SETTINGS[name];
    var cell = col && col[SETTINGS_ROWS[name] - 1] ? col[SETTINGS_ROWS[name] - 1][0] : '';
    var n = parseNumber(cell);
    n = n === null ? null : Math.round(n);
    out[spec.key] = n !== null && n >= spec.min && n <= spec.max ? n : spec.def;
  });
  return out;
}

/** Whole number in [min, max] from a cell, else null. */
function wholeInRange(value, min, max) {
  var n = parseNumber(value);
  if (n === null) return null;
  n = Math.round(n);
  return n >= min && n <= max ? n : null;
}

/**
 * cardioRows: Program H:N rows [day, activity, min, rpe, goalMin, goalRpe, description]. settings: {week}.
 * Returns {rows (Session rows), warnings, duplicates}. A row without an Activity is a spacer. One without a Day or a
 * valid Min is skipped with a warning; a missing RPE is left blank. Targets are whole minutes and whole RPE.
 */
function planCardioRows(cardioRows, settings) {
  var out = { rows: [], warnings: [], duplicates: [] };
  var seen = {};
  cardioRows.forEach(function (r, i) {
    var activity = cleanName(r[1]);
    if (!activity) return;
    var day = cleanName(r[0]);
    var where = 'Program cardio row ' + (i + 2) + ' (' + activity + ')';
    if (!day) { out.warnings.push(where + ': no Day, skipped'); return; }
    var minutes = wholeInRange(r[2], 1, CARDIO.maxMinutes);
    if (minutes === null) { out.warnings.push(where + ': no valid Min, skipped'); return; }
    var rpe = wholeInRange(r[3], 1, CARDIO.maxRpe);
    if (rpe === null) out.warnings.push(where + ': no valid RPE, left blank');

    var key = overrideKey(day, activity);
    if (seen[key]) out.duplicates.push(day + ' / ' + activity);
    seen[key] = true;

    var description = cleanName(r[6]);
    var row = new Array(SESSION_HEADERS.length);
    for (var c = 0; c < row.length; c++) row[c] = '';
    row[SESSION_COLS.WEEK - 1] = settings.week;
    row[SESSION_COLS.DAY - 1] = day;
    row[SESSION_COLS.EXERCISE - 1] = activity;
    row[SESSION_COLS.MUSCLE - 1] = CARDIO.muscle;
    row[SESSION_COLS.REC_WEIGHT - 1] = minutes;
    row[SESSION_COLS.REP_RANGE - 1] = description;   // hidden: lets "started" tell the prefilled Notes from a note the user wrote
    row[SESSION_COLS.RIR - 1] = rpe === null ? '' : rpe;
    row[SESSION_COLS.NOTES - 1] = description;
    out.rows.push(row);
  });
  return out;
}

/** 0 (Mon) .. 6 (Sun) for "Wed", "wednesday", "Thurs"; -1 for any other day name. */
function weekdayIndex(day) {
  var m = normalizeName(day).match(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*$/);
  return m ? ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(m[1]) : -1;
}

/**
 * Put cardio Session rows into the lift rows. A cardio row goes right after the last row of its own day. A cardio-only day
 * goes before the first lift day that falls later in the week (Wed between Tue and Thu; Sat and Sun after Fri), or at the
 * end when its name is not a weekday. Cardio rows keep their Program order within a day. Neither input is changed.
 */
function mergeCardioRows(liftRows, cardioRows) {
  var rows = liftRows.slice();
  var dayOf = function (r) { return normalizeName(r[SESSION_COLS.DAY - 1]); };
  cardioRows.forEach(function (c) {
    var key = dayOf(c), at = -1, i;
    for (i = rows.length - 1; i >= 0; i--) {
      if (dayOf(rows[i]) === key) { at = i + 1; break; }
    }
    if (at < 0) {
      at = rows.length;
      var w = weekdayIndex(key);
      if (w >= 0) {
        for (i = 0; i < rows.length; i++) {
          if (weekdayIndex(dayOf(rows[i])) > w) { at = i; break; }
        }
      }
    }
    rows.splice(at, 0, c);
  });
  return rows;
}

/** Cardio rows of a Program template as Program H:N rows (copies; [] when the template has none). */
function templateCardioRows(template) {
  return (template.cardio || []).map(function (r) { return r.slice(); });
}

// ---------------------------------------------------------------- Sheet side

/** Program H:N body rows as they stand (blank rows included; planCardioRows skips them). */
function readCardioRows(ss) {
  var program = ss.getSheetByName(TABS.PROGRAM);
  if (!program || program.getLastRow() < 2) return [];
  return program.getRange(2, CARDIO_PROGRAM_COL, program.getLastRow() - 1, CARDIO_PROGRAM_HEADERS.length).getValues();
}

/** Non-empty cardio rows only (what a backup keeps). */
function readCardioRowsNonEmpty(ss) {
  return readCardioRows(ss).filter(function (r) { return r.some(function (c) { return c !== ''; }); });
}

/** Replace the cardio block of the Program tab (an empty list clears it). Program A:F is not touched. */
function writeCardioProgram(program, rows) {
  var width = CARDIO_PROGRAM_HEADERS.length;
  if (program.getLastRow() > 1) program.getRange(2, CARDIO_PROGRAM_COL, program.getLastRow() - 1, width).clearContent();
  if (rows.length) program.getRange(2, CARDIO_PROGRAM_COL, rows.length, width).setValues(rows);
}

/** Set up workbook step: the H1:N1 header row (G stays blank, narrow) and the column widths. Idempotent. */
function setupCardioProgramHeaders(ss) {
  var sh = ss.getSheetByName(TABS.PROGRAM);
  sh.getRange(1, CARDIO_PROGRAM_COL, 1, CARDIO_PROGRAM_HEADERS.length).setValues([CARDIO_PROGRAM_HEADERS])
    .setFontWeight('bold').setBackground('#e8f0fe');
  sh.setColumnWidth(CARDIO_PROGRAM_COL - 1, 24);
  sh.setColumnWidth(CARDIO_PROGRAM_COL + CARDIO_PROGRAM_HEADERS.length - 1, 280);
}

/** Cardio block dropdown and number pads (Activity is warn-only so a new activity can be typed). */
function setupCardioValidation(ss) {
  var sh = ss.getSheetByName(TABS.PROGRAM);
  var col = function (offset) { return CARDIO_PROGRAM_COL + offset; };
  sh.getRange(2, col(1), 999, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(CARDIO.activities, true).setAllowInvalid(true).build());
  sh.getRange(2, col(2), 999, 1).setDataValidation(numberRule(1, CARDIO.maxMinutes));   // Min
  sh.getRange(2, col(3), 999, 1).setDataValidation(numberRule(1, CARDIO.maxRpe));       // RPE
  sh.getRange(2, col(4), 999, 1).setDataValidation(numberRule(1, CARDIO.maxMinutes));   // Goal Min
  sh.getRange(2, col(5), 999, 1).setDataValidation(numberRule(1, CARDIO.maxRpe));       // Goal RPE
}

/** True if the Sessions body holds a cardio row (checked before a rebuild so its number formats can be reset). */
function sessionHasCardio(session) {
  var last = session.getLastRow();
  if (last < 2) return false;
  return session.getRange(2, SESSION_COLS.MUSCLE, last - 1, 1).getValues().some(function (r) {
    return normalizeName(r[0]) === normalizeName(CARDIO.muscle);
  });
}

/** Cardio columns the number formats go on: minutes (Rec Weight, Actual Weight) and RPE (Target RIR, Actual RIR). */
function cardioFormatColumns() {
  return { min: [SESSION_COLS.REC_WEIGHT, SESSION_COLS.ACTUAL_WEIGHT], rpe: [SESSION_COLS.RIR, SESSION_COLS.ACTUAL_RIR] };
}

/** The number format of a Sessions cell nobody formats (S1 of the first row): what "plain number" is in this Sheet. */
function plainNumberFormat(session) {
  return session.getRange(2, SESSION_COLS.S1).getNumberFormat();
}

/**
 * Put the four cardio columns (Rec Weight, Target RIR, Actual RIR, Actual Weight) back to plain numbers. Anything that empties
 * the Sessions body of a week that had cardio calls this (writeSession, clearSession, Reset, a test restore): a lift row must
 * never show "38 min". Do NOT use clearFormat() for this: on the real Sheet it also deletes the conditional-format rules in its
 * range (the gray-while-default look on Actual RIR / Actual Weight) and did not reset the number format either.
 */
function resetCardioFormats(session) {
  var plain = plainNumberFormat(session);
  var body = session.getMaxRows() - 1;
  [[SESSION_COLS.REC_WEIGHT, 1], [SESSION_COLS.RIR, 1], [SESSION_COLS.ACTUAL_RIR, 2]].forEach(function (p) {
    session.getRange(2, p[0], body, p[1]).setNumberFormat(plain);
  });
}

/**
 * Give cardio cells their unit ("38 min", "RPE 7"). Formats are per cell and survive a rebuild, so when the old or the new
 * week has a cardio row the columns are reset first. Call after the values are written.
 */
function formatCardioCells(session, rows, hadCardio) {
  var cardioAt = [];
  rows.forEach(function (r, i) { if (isCardioRow(r)) cardioAt.push(i + 2); });
  if (!cardioAt.length && !hadCardio) return;
  resetCardioFormats(session);
  var f = cardioFormatColumns();
  cardioAt.forEach(function (sheetRow) {
    f.min.forEach(function (c) { session.getRange(sheetRow, c).setNumberFormat(CARDIO.minFormat); });
    f.rpe.forEach(function (c) { session.getRange(sheetRow, c).setNumberFormat(CARDIO.rpeFormat); });
  });
}
