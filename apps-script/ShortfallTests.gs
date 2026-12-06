/**
 * ShortfallTests.gs — tests for Shortfall.gs (a lift far under the program: notice, and lowering the weight).
 * runShortfallTests() is pure and is called from runPureTests() in Tests.gs.
 * shortfallSheetTests() runs against the sheet from runSheetTests() (SheetTests.gs, part 1); the caller restores Program, Sessions,
 * Log and Settings.
 */

function runShortfallTests() {
  var results = [];
  var check = function (name, actual, expected) {
    var a = JSON.stringify(actual), x = JSON.stringify(expected);
    results.push({ name: name, pass: a === x, detail: a === x ? '' : 'expected ' + x + ' got ' + a });
  };
  var cfg = { ratio: 0.75, adjust: true };
  var range = { min: 8, max: 12 };
  // A Log row (Date first), as written when a week is completed.
  var logRow = function (v) {
    var r = [];
    for (var i = 0; i < LOG_HEADERS.length; i++) r.push('');
    r[0] = 'D'; r[SESSION_COLS.WEEK] = 1; r[SESSION_COLS.DAY] = 'Mon'; r[SESSION_COLS.EXERCISE] = 'Zork Squat';
    r[SESSION_COLS.SETS] = v.sets; r[SESSION_COLS.REC_WEIGHT] = v.rec; r[SESSION_COLS.REP_TARGET] = v.target;
    r[SESSION_COLS.ACTUAL_WEIGHT] = v.weight; r[SESSION_COLS.ACTUAL_RIR] = v.rir === undefined ? '' : v.rir;
    (v.reps || []).forEach(function (n, i) { r[SESSION_COLS.S1 + i] = n; });
    Object.keys(v.fb || {}).forEach(function (k) { r[SESSION_COLS[k]] = v.fb[k]; });
    return r;
  };
  var round2 = function (x) { return Math.round(x * 100) / 100; };

  // Detection: volume done against volume programmed
  var squat = shortfallCheck(logRow({ sets: 3, rec: 315, target: 8, weight: 315, reps: [3, 3, 3], rir: 1 }), range, cfg);
  check('short: 315 x 3 against 315 x 8 is 38% of the volume, short and under Rep Min',
    [round2(squat.ratio), squat.short, squat.belowMin, squat.reps, squat.rir], [0.38, true, true, 3, 1]);
  var lighter = shortfallCheck(logRow({ sets: 3, rec: 315, target: 10, weight: 275, reps: [10, 11, 11] }), range, cfg);
  check('short: 275 for 10-11 reps against 315 x 10 keeps the volume (93%), not short', [round2(lighter.ratio), lighter.short], [0.93, false]);
  var fewSets = shortfallCheck(logRow({ sets: 4, rec: 100, target: 8, weight: 100, reps: [8, 8] }), range, cfg);
  check('short: half the sets at the target reps is short but not under Rep Min',
    [fewSets.ratio, fewSets.short, fewSets.belowMin], [0.5, true, false]);
  var edge = shortfallCheck(logRow({ sets: 4, rec: 100, target: 8, weight: 100, reps: [6, 6, 6, 6] }), range, cfg);
  check('short: exactly at the threshold (75%) is not short', [edge.ratio, edge.short], [0.75, false]);
  var noRec = shortfallCheck(logRow({ sets: 3, rec: '', target: 8, weight: 135, reps: [4, 4, 4] }), range, cfg);
  check('short: no Rec Weight (week 1, no Start Weight) judges the reps at the weight used', [noRec.ratio, noRec.recWeight, noRec.short], [0.5, 135, true]);
  check('short: no weight, no reps or no Rep Target -> cannot compare',
    [shortfallCheck(logRow({ sets: 3, rec: 100, target: 8, weight: '', reps: [8, 8, 8] }), range, cfg),
      shortfallCheck(logRow({ sets: 3, rec: 100, target: 8, weight: 100, reps: [] }), range, cfg),
      shortfallCheck(logRow({ sets: 3, rec: 100, target: '', weight: 100, reps: [8, 8, 8] }), range, cfg)], [null, null, null]);
  check('short: a looser threshold (50%) calls 60% of the volume fine but 40% short',
    [shortfallCheck(logRow({ sets: 3, rec: 100, target: 10, weight: 100, reps: [6, 6, 6] }), range, { ratio: 0.5, adjust: true }).short,
      shortfallCheck(logRow({ sets: 3, rec: 100, target: 10, weight: 100, reps: [4, 4, 4] }), range, { ratio: 0.5, adjust: true }).short], [false, true]);

  // Lowering the weight: Epley e1RM of what was done, solved for Rep Min reps at next week's target RIR
  check('lower weight: 3 reps at 315 with 1 left, Rep Min 8, next target RIR 2 -> e1RM 357 -> 267.5', reducedWeight(squat, 8, 2), 267.5);
  check('lower weight: the one-rep-max table (315 for 8 is about 400)', Math.round(estimatedOneRepMax(315, 8)), 399);
  check('lower weight: never above the weight used (nothing to cut -> null)',
    reducedWeight({ weight: 100, reps: 8, rir: 3 }, 6, 0), null);
  check('lower weight: rounds to the plate step', reducedWeight({ weight: 200, reps: 4, rir: 0 }, 8, 1), 175);

  // Settings
  var col = [];
  for (var i = 0; i < SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1].last; i++) col.push(['']);
  check('short settings: blank cells -> 75% and adjust', shortfallSettingsFromColumn(col), { ratio: 0.75, adjust: true });
  col[SETTINGS_ROWS.SHORT_PCT - 1] = [60]; col[SETTINGS_ROWS.SHORT_RESPONSE - 1] = [' notice ONLY '];
  check('short settings: 60% and Notice only (any case or spacing)', shortfallSettingsFromColumn(col), { ratio: 0.6, adjust: false });
  col[SETTINGS_ROWS.SHORT_PCT - 1] = [5]; col[SETTINGS_ROWS.SHORT_RESPONSE - 1] = ['Adjust next week'];
  check('short settings: an out-of-range percentage falls back to the default', shortfallSettingsFromColumn(col), { ratio: 0.75, adjust: true });
  check('short settings: both rows sit in the SHORT WEEKS table',
    [SETTINGS_ROWS.SHORT_PCT, SETTINGS_ROWS.SHORT_RESPONSE].every(function (r) {
      var s = SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1]; return r > s.row && r <= s.last;
    }), true);
  check('short settings: a settings object without them uses the defaults', [shortfallConfig({}), shortfallConfig({ shortfall: { ratio: 0.5, adjust: false } })],
    [{ ratio: 0.75, adjust: true }, { ratio: 0.5, adjust: false }]);

  // In the weekly plan
  var lookup = buildMuscleLookup([['Zork Squat', 'Zorceps']]);
  var prog = [['Mon', 'Zork Squat', 3, 8, 12]];
  var plan = function (log, extra) {
    var s = { week: 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 };
    Object.keys(extra || {}).forEach(function (k) { s[k] = extra[k]; });
    return planNextWeek(prog, log, lookup, s);
  };
  var cell = function (p, c) { return p.rows[0][SESSION_COLS[c] - 1]; };
  var way = plan([logRow({ sets: 3, rec: 315, target: 8, weight: 315, reps: [3, 3, 3], rir: 1 })]);
  check('plan, adjust: 315 x 3 against 8 -> 267.5 x Rep Min next week, flagged and listed',
    [cell(way, 'REC_WEIGHT'), cell(way, 'REP_TARGET'), cell(way, 'FLAGS'), way.summary.short],
    [267.5, 8, 'Short: last week 3 reps at 315, programmed 8 at 315; weight lowered to 267.5', ['Zork Squat 3 of 8 reps at 315 → 267.5']]);
  var notice = plan([logRow({ sets: 3, rec: 315, target: 8, weight: 315, reps: [3, 3, 3], rir: 1 })], { shortfall: { ratio: 0.75, adjust: false } });
  check('plan, notice only: the weight is held, the flag and the list say so',
    [cell(notice, 'REC_WEIGHT'), cell(notice, 'REP_TARGET'), cell(notice, 'FLAGS'), notice.summary.short],
    [315, 8, 'Short: last week 3 reps at 315, programmed 8 at 315', ['Zork Squat 3 of 8 reps at 315']]);
  var inRange = plan([logRow({ sets: 4, rec: 315, target: 8, weight: 315, reps: [8, 8], rir: 1 })]);
  check('plan: short on sets only (reps not under Rep Min) is notice only, weight held',
    [cell(inRange, 'REC_WEIGHT'), cell(inRange, 'FLAGS').indexOf('Short:') === 0, cell(inRange, 'FLAGS').indexOf('lowered')], [315, true, -1]);
  var fine = plan([logRow({ sets: 3, rec: 315, target: 10, weight: 275, reps: [10, 11, 11] })]);
  // 275 x 11 for 315 x 10 has the same volume but is much less effort-equivalent (Substitute.gs: about 315 x 6), so since
  // 2026-12-06 it is short; the weight comes back as the 280 that gives Rep Min reps at next week's RIR.
  check('plan: 275 that keeps the volume is counted as 315 x 6 (effort, not volume): short, weight 280 at Rep Min',
    [cell(fine, 'REC_WEIGHT'), cell(fine, 'REP_TARGET'), cell(fine, 'FLAGS'), fine.summary.short],
    [280, 8, 'Substitute: 275 used for 315, counted as 315 x 6 at RIR 0 | Short: last week 5.67 reps at 315, programmed 10 at 315; weight lowered to 280',
      ['Zork Squat 5.67 of 10 reps at 315 → 280']]);
  var tendon = plan([logRow({ sets: 3, rec: 315, target: 8, weight: 315, reps: [3, 3, 3], rir: 1, fb: { TENDON: 'bad' } })]);
  check('plan: a tendon-maintenance week is not judged (weight held on purpose)', [cell(tendon, 'REC_WEIGHT'), tendon.summary.short], [315, []]);
  var old = logRow({ sets: 3, rec: 315, target: 8, weight: 315, reps: [3, 3, 3], rir: 1 });
  old[SESSION_COLS.WEEK] = 1;
  var carried = plan([old], { week: 2 });
  check('plan: an exercise skipped this week (carried from week 1) is not judged again', [carried.summary.short, carried.summary.carry.length], [[], 1]);
  check('plan: the weight is solved for next week\'s ladder RIR (week 2 -> RIR 1)',
    cell(plan([logRow({ sets: 3, rec: 315, target: 8, weight: 315, reps: [3, 3, 3], rir: 1 })], { rirLadder: [3, 1, 0] }), 'REC_WEIGHT'),
    roundToStep(315 * (1 + 4 / 30) / (1 + 9 / 30), 2.5));
  return results;
}

/**
 * Against the live Sheet: the two Settings rows exist with their rules, then a short week is logged and completed in both
 * responses. Uses the first Exercise Map exercise (helpers.exA) at 100 lb, 3 sets, 8-12 reps.
 */
function shortfallSheetTests(ss, check, h) {
  var session = ss.getSheetByName(TABS.SESSION);
  var logSheet = ss.getSheetByName(TABS.LOG);
  var settings = ss.getSheetByName(TABS.SETTINGS);
  var statusOf = function () { return String(settings.getRange(SETTINGS_ROWS.STATUS, 2).getValue()); };
  var cellOf = function (rows, c) { return rows[0][SESSION_COLS[c] - 1]; };

  var pctDv = settings.getRange(SETTINGS_ROWS.SHORT_PCT, 2).getDataValidation();
  var respDv = settings.getRange(SETTINGS_ROWS.SHORT_RESPONSE, 2).getDataValidation();
  check('short settings: both rows have a rule and a label',
    [!!pctDv, !!respDv && String(respDv.getCriteriaType()), settings.getRange(SETTINGS_ROWS.SHORT_PCT, 1).getValue(), settings.getRange(SETTINGS_ROWS.SHORT_RESPONSE, 1).getValue()],
    [true, 'VALUE_IN_LIST', SETTINGS_LABELS.SHORT_PCT, SETTINGS_LABELS.SHORT_RESPONSE]);

  var shortWeek = function (response) {
    settings.getRange(SETTINGS_ROWS.WEEK, 2).setValue(1);
    settings.getRange(SETTINGS_ROWS.MESO_WEEKS, 2).setValue(6);
    settings.getRange(SETTINGS_ROWS.SHORT_PCT, 2).setValue(SHORTFALL.pct.def);
    settings.getRange(SETTINGS_ROWS.SHORT_RESPONSE, 2).setValue(response);
    h.writeProgram([['Mon', h.exA, 3, 100, 8, 12]]);
    clearBody(logSheet, LOG_HEADERS.length);
    h.buildAndRead();
    h.enter(2, { S1: 3, S2: 3, S3: 3 });   // 3 reps a set against 8; Actual Weight and Actual RIR stay at their prefilled 100 and 3
    var rolled = h.completeWeek({ interactive: false });
    return { ok: rolled.ok, rows: h.rowsOf(session, SESSION_HEADERS.length) };
  };

  var adjust = shortWeek(SHORTFALL.responses.adjust);
  // e1RM = 100 x (1 + (3 + 3) / 30) = 120; Rep Min 8 at week 2's target RIR 2 -> 120 / (1 + 10 / 30) = 90
  check('short week, adjust: Complete Week ok, week 2 weight lowered to 90, Rep Target back to Rep Min',
    [adjust.ok, cellOf(adjust.rows, 'REC_WEIGHT'), cellOf(adjust.rows, 'REP_TARGET')], [true, 90, 8]);
  check('short week, adjust: the Sessions row says why, and Status lists the exercise',
    [cellOf(adjust.rows, 'FLAGS'), statusOf().indexOf('Fell well short of the program (arrow = weight lowered') > -1, statusOf().indexOf('→ 90') > -1],
    ['Short: last week 3 reps at 100, programmed 8 at 100; weight lowered to 90', true, true]);

  var notice = shortWeek(SHORTFALL.responses.notice);
  check('short week, notice only: weight held at 100, the notice still shows',
    [notice.ok, cellOf(notice.rows, 'REC_WEIGHT'), cellOf(notice.rows, 'FLAGS'), statusOf().indexOf('consider easing it on the Program tab') > -1],
    [true, 100, 'Short: last week 3 reps at 100, programmed 8 at 100', true]);
}
