/**
 * SubstituteTests.gs — a lift done at another weight than its Rec Weight is counted as the effort-equivalent at the Rec Weight
 * (Substitute.gs: substituteEquivalent, translateSubstitutes, substituteFlag), so the plan stays on its own track. Pure.
 */

function runSubstituteTests() {
  var results = [];
  var check = function (name, actual, expected) {
    var a = JSON.stringify(actual), x = JSON.stringify(expected);
    results.push({ name: name, pass: a === x, detail: a === x ? '' : 'expected ' + x + ' got ' + a });
  };
  // A Log row: Rec Weight, Actual Weight, reps per set, Actual RIR (Target RIR 2, Rep Target 10, 3 sets)
  var row = function (rec, actual, reps, actualRir) {
    var r = [];
    for (var i = 0; i < LOG_HEADERS.length; i++) r.push('');
    r[0] = 'D'; r[SESSION_COLS.WEEK] = 1; r[SESSION_COLS.DAY] = 'Mon'; r[SESSION_COLS.EXERCISE] = 'Zork Curl';
    r[SESSION_COLS.SETS] = 3; r[SESSION_COLS.REC_WEIGHT] = rec; r[SESSION_COLS.REP_TARGET] = 10; r[SESSION_COLS.RIR] = 2;
    r[SESSION_COLS.ACTUAL_WEIGHT] = actual; r[SESSION_COLS.ACTUAL_RIR] = actualRir;
    reps.forEach(function (n, i) { r[SESSION_COLS.S1 + i] = n; });
    return r;
  };
  var repsOf = function (r) { return SESSION_REP_COLS.map(function (c) { return r[c]; }).filter(function (v) { return v !== ''; }); };
  var t = function (r) { var s = substituteEquivalent(r); return s ? [s.row[SESSION_COLS.ACTUAL_WEIGHT], repsOf(s.row)] : null; };

  // Effort-equivalent translation (Epley e1RM with the logged RIR)
  check('lighter substitute: 90 x 12 at RIR 2 (rec 100) is about 100 x 8, weaker on this equipment', t(row(100, 90, [12, 12, 12], 2)), [100, [8, 8, 8]]);
  check('heavier substitute: 105 x 8 at RIR 2 (rec 100) is 100 x 10, exactly the plan', t(row(100, 105, [8, 8, 8], 2)), [100, [10, 10, 10]]);
  check('each set is translated on its own', t(row(100, 90, [12, 10, 8], 2))[1], [8, 6, 4]);
  check('flag says what was used, for what, and how it was counted',
    substituteFlag(row(100, 90, [12, 12, 12], 2)), 'Substitute: 90 used for 100, counted as 100 x 8 at RIR 2');
  check('the flag is not read as a deload week', isDeloadFlags(substituteFlag(row(100, 90, [12, 12, 12], 2))), false);

  // Nothing to translate
  check('same weight, no Rec Weight (week 1), no weight, no reps: no translation',
    [row(100, 100, [10, 10, 10], 2), row('', 90, [10, 10, 10], 2), row(100, '', [10, 10, 10], 2), row(100, 90, [], 2)].map(substituteEquivalent), [null, null, null, null]);
  check('Actual RIR enters the estimate: blank counts as 0 left (8), 6 left gives 7', [t(row(100, 90, [12, 12, 12], ''))[1][0], t(row(100, 90, [12, 12, 12], 6))[1][0]], [8, 7]);

  // Too far apart to compare: the row is used as logged (the plan rebases to it) and says so
  var far = row(100, 50, [5, 5, 5], 0);
  var farResult = substituteEquivalent(far);
  check('50 for 100 has no equivalent: row unchanged, flag says next week starts from 50',
    [farResult.row === far, farResult.flag], [true, 'Substitute: 50 used for 100 is too far apart to compare; next week starts from 50']);

  // Translating twice changes nothing; the Log row itself is never touched
  var once = translateSubstitutes([row(100, 90, [12, 12, 12], 2)]);
  check('idempotent: a translated row is not translated again', translateSubstitutes(once), once);
  var original = row(100, 90, [12, 12, 12], 2);
  translateSubstitutes([original]);
  check('the input row keeps what was lifted', [original[SESSION_COLS.ACTUAL_WEIGHT], repsOf(original)], [90, [12, 12, 12]]);

  // Planning: the plan stays on the Rec Weight track
  var lookup = buildMuscleLookup([['Zork Curl', 'Zorceps']]);
  var prog = [['Mon', 'Zork Curl', 3, 8, 12]];
  var settings = { week: 1, rirLadder: [3, 2, 1, 0], repMin: 8, repMax: 12 };
  var cellOf = function (plan, key) { return plan.rows[0][SESSION_COLS[key] - 1]; };
  var lighter = planNextWeek(prog, [row(100, 90, [12, 12, 12], 2)], lookup, settings);
  check('plan: 90 x 12 for a 100 x 10 plan -> stays at 100 (not 95), reps 8 + 1',
    [cellOf(lighter, 'REC_WEIGHT'), cellOf(lighter, 'REP_TARGET'), lighter.summary.increase.length, lighter.summary.hold.length], [100, 9, 0, 1]);
  check('plan: the Flags column says how it was counted, and the summary lists it',
    [cellOf(lighter, 'FLAGS'), lighter.summary.substitute], ['Substitute: 90 used for 100, counted as 100 x 8 at RIR 2', ['Zork Curl']]);
  var heavier = planNextWeek(prog, [row(100, 105, [8, 8, 8], 2)], lookup, settings);
  check('plan: 105 x 8 for a 100 x 10 plan -> counted as on plan, 100 x 11 next', [cellOf(heavier, 'REC_WEIGHT'), cellOf(heavier, 'REP_TARGET')], [100, 11]);
  var big = planNextWeek(prog, [row(100, 105, [12, 12, 12], 2)], lookup, settings);
  check('plan: 105 x 12 counts as 100 x 14, past Rep Max -> weight up to 105 on the track, reps from the e1RM',
    [cellOf(big, 'REC_WEIGHT'), cellOf(big, 'REP_TARGET'), big.summary.increase.length], [105, 12, 1]);
  var plain = planNextWeek(prog, [row(100, 100, [10, 10, 10], 2)], lookup, settings);
  check('plan: the recommended weight itself leaves no substitute flag', [cellOf(plain, 'FLAGS'), plain.summary.substitute], ['', []]);
  var rebased = planNextWeek(prog, [row(100, 50, [5, 5, 5], 0)], lookup, settings);
  check('plan: too far apart -> flagged and read as logged, so the Short weeks check sees 50 x 5 against the 100 x 10 plan',
    [String(cellOf(rebased, 'FLAGS')).indexOf('too far apart') > -1, rebased.summary.short.length], [true, 1]);

  // The other readers of the Log
  var deload = planDeloadWeek(prog, [row(100, 90, [12, 12, 12], 2)], lookup, settings);
  check('deload: holds the Rec Weight equivalent (100 x 8), not the substitute', [cellOf(deload, 'REC_WEIGHT'), cellOf(deload, 'REP_TARGET')], [100, 8]);
  var carry = planCarryWeights(prog, [row(100, 90, [12, 12, 12], 2)], settings);
  check('new mesocycle: carries 100 (the track), not a bump from the substitute 90',
    [carry.overrides['mon|zork curl'].weight, carry.bumped], [100, []]);
  var stalled = exerciseStallStreak([{ week: 1, row: translateSubstitutes([row(100, 100, [10, 10, 10], 2)])[0] },
    { week: 2, row: translateSubstitutes([row(100, 90, [12, 12, 12], 2)])[0] }]);
  check('stall check compares Rec Weight equivalents: 100 x 10, then 90 x 12 (= 100 x 8) is one week without gain', stalled, 1);
  return results;
}
