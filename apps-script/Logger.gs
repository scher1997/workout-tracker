/**
 * Logger.gs — appends completed Session exercises to the Log tab.
 * planLogRows() is pure (no SpreadsheetApp) so it runs under Node tests.
 * completeSession() is the sheet-facing wrapper (called by Complete Week, Start New Mesocycle, Clear/Build on the phone; no user action of its own).
 */

/** Identity of one logged exercise: same week + day + exercise = same entry. */
function logKey(week, day, exercise) {
  return String(week) + '|' + normalizeName(day) + '|' + normalizeName(exercise);
}

/** An exercise is completed (and gets logged) once Pump, Tendon and Connection are all filled in. Sets come prefilled. */
function isExerciseCompleted(sessionRow) {
  return rowIsDone(sessionRow);
}

/**
 * sessionRows: Session body rows. existingKeys: {logKey: true} already in Log.
 * Returns {rows (new Log rows), duplicates (rows already logged), skipped (count not completed)}.
 * Weight falls back to the recommended weight when Actual Weight is blank.
 * roles (optional, buildMuscleRoles().roles): fills each row's Secondary / Tertiary muscles from the Exercise Map.
 * Returned rows are code rows [Date, ...Session, Secondary, Tertiary]; logRowToSheet() makes them sheet rows.
 */
function planLogRows(sessionRows, existingKeys, date, roles) {
  var out = { rows: [], duplicates: [], skipped: 0 };
  var seen = {};
  sessionRows.forEach(function (r) {
    if (!cleanName(r[SESSION_COLS.EXERCISE - 1])) return; // blank row
    if (isCardioRow(r)) return;   // cardio is not logged (Cardio.gs)
    if (!isExerciseCompleted(r)) { out.skipped++; return; }
    var row = r.slice();
    if (parseNumber(row[SESSION_COLS.ACTUAL_WEIGHT - 1]) === null) {
      row[SESSION_COLS.ACTUAL_WEIGHT - 1] = row[SESSION_COLS.REC_WEIGHT - 1];
    }
    var logRow = [date].concat(row, roleCells(roles, r[SESSION_COLS.EXERCISE - 1]));
    var key = logKey(r[SESSION_COLS.WEEK - 1], r[SESSION_COLS.DAY - 1], r[SESSION_COLS.EXERCISE - 1]);
    if (existingKeys[key] || seen[key]) out.duplicates.push(logRow);
    else out.rows.push(logRow);
    seen[key] = true;
  });
  return out;
}

/**
 * What a week's Session rows still lack, for Complete Week (SessionLayout.gs has the done / started rules).
 * notDone: never touched, so not logged (a warning). unfinished: started but missing ratings (stops Complete Week).
 * short: done, but fewer sets than planned (a warning).
 */
function weekGaps(sessionRows) {
  var out = { notDone: [], unfinished: [], short: [], total: 0 };
  sessionRows.forEach(function (r) {
    var name = cleanName(r[SESSION_COLS.EXERCISE - 1]);
    if (!name) return;
    var label = (cleanName(r[SESSION_COLS.DAY - 1]) + ' ' + name).trim();
    if (isCardioRow(r)) {   // not logged and not counted: only a started session that still lacks its Tendon rating stops Complete Week
      if (rowStarted(r) && !rowIsDone(r)) out.unfinished.push(label + ' (' + missingRatings(r).join(', ') + ')');
      return;
    }
    out.total++;
    if (!rowStarted(r)) { out.notDone.push(label); return; }
    if (!rowIsDone(r)) { out.unfinished.push(label + ' (' + missingRatings(r).join(', ') + ')'); return; }
    var done = SESSION_REP_COLS.filter(function (c) { return parseNumber(r[c - 1]) !== null; }).length;
    var planned = toPosInt(r[SESSION_COLS.SETS - 1], 0);
    if (planned && done < planned) out.short.push(label + ' ' + done + '/' + planned + ' sets');
  });
  return out;
}

/** One warning line for weekGaps(), or '' when every programmed exercise was done in full. */
function gapWarning(gaps) {
  var parts = [];
  if (gaps.notDone.length) parts.push(gaps.notDone.length + ' of ' + gaps.total + ' exercise(s) were not done and will not be logged: ' + gaps.notDone.join(', ') + '.');
  if (gaps.short.length) parts.push('Fewer sets than planned: ' + gaps.short.join(', ') + '.');
  return parts.length ? 'Warning: ' + parts.join(' ') : '';
}

/** Why Complete Week / Start New Mesocycle / Clear will not run: started exercises are missing ratings. */
function unfinishedMessage(gaps) {
  return gaps.unfinished.length + ' exercise(s) are started but missing feedback. Fill in Pump, Tendon and Connection for: '
    + gaps.unfinished.join(', ') + '. Then try again.';
}

/** The Session tab's body rows (empty prefilled-dropdown rows below the data are dropped). */
function readSessionBody(session) {
  var last = lastDataRow(session, SESSION_HEADERS.length);
  return last > 1 ? session.getRange(2, 1, last - 1, SESSION_HEADERS.length).getValues() : [];
}

/** Keys of everything already in the Log tab. */
function readLogKeys(logSheet) {
  var keys = {};
  readLogRows(logSheet).forEach(function (r) {
    // Log column 1 is Date, so Session column n sits at index n.
    keys[logKey(r[SESSION_COLS.WEEK], r[SESSION_COLS.DAY], r[SESSION_COLS.EXERCISE])] = true;
  });
  return keys;
}

/** Last row that actually holds data (getLastRow also counts rows with only dropdowns). */
function lastDataRow(sh, width) {
  var last = sh.getLastRow();
  if (last < 2) return 1;
  var vals = sh.getRange(2, 1, last - 1, width).getValues();
  for (var i = vals.length - 1; i >= 0; i--) {
    if (vals[i].some(function (c) { return c !== ''; })) return i + 2;
  }
  return 1;
}

/**
 * Append completed Session exercises to Log.
 * opts.interactive (default true): ask before re-logging exercises already in Log.
 * From the phone checkbox no dialog is possible, so already-logged exercises are skipped.
 */
function completeSession(opts) {
  var interactive = !opts || opts.interactive !== false;
  var ss = SpreadsheetApp.getActive();
  var session = ss.getSheetByName(TABS.SESSION);
  var log = ss.getSheetByName(TABS.LOG);
  if (!session || !log) {
    setStatus(ss, 'Run Setup first (Workout menu > Set up workbook).');
    return;
  }
  var last = lastDataRow(session, SESSION_HEADERS.length);
  var sessionRows = last > 1 ? session.getRange(2, 1, last - 1, SESSION_HEADERS.length).getValues() : [];
  var date = new Date(Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy/MM/dd'));
  var plan = planLogRows(sessionRows, readLogKeys(log), date, readMuscleRoles(ss));

  var toWrite = plan.rows;
  if (plan.duplicates.length && interactive) {
    var ui = SpreadsheetApp.getUi();
    var answer = ui.alert('Already logged',
      plan.duplicates.length + ' exercise(s) are already in Log for this week. Log them again?\n\nYes = log again, No = skip them.',
      ui.ButtonSet.YES_NO);
    if (answer === ui.Button.YES) toWrite = plan.rows.concat(plan.duplicates);
  }

  if (toWrite.length) {
    var start = lastDataRow(log, LOG_HEADERS.length) + 1;
    log.getRange(start, 1, toWrite.length, LOG_HEADERS.length).setValues(toWrite.map(logRowToSheet));
    log.getRange(start, 1, toWrite.length, 1).setNumberFormat('yyyy-mm-dd');
  }

  var notes = ['Logged ' + toWrite.length + ' exercise(s).'];
  var skippedDupes = plan.rows.concat(plan.duplicates).length - toWrite.length;
  if (skippedDupes) notes.push(skippedDupes + ' already in Log, skipped.');
  if (plan.skipped) notes.push(plan.skipped + ' with no reps entered, not logged.');
  if (!toWrite.length && !skippedDupes && !plan.skipped) notes = ['Nothing to log: Session is empty.'];
  setStatus(ss, notes.join(' '));
  ss.toast(notes[0], 'Workout Tracker', 5);
  if (toWrite.length) refreshSummarySafe(ss);
  return { logged: toWrite.length, duplicatesSkipped: skippedDupes, notCompleted: plan.skipped };
}

/** Completed Session exercises that are not in Log yet (would be lost by a clear/rebuild). */
function countUnlogged(ss) {
  var session = ss.getSheetByName(TABS.SESSION);
  var log = ss.getSheetByName(TABS.LOG);
  if (!session || !log) return 0;
  var last = lastDataRow(session, SESSION_HEADERS.length);
  if (last < 2) return 0;
  var rows = session.getRange(2, 1, last - 1, SESSION_HEADERS.length).getValues();
  return planLogRows(rows, readLogKeys(log), '').rows.length;
}
