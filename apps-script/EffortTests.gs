/**
 * EffortTests.gs — the RIR-gap rule (Rollover.gs: rirGap, rirRepChange, rirFlag, nextTarget): Target RIR vs Actual RIR decides
 * whether reps go up, hold or come down; pump, tendon and the rest come second. Pure.
 */

function runEffortTests() {
  var results = [];
  var check = function (name, actual, expected) {
    var a = JSON.stringify(actual), x = JSON.stringify(expected);
    results.push({ name: name, pass: a === x, detail: a === x ? '' : 'expected ' + x + ' got ' + a });
  };
  // A Log row: weight, reps per set, Target RIR, Actual RIR, optional ratings
  var row = function (weight, reps, target, actual, fb) {
    var r = [];
    for (var i = 0; i < LOG_HEADERS.length; i++) r.push('');
    r[0] = 'D'; r[SESSION_COLS.WEEK] = 1; r[SESSION_COLS.DAY] = 'Mon'; r[SESSION_COLS.EXERCISE] = 'Zork Curl';
    r[SESSION_COLS.ACTUAL_WEIGHT] = weight;
    reps.forEach(function (n, i) { r[SESSION_COLS.S1 + i] = n; });
    r[SESSION_COLS.RIR] = target; r[SESSION_COLS.ACTUAL_RIR] = actual;
    Object.keys(fb || {}).forEach(function (k) { r[SESSION_COLS[k]] = fb[k]; });
    return r;
  };
  var range = { min: 8, max: 12 };
  var next = function (r) { var t = nextTarget(r, range, false); return [t.action, t.weight, t.repTarget]; };

  check('gap: target minus actual; blank on either side counts as on target',
    [rirGap(row(50, [10], 3, 1)), rirGap(row(50, [10], 2, 3)), rirGap(row(50, [10], 3, '')), rirGap(row(50, [10], '', 1))], [2, -1, 0, 0]);

  // Below Rep Max: the gap decides the rep change
  check('on target (gap 0): +1 rep as before', next(row(50, [10, 10, 10], 2, 2)), ['hold', 50, 11]);
  check('1 easier (gap -1): +1 rep', next(row(50, [10, 10, 10], 2, 3)), ['hold', 50, 11]);
  check('2+ easier (gap -2): +2 reps', next(row(50, [10, 10, 10], 1, 3)), ['hold', 50, 12]);
  check('1 harder (gap 1): reps held (next week\'s lower RIR already asks for more)', next(row(50, [10, 10, 10], 2, 1)), ['hold', 50, 10]);
  check('2+ harder (gap 2): one rep fewer', next(row(50, [10, 10, 10], 3, 1)), ['hold', 50, 9]);
  check('2+ harder never goes under Rep Min', next(row(50, [8, 8, 8], 3, 0)), ['hold', 50, 8]);

  // Rep Max: the weight only goes up when the effort was on target or easier
  check('Rep Max on target -> weight up, reps to Rep Min (unchanged rule)', next(row(100, [12, 12, 12], 2, 2)), ['increase', 105, 8]);
  // Weight up at Rep Max: the rep target comes from the e1RM at the new weight and next week's Target RIR (repTargetAfterBump)
  var bump = function (r, nextRir) { var t = nextTarget(r, range, false, nextRir); return [t.action, t.weight, t.repTarget]; };
  check('bump: 100 x 12 at RIR 1, next RIR 1 -> 105 x 10 (the old rule gave 105 x 8, about RIR 3)', bump(row(100, [12, 12, 12], 1, 1), 1), ['increase', 105, 10]);
  check('bump: a lower next-week RIR asks for more reps; a higher one bottoms out at Rep Min + 1',
    [0, 1, 3].map(function (n) { return bump(row(100, [12, 12, 12], 1, 1), n)[2]; }), [11, 10, 9]);
  check('bump: easier than planned (Actual RIR 3) -> more reps next week', bump(row(100, [12, 12, 12], 2, 3), 2), ['increase', 105, 11]);
  check('bump: never above Rep Max', bump(row(100, [12, 12, 12], 2, 3), 0)[2], 12);
  check('bump: light lift, +2.5 lb is a big jump -> Rep Min + 1 floor, never Rep Min', bump(row(15, [12, 12, 12], 2, 2), 1), ['increase', 17.5, 9]);
  check('bump: blank Actual RIR counts as no reps left', bump(row(100, [12, 12, 12], 2, ''), 1), ['increase', 105, 9]);
  check('bump: no next-week RIR given (weight-only callers) -> Rep Min', bump(row(100, [12, 12, 12], 1, 1))[2], 8);
  check('Rep Max but 1 harder -> weight held, reps held at Rep Max', next(row(100, [12, 12, 12], 2, 1)), ['hold', 100, 12]);
  check('Rep Max but 2 harder -> weight held, one rep fewer', next(row(100, [12, 12, 12], 3, 1)), ['hold', 100, 11]);

  // Other ratings come second
  check('pump "none" adds its extra rep only when the RIR was on target',
    [next(row(50, [10, 10, 10], 2, 2, { PUMP: 'none' })), next(row(50, [10, 10, 10], 2, 1, { PUMP: 'none' }))], [['hold', 50, 12], ['hold', 50, 10]]);
  check('2+ easier with pump "none": +2, not +4', next(row(50, [10, 10, 10], 1, 3, { PUMP: 'none' })), ['hold', 50, 12]);
  check('tendon "bad" still overrides everything (maintenance)', next(row(50, [10, 10, 10], 1, 3, { TENDON: 'bad' }))[0], 'maintain');

  // Flags text and the planned week
  check('flag: none on target; reps held / one fewer; Rep Max noted',
    [rirFlag(0, 1, false), rirFlag(1, 0, false), rirFlag(2, -1, true)],
    ['', 'RIR: 1 under target last week, reps held', 'RIR: 2 under target last week, one rep fewer, weight not raised at Rep Max']);
  var lookup = buildMuscleLookup([['Zork Curl', 'Zorceps']]);
  var plan = planNextWeek([['Mon', 'Zork Curl', 3, 8, 12]], [row(50, [10, 10, 10], 3, 1)], lookup,
    { week: 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 });
  check('plan: harder-than-planned exercise is flagged and listed in the summary',
    [plan.rows[0][SESSION_COLS.REP_TARGET - 1], String(plan.rows[0][SESSION_COLS.FLAGS - 1]).indexOf('RIR: 2 under target') === 0, plan.summary.effort],
    [9, true, ['Zork Curl']]);
  var planUp = planNextWeek([['Mon', 'Zork Curl', 3, 8, 12]], [row(100, [12, 12, 12], 2, 2)], lookup,
    { week: 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 });
  check('plan: Rep Max reached -> 105 x 10 (e1RM 146.7 at next week\'s ladder RIR 2)',
    [planUp.rows[0][SESSION_COLS.REC_WEIGHT - 1], planUp.rows[0][SESSION_COLS.REP_TARGET - 1]], [105, 10]);
  var flagged = plan.rows[0][SESSION_COLS.FLAGS - 1];
  check('plan: the effort flag is not read as a deload week', isDeloadFlags(flagged), false);
  return results;
}
