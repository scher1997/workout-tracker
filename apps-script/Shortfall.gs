/**
 * Shortfall.gs — notice when a logged exercise came in far under what the Program asked for, and (setting) lower next week's
 * weight when it was too heavy for the rep range. Everything here is pure (no SpreadsheetApp) so it runs under Node tests.
 * Rollover.gs (planNextWeek) calls these; the numbers and wording are in SHORTFALL / FEEDBACK (Config.gs).
 *
 * Volume, not reps: programmed volume = Rec Weight x Rep Target x Sets, done volume = Actual Weight x the reps entered.
 * Both sit in the Log row, so 275 for 11 reps in place of 315 for 10 is not short, and 315 for 3 in place of 8 is.
 */

/**
 * Compare one Log row with its own programmed numbers. Null when it cannot be compared (no weight, no reps, no Rep Target).
 * range = the row's Rep Range {min, max}. cfg = {ratio, adjust} (shortfallConfig).
 * Returns {short, belowMin, ratio, weight, reps, recWeight, repTarget, rir}: reps is the unrounded average of the sets entered.
 */
function shortfallCheck(logRow, range, cfg) {
  var weight = parseNumber(logRow[SESSION_COLS.ACTUAL_WEIGHT]);
  var repTarget = parseNumber(logRow[SESSION_COLS.REP_TARGET]);
  if (weight === null || weight <= 0 || repTarget === null || repTarget <= 0) return null;
  var sum = 0, n = 0;
  SESSION_REP_COLS.forEach(function (c) {
    var v = parseNumber(logRow[c]);
    if (v !== null) { sum += v; n++; }
  });
  if (!n) return null;
  var sets = toPosInt(logRow[SESSION_COLS.SETS], n);
  var recWeight = parseNumber(logRow[SESSION_COLS.REC_WEIGHT]);
  if (recWeight === null || recWeight <= 0) recWeight = weight;   // week 1 (no recommended weight): judge the reps at the weight used
  var ratio = (weight * sum) / (recWeight * repTarget * sets);
  var reps = sum / n;
  var rir = parseNumber(logRow[SESSION_COLS.ACTUAL_RIR]);
  return { short: ratio < cfg.ratio, belowMin: reps < range.min, ratio: ratio, weight: weight, reps: reps,
    recWeight: recWeight, repTarget: repTarget, rir: rir === null || rir < 0 ? 0 : rir };
}

/** Epley estimate of a one-rep max from a weight lifted for reps-to-failure. */
function estimatedOneRepMax(weight, repsToFailure) {
  return weight * (1 + repsToFailure / SHORTFALL.e1rmDivisor);
}

/**
 * The lower weight at which Rep Min reps lands on next week's target RIR, from what was just done (Epley, using the RIR logged).
 * Rounded to PROGRESSION.weightStep. Null when that is not lower than the weight used (nothing to cut).
 */
function reducedWeight(check, repMin, targetRir) {
  var e1rm = estimatedOneRepMax(check.weight, check.reps + check.rir);
  var raw = e1rm / (1 + (repMin + targetRir) / SHORTFALL.e1rmDivisor);
  var rounded = roundToStep(raw, PROGRESSION.weightStep);
  return rounded > 0 && rounded < check.weight ? rounded : null;
}

/** Plain number text: 267.5 -> "267.5", 315 -> "315". */
function shortNumber(x) {
  return String(Math.round(x * 100) / 100);
}

/** Flags-column text for a short exercise; newWeight (or null) is the weight it was lowered to. */
function shortfallFlag(check, newWeight) {
  return SHORTFALL.flagPrefix + ' last week ' + shortNumber(check.reps) + ' reps at ' + shortNumber(check.weight)
    + ', programmed ' + shortNumber(check.repTarget) + ' at ' + shortNumber(check.recWeight)
    + (newWeight !== null ? '; weight lowered to ' + shortNumber(newWeight) : '');
}

/** Status-line entry: "Back Squat 3 of 8 reps at 315 -> 267.5". */
function shortfallLabel(name, check, newWeight) {
  return name + ' ' + shortNumber(check.reps) + ' of ' + shortNumber(check.repTarget) + ' reps at ' + shortNumber(check.weight)
    + (newWeight !== null ? ' → ' + shortNumber(newWeight) : '');
}

/** {ratio, adjust} from planNextWeek's settings; the defaults when the settings object has none (older callers, tests). */
function shortfallConfig(settings) {
  var s = settings && settings.shortfall;
  return { ratio: s && s.ratio > 0 ? s.ratio : SHORTFALL.pct.def / 100, adjust: s ? s.adjust !== false : true };
}

/** Short-week settings from the one Settings column read: a blank or out-of-range percentage and a blank response use the defaults. */
function shortfallSettingsFromColumn(col) {
  var cell = function (row) { return col && col[row - 1] ? col[row - 1][0] : ''; };
  var pct = parseNumber(cell(SETTINGS_ROWS.SHORT_PCT));
  pct = pct === null ? null : Math.round(pct);
  if (pct === null || pct < SHORTFALL.pct.min || pct > SHORTFALL.pct.max) pct = SHORTFALL.pct.def;
  return { ratio: pct / 100, adjust: normalizeName(cell(SETTINGS_ROWS.SHORT_RESPONSE)) !== normalizeName(SHORTFALL.responses.notice) };
}
