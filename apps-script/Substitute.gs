/**
 * Substitute.gs — a lift done at another weight than its Rec Weight (the gym has no such plate or machine, a new gym) is
 * judged as the equivalent of the Rec Weight x Rep Target it replaced, so progression stays on the program's own track.
 *
 * Effort-equivalent, not volume-equivalent: Epley e1RM from the weight, reps and Actual RIR logged (estimatedOneRepMax,
 * Shortfall.gs), then the reps that same e1RM gives at the Rec Weight, minus that RIR. Rec 100 x 10, done 90 x 12 at RIR 2
 * -> counted as 100 x 8 at RIR 2 (weaker on this equipment); done 105 x 8 at RIR 2 -> 100 x 10 (exactly the plan).
 *
 * Only the rows the planners read are translated (planNextWeek, planDeloadWeek, planCarryWeights); the Log and the Archive
 * keep what was lifted, which is what volume analysis wants. Translating twice changes nothing: the translated row has
 * Actual Weight = Rec Weight. Pure (no SpreadsheetApp), so it runs under Node tests.
 */

/**
 * Translate one Log row. Null when there is nothing to translate: no Rec Weight (week 1), Actual Weight equal to it or
 * missing, or no reps entered. Otherwise {row, flag}: row = a copy with Actual Weight = Rec Weight and every entered set
 * replaced by its equivalent reps; flag = the Flags text for next week's row. When the weights are too far apart for a
 * set to have an equivalent (under 1 rep at the Rec Weight) the row comes back as logged, so the plan rebases to it.
 */
function substituteEquivalent(logRow) {
  var rec = parseNumber(logRow[SESSION_COLS.REC_WEIGHT]);
  var actual = parseNumber(logRow[SESSION_COLS.ACTUAL_WEIGHT]);
  if (rec === null || rec <= 0 || actual === null || actual <= 0 || rec === actual) return null;
  var rir = parseNumber(logRow[SESSION_COLS.ACTUAL_RIR]);
  if (rir === null || rir < 0) rir = 0;   // blank counts as no reps left, as in repTargetAfterBump and shortfallCheck
  var row = logRow.slice();
  var entered = 0, tooFar = false;
  SESSION_REP_COLS.forEach(function (c) {
    var reps = parseNumber(logRow[c]);
    if (reps === null) return;
    entered++;
    var equivalent = Math.round((estimatedOneRepMax(actual, reps + rir) / rec - 1) * SHORTFALL.e1rmDivisor - rir);
    if (equivalent < 1) tooFar = true; else row[c] = equivalent;
  });
  if (!entered) return null;
  var prefix = FEEDBACK.flags.substitutePrefix + ' ' + shortNumber(actual) + ' used for ' + shortNumber(rec);
  if (tooFar) return { row: logRow, flag: prefix + ' is too far apart to compare; next week starts from ' + shortNumber(actual) };
  row[SESSION_COLS.ACTUAL_WEIGHT] = rec;
  return { row: row, flag: prefix + ', counted as ' + shortNumber(rec) + ' x ' + performedReps(row) + ' at RIR ' + shortNumber(rir) };
}

/** Log rows as the planners should read them: each substituted row replaced by its Rec Weight equivalent. */
function translateSubstitutes(logRows) {
  return logRows.map(function (r) {
    var s = substituteEquivalent(r);
    return s ? s.row : r;
  });
}

/** Flags text for a Log row done at a substitute weight, '' when it was not. */
function substituteFlag(logRow) {
  var s = substituteEquivalent(logRow);
  return s ? s.flag : '';
}
