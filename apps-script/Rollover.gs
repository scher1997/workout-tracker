/**
 * Rollover.gs — progression rules and Complete Week.
 * Rules and planNextWeek() are pure (no SpreadsheetApp) so they run under Node tests.
 * completeWeek() is the sheet-facing wrapper (menu item + phone checkbox).
 * Tune the numbers in PROGRESSION (Config.gs).
 */

function roundToStep(x, step) {
  return Math.round(x / step) * step;
}

/** Reps for a Log row: average of the sets entered, rounded; null if none. */
function performedReps(logRow) {
  var sum = 0, n = 0;
  SESSION_REP_COLS.forEach(function (c) {
    var v = parseNumber(logRow[c]); // Log column 1 is Date, so Session column c sits at index c
    if (v !== null) { sum += v; n++; }
  });
  return n ? Math.round(sum / n) : null;
}

/** Next weight when going up: +5%, nearest 2.5, never less than the minimum bump. */
function bumpedWeight(weight) {
  var step = roundToStep(weight * PROGRESSION.increasePct, PROGRESSION.weightStep);
  return weight + Math.max(PROGRESSION.minBump, step);
}

/** Reps at newWeight that match prevWeight x prevReps volume, at most the ceiling (the row's Rep Max). */
function matchReps(prevWeight, prevReps, newWeight, ceiling) {
  if (!(newWeight > 0)) return null;
  var reps = Math.round(prevWeight * prevReps / newWeight);
  return Math.max(1, Math.min(reps, ceiling));
}

/** Target RIR minus Actual RIR of a Log row: positive = the sets were harder than planned. 0 when either is blank. */
function rirGap(logRow) {
  var target = parseNumber(logRow[SESSION_COLS.RIR]);
  var actual = parseNumber(logRow[SESSION_COLS.ACTUAL_RIR]);
  return target === null || actual === null ? 0 : target - actual;
}

/**
 * Reps added to (or taken from) last week's reps on the 'hold' path. The RIR gap decides first: harder than planned by
 * rirEaseGap+ -> -rirEaseReps, by rirHoldGap -> 0 (repeat the reps; next week's lower ladder RIR already asks for more).
 * On target or easier -> the pump bump (+1, +2 for "none"), at least +rirEasyBump when Actual RIR was rirEasyGap+ above target.
 */
function rirRepChange(logRow, gap) {
  if (gap >= PROGRESSION.rirEaseGap) return -PROGRESSION.rirEaseReps;
  if (gap >= PROGRESSION.rirHoldGap) return 0;
  var bump = pumpRepBump(logRow[SESSION_COLS.PUMP]);
  return -gap >= PROGRESSION.rirEasyGap ? Math.max(bump, PROGRESSION.rirEasyBump) : bump;
}

/**
 * Rep Target for the week after the weight goes up at Rep Max: the reps that should leave nextRir (next week's Target RIR) in
 * the tank at newWeight. Epley e1RM from last week's weight, reps and Actual RIR (as reducedWeight, Shortfall.gs), solved for
 * the reps to failure at newWeight, minus nextRir. At least Rep Min + 1 (the weight just went up, so never a reset to Rep Min),
 * at most Rep Max. nextRir null/undefined (a caller that only wants the weight) -> Rep Min.
 */
function repTargetAfterBump(logRow, newWeight, range, nextRir) {
  if (nextRir === null || nextRir === undefined) return range.min;
  var rir = parseNumber(logRow[SESSION_COLS.ACTUAL_RIR]);
  var e1rm = estimatedOneRepMax(parseNumber(logRow[SESSION_COLS.ACTUAL_WEIGHT]), performedReps(logRow) + (rir === null || rir < 0 ? 0 : rir));
  var repsToFailure = (e1rm / newWeight - 1) * SHORTFALL.e1rmDivisor;
  return Math.min(Math.max(Math.round(repsToFailure - nextRir), range.min + 1), range.max);
}

/** Flags text for a week that was harder than planned, '' otherwise. */
function rirFlag(gap, change, atMax) {
  if (gap < PROGRESSION.rirHoldGap) return '';
  return FEEDBACK.flags.effortPrefix + ' ' + gap + ' under target last week, '
    + (change < 0 ? 'one rep fewer' : 'reps held') + (atMax ? ', weight not raised at Rep Max' : '');
}

/**
 * Next week's weight and rep target from one Log row. Double progression: reps first, weight second, with effort
 * (the RIR gap, rirGap) deciding before the other ratings.
 * Below Rep Max the weight is held and the rep target moves by rirRepChange (at most Rep Max, at least Rep Min). Once the
 * performed reps reach Rep Max AND the RIR was on target or easier, the weight goes up one step and the rep target is
 * what keeps next week at nextRir (repTargetAfterBump). Reaching Rep Max at a harder effort than planned holds the weight instead.
 * carryOnly: the row is from an earlier week (exercise skipped since) -> repeat it, no progression.
 * nextRir: next week's Target RIR; leave it out when only the weight matters (planCarryWeights).
 * Feedback (Feedback.gs): bad tendon -> 'maintain' (weight and reps held, caller drops a set) overrides everything.
 * Returns {action: 'increase'|'hold'|'carry'|'maintain', weight, repTarget, label, rirGap, repChange}
 * or null if the row has no usable weight/reps.
 */
function nextTarget(logRow, range, carryOnly, nextRir) {
  var weight = parseNumber(logRow[SESSION_COLS.ACTUAL_WEIGHT]);
  var reps = performedReps(logRow);
  if (weight === null || weight <= 0 || reps === null) return null;
  var ceiling = range.max;
  var name = cleanName(logRow[SESSION_COLS.EXERCISE]);
  if (isMaintenance(logRow)) {
    return { action: 'maintain', weight: weight, repTarget: Math.min(Math.max(reps, range.min), ceiling), label: name };
  }
  if (carryOnly) {
    return { action: 'carry', weight: weight, repTarget: Math.min(Math.max(reps, range.min), ceiling), label: name };
  }
  var gap = rirGap(logRow);
  if (reps >= range.max && gap < PROGRESSION.rirHoldGap) {
    var up = bumpedWeight(weight);
    return { action: 'increase', weight: up, repTarget: repTargetAfterBump(logRow, up, range, nextRir), label: name + ' ' + weight + '→' + up, rirGap: gap, repChange: 0 };
  }
  var change = rirRepChange(logRow, gap);
  return { action: 'hold', weight: weight, repTarget: Math.min(Math.max(reps + change, range.min), ceiling), label: name,
    rirGap: gap, repChange: change, atMax: reps >= range.max };
}

/** Empty plan summary: exercise names per bucket, plus the deload advice once planNextWeek has counted stalls. */
function newSummary() {
  return { increase: [], hold: [], carry: [], fresh: [], maintain: [], technique: [], swap: [], stalled: [], deload: [], short: [],
    effort: [], substitute: [], deloadAdvice: null };
}

/** Latest Log entry per day|exercise up to maxWeek: {overrideKey: {week, row}}. Later rows win ties. */
function latestEntries(logRows, maxWeek) {
  var out = {};
  logRows.forEach(function (r) {
    var week = parseNumber(r[SESSION_COLS.WEEK]);
    if (week === null || week > maxWeek) return;
    var key = overrideKey(r[SESSION_COLS.DAY], r[SESSION_COLS.EXERCISE]);
    if (!out[key] || week >= out[key].week) out[key] = { week: week, row: r };
  });
  return out;
}

/**
 * Plan the Session for settings.week + 1 from Program + Log.
 * settings: {week (the week just finished), rirLadder, repMin, repMax}
 * Exercises logged this week progress; ones last logged earlier repeat that weight;
 * ones never logged get a blank weight (typed in Actual Weight).
 * Feedback adds: maintenance sets (tendon) and Flags text (maintenance, technique check, swap).
 * Deload (Deload.gs) adds: stall flags per exercise and a deload recommendation in the summary;
 * deload weeks in the Log are ignored (progression resumes from the last working week).
 * settings.deload true -> plan a deload week instead (planDeloadWeek).
 * Returns planSessionRows' result plus {week, summary} (see newSummary).
 */
function planNextWeek(programRows, logRows, lookup, settings) {
  if (settings.deload) return planDeloadWeek(programRows, logRows, lookup, settings);
  var rawLogRows = logRows;
  logRows = translateSubstitutes(rawLogRows);   // a lift done at another weight counts as its Rec Weight equivalent (Substitute.gs)
  var working = withoutDeload(logRows);
  var rawLatest = latestEntries(withoutDeload(rawLogRows), settings.week);   // as lifted: the Flags note describes it
  var workingWeek = lastWorkingWeek(logRows, settings.week);
  var lastDeload = lastDeloadWeek(logRows, settings.week);
  var latest = latestEntries(working, settings.week);
  var overrides = {};
  var summary = newSummary();
  var logged = 0;
  var shortCfg = shortfallConfig(settings);   // Shortfall.gs
  var nextRir = rirForWeek(settings.rirLadder, workingWeekNumber(logRows, settings.week + 1));
  programRows.forEach(function (r) {
    var exercise = cleanName(r[1]);
    if (!exercise) return;
    var key = overrideKey(r[0], exercise);
    if (overrides[key]) return; // duplicate Program rows share one result
    var found = latest[key];
    var range = rowRepRange(r, settings);
    var res = found ? nextTarget(found.row, range, found.week < workingWeek, nextRir) : null;
    if (!res) { summary.fresh.push(exercise); return; }
    logged++;
    var ov = { weight: res.weight, repTarget: res.repTarget };
    var flags = [];
    var substituted = res.action === 'carry' ? '' : substituteFlag(rawLatest[key].row);
    if (substituted) {   // done at another weight than the Rec Weight: say how it was counted
      flags.push(substituted);
      summary.substitute.push(exercise);
    }
    if (res.action === 'maintain') {
      ov.sets = maintenanceSets(toPosInt(r[2], DEFAULTS.sets));
      flags.push(FEEDBACK.flags.maintain);
    }
    var effort = res.action === 'hold' ? rirFlag(res.rirGap, res.repChange, res.atMax) : '';
    if (effort) {   // harder than planned: say why the reps did not go up
      flags.push(effort);
      summary.effort.push(exercise);
    }
    if (res.action === 'hold') {   // a week far under the program: tell the user, and lower the weight if it was too heavy for the range
      var sf = shortfallCheck(found.row, range, shortCfg);
      if (sf && sf.short) {
        var lowered = shortCfg.adjust && sf.belowMin ? reducedWeight(sf, range.min, nextRir) : null;
        if (lowered !== null) { ov.weight = lowered; ov.repTarget = range.min; }
        flags.push(shortfallFlag(sf, lowered));
        summary.short.push(shortfallLabel(exercise, sf, lowered));
      }
    }
    var history = exerciseHistory(working, key, settings.week);
    var connection = connectionAction(history);
    if (connection) {
      summary[connection].push(exercise);
      flags.push(FEEDBACK.flags[connection]);
    }
    var stall = exerciseStallStreak(history.filter(function (h) { return h.week > lastDeload; }));
    if (stall >= DELOAD.stallWeeks) {
      summary.stalled.push(exercise);
      flags.push(stalledFlag(stall));
    }
    ov.flags = flags.join(' | ');
    overrides[key] = ov;
    summary[res.action].push(res.label);
  });
  summary.deloadAdvice = { stalled: summary.stalled.length, logged: logged,
    recommended: deloadRecommendation(summary.stalled.length, logged) };
  var next = { week: settings.week + 1, rirLadder: settings.rirLadder, repMin: settings.repMin, repMax: settings.repMax,
    rirWeek: workingWeekNumber(logRows, settings.week + 1),   // a mid-meso deload week uses no ladder step
    cardioRows: settings.cardioRows, cardio: settings.cardio };
  var plan = planSessionRows(programRows, lookup, next, overrides);
  plan.week = next.week;
  plan.summary = summary;
  return plan;
}

/** New Rep Target after Rec Weight is overridden: volume-match last week's Log row. Null if no history. */
function recalcRepTarget(prevLogRow, newWeight, repMax) {
  var weight = parseNumber(prevLogRow[SESSION_COLS.ACTUAL_WEIGHT]);
  var reps = performedReps(prevLogRow);
  if (weight === null || weight <= 0 || reps === null) return null;
  return matchReps(weight, reps, newWeight, repMax);
}

/** "8–12" -> {min: 8, max: 12}; null if unreadable. */
function parseRepRange(text) {
  var m = String(text == null ? '' : text).match(/(\d+)\s*[–-]\s*(\d+)/);
  return m ? { min: Number(m[1]), max: Number(m[2]) } : null;
}

/** All non-empty Log body rows, as code rows [Date, ...Session, Secondary, Tertiary] (see LogLayout.gs). */
function readLogRows(logSheet) {
  var last = lastDataRow(logSheet, LOG_HEADERS.length);
  if (last < 2) return [];
  return logSheet.getRange(2, 1, last - 1, LOG_HEADERS.length).getValues().map(logRowFromSheet);
}

/**
 * Called from the onEdit trigger: when Rec Weight on Session is edited, re-derive Rep Target
 * so weight x reps matches what was logged for that exercise in the previous week.
 * oldValue (single-cell edits): re-typing the same weight changes nothing.
 */
function recalcRepsForWeightEdit(range, oldValue) {
  var col = SESSION_COLS.REC_WEIGHT;
  if (col < range.getColumn() || col >= range.getColumn() + range.getNumColumns()) return;
  var first = Math.max(range.getRow(), 2);
  if (range.getLastRow() < first) return;
  var sh = range.getSheet();
  var ss = sh.getParent();
  var rows = sh.getRange(first, 1, range.getLastRow() - first + 1, SESSION_HEADERS.length).getValues();
  var logRows = null, byWeek = {}, defaultMax = null, updated = 0;
  rows.forEach(function (row, i) {
    var week = parseNumber(row[SESSION_COLS.WEEK - 1]);
    var weight = parseNumber(row[col - 1]);
    if (week === null || weight === null || !cleanName(row[SESSION_COLS.EXERCISE - 1])) return;
    if (isCardioRow(row)) return;   // Rec Weight holds minutes on a cardio row: no rep volume to match
    if (range.getNumRows() === 1 && range.getNumColumns() === 1 && parseNumber(oldValue) === weight) return;
    if (!logRows) logRows = readLogRows(ss.getSheetByName(TABS.LOG));
    if (!byWeek[week]) byWeek[week] = latestEntries(logRows, week - 1);
    var prev = byWeek[week][overrideKey(row[SESSION_COLS.DAY - 1], row[SESSION_COLS.EXERCISE - 1])];
    if (!prev) return;
    var rr = parseRepRange(row[SESSION_COLS.REP_RANGE - 1]);
    if (!rr) {
      if (defaultMax === null) defaultMax = readSettings(ss).repMax;
      rr = { max: defaultMax };
    }
    var reps = recalcRepTarget(prev.row, weight, rr.max);
    if (reps === null) return;
    sh.getRange(first + i, SESSION_COLS.REP_TARGET).setValue(reps);
    followRepTarget(sh, first + i, row, reps);   // prefilled sets still on the old target follow it
    updated++;
  });
  if (updated) ss.toast('Rep Target recalculated for ' + updated + ' exercise(s) to match last week\'s volume.', 'Workout Tracker', 4);
}

/**
 * Roll the tracker to the next week: log anything completed, build next week's Session
 * from Log + Program, and advance Settings > Current week. Only runs when asked.
 * opts.interactive (default true): menu asks first; the phone checkbox cannot, so it just runs
 * (it refuses instead when there is nothing logged for the week, which also blocks double-ticks).
 */
function completeWeek(opts) {
  var interactive = !opts || opts.interactive !== false;
  var ss = SpreadsheetApp.getActive();
  var session = ss.getSheetByName(TABS.SESSION);
  var program = ss.getSheetByName(TABS.PROGRAM);
  var map = ss.getSheetByName(TABS.MAP);
  var log = ss.getSheetByName(TABS.LOG);
  if (!session || !program || !map || !log) {
    setStatus(ss, 'Run Setup first (Workout menu > Set up workbook).');
    return { ok: false };
  }
  var refuse = function (msg) { setStatus(ss, msg); ss.toast(msg, 'Workout Tracker', 6); return { ok: false, message: msg }; };

  var timer = stageTimer('completeWeek');
  var settings = readSettings(ss);
  settings.cardioRows = readCardioRows(ss);
  var onDeload = sessionIsDeload(session);
  // Mesocycle length counts working weeks: a mid-meso deload week does not use one.
  // Completing the last working week appends a deload week (Settings toggle); that deload week ends the meso.
  var done = workingWeeksDone(readLogRows(log), settings.week, onDeload);
  var deloadNext = done === settings.mesoWeeks && settings.deloadAtEnd && !onDeload;
  if (done >= settings.mesoWeeks && !deloadNext) {
    return refuse(onDeload
      ? 'Week ' + settings.week + ' was the deload week, so the mesocycle is complete.'
        + ' Pick "Start New Mesocycle" in the Settings Action list (archives the Log), or raise "Mesocycle length" to keep going.'
      : 'Week ' + settings.week + ' was working week ' + done + ', the last of ' + settings.mesoWeeks
        + '. Raise "Mesocycle length" in Settings to keep going, or turn on "Deload after last week".');
  }
  var progRows = program.getLastRow() > 1
    ? program.getRange(2, 1, program.getLastRow() - 1, PROGRAM_HEADERS.length).getValues() : [];
  if (!progRows.some(function (r) { return cleanName(r[1]); })) {
    return refuse('Program has no exercises. Add rows to Program first.');
  }
  var loggedThisWeek = function (rows) {
    return rows.some(function (r) { return parseNumber(r[SESSION_COLS.WEEK]) === settings.week; });
  };
  var pending = countUnlogged(ss);
  var gaps = weekGaps(readSessionBody(session));
  if (gaps.unfinished.length) return refuse(unfinishedMessage(gaps));   // started exercises must be finished first
  var warning = gapWarning(gaps);   // untouched exercises only warn: the rest of the week is logged and rolled
  if (!pending && !loggedThisWeek(readLogRows(log))) {
    return refuse('Nothing logged for week ' + settings.week + ' yet. Fill in Pump, Tendon and Connection for the exercises you did, then try again.');
  }

  if (interactive) {
    var ui = SpreadsheetApp.getUi();
    var msg = (pending ? pending + ' completed exercise(s) will be logged first.\n\n' : '')
      + (warning ? warning + '\n\n' : '')
      + 'Build week ' + (settings.week + 1) + ' and replace the Session tab?';
    if (ui.alert('Complete week ' + settings.week + '?', msg, ui.ButtonSet.YES_NO) !== ui.Button.YES) return { ok: false, cancelled: true };
  }

  timer.mark('checks');
  if (pending) withSummaryPaused(function () { completeSession({ interactive: false }); });   // one refresh at the end
  timer.mark('log pending');
  var mapRows = map.getLastRow() > 1 ? map.getRange(2, 1, map.getLastRow() - 1, 2).getValues() : [];
  settings.deload = deloadNext;
  var plan = planNextWeek(progRows, readLogRows(log), buildMuscleLookup(mapRows), settings);
  timer.mark('plan');
  writeSession(session, plan.rows);
  ss.getSheetByName(TABS.SETTINGS).getRange(SETTINGS_ROWS.WEEK, 2).setValue(plan.week);

  var s = plan.summary;
  var notes = [deloadNext
    ? 'Week ' + plan.week + ' is a deload week: half sets, weight held, target RIR ' + DELOAD.rir + '.'
    : 'Week ' + plan.week + ' ready (target RIR ' + plan.rir + ').'];
  if (warning) notes.push(warning);
  if (s.increase.length) notes.push('Weight up: ' + s.increase.join(', ') + '.');
  if (s.hold.length) notes.push(s.hold.length + ' same weight' + (s.effort.length ? '' : ', more reps') + '.');
  if (s.effort.length) notes.push('Harder than planned (Actual RIR under target), reps held or one fewer: ' + s.effort.join(', ') + '.');
  if (s.substitute.length) notes.push('Done at another weight than recommended, counted as the equivalent at the Rec Weight (see Flags): ' + s.substitute.join(', ') + '.');
  if (s.maintain.length) notes.push('Tendon maintenance (weight held, one set fewer): ' + s.maintain.join(', ') + '.');
  if (s.short.length) {
    var anyLowered = s.short.some(function (l) { return l.indexOf('→') > -1; });
    notes.push(anyLowered
      ? 'Fell well short of the program (arrow = weight lowered for next week): ' + s.short.join(', ') + '.'
      : 'Fell well short of the program, consider easing it on the Program tab: ' + s.short.join(', ') + '.');
  }
  if (s.technique.length) notes.push('Technique check: ' + s.technique.join(', ') + '.');
  if (s.swap.length) notes.push('Consider swapping: ' + s.swap.join(', ') + '.');
  if (s.stalled.length) notes.push('Stalled ' + DELOAD.stallWeeks + '+ weeks: ' + s.stalled.join(', ') + '.');
  if (s.deloadAdvice && s.deloadAdvice.recommended) {
    notes.push('Deload recommended (' + s.deloadAdvice.stalled + ' of ' + s.deloadAdvice.logged
      + ' exercises stalled). Pick "Deload this week" in the Settings Action list to convert this week.');
  }
  if (s.carry.length) notes.push('Not logged this week, repeated: ' + s.carry.join(', ') + '.');
  if (s.fresh.length) notes.push('No log history, type the weight in Actual Weight: ' + s.fresh.join(', ') + '.');
  if (plan.unknown.length) notes.push('Not in Exercise Map: ' + plan.unknown.join(', ') + '.');
  notes = notes.concat(plan.warnings);
  setStatus(ss, notes.join(' '));
  ss.toast(notes[0], 'Workout Tracker', 5);
  timer.mark('write session + status');
  refreshSummarySafe(ss);
  timer.mark('summary + chart');
  timer.done();
  return { ok: true, week: plan.week, summary: s, gaps: gaps };
}
