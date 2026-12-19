const CYCLE_MONTHS = Object.freeze({ monthly: 1, quarterly: 3, yearly: 12 });

/** Rounds a non-negative number to `decimals` decimal places. */
function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Round to 2 decimal places. Use at output boundaries only. */
function round2(value) {
  return roundTo(value, 2);
}

/** Monthly equivalent of a cost for a billing cycle (unrounded). */
function toMonthly(cost, cycle) {
  const months = CYCLE_MONTHS[cycle];
  if (!months) throw new Error(`Unknown billing cycle: ${cycle}`);
  return cost / months;
}

/**
 * Classifies a budget from unrounded monthly spend and limit.
 *   ratio < 0.8        -> ok
 *   0.8 <= ratio <= 1  -> warning
 *   ratio > 1          -> exceeded
 * The ratio is rounded to 6 decimal places before classification to guard
 * against floating-point noise exactly at the thresholds.
 */
function classifyBudget(spend, limit) {
  const rawRatio = spend / limit;
  const ratio = roundTo(rawRatio, 6);
  let status = 'ok';
  if (ratio > 1) status = 'exceeded';
  else if (ratio >= 0.8) status = 'warning';
  return { status, ratio, percentUsed: round2(rawRatio * 100) };
}

module.exports = { CYCLE_MONTHS, roundTo, round2, toMonthly, classifyBudget };
