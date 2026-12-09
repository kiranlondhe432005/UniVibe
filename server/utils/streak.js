/**
 * Daily coding streak utilities.
 * Rules:
 * - Solving 1 or more problems on a given day counts as 1 day for that date.
 * - Solving on consecutive calendar days increments streak by 1 per day.
 * - Missing 1 or more calendar days breaks the streak and resets it to 0.
 *   (So solving again after a break starts a new streak at 1.)
 */

function getLocalDateStr(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateToUtcMs(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return Date.UTC(year, month, day);
}

function diffCalendarDays(fromDateStr, toDateStr) {
  const fromMs = parseDateToUtcMs(fromDateStr);
  const toMs = parseDateToUtcMs(toDateStr);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / 86400000);
}

/**
 * Returns the currently valid streak for display/reading.
 * If the user has not solved a problem today or yesterday (diff > 1),
 * the streak is broken and returns 0.
 */
function getEffectiveStreak(streak, lastProblemSolvedDate, todayStr = getLocalDateStr()) {
  const current = Math.max(0, Number(streak) || 0);
  if (current === 0 || !lastProblemSolvedDate) return 0;
  const diff = diffCalendarDays(lastProblemSolvedDate, todayStr);
  if (diff === null || diff > 1) return 0;
  return current;
}

/**
 * Computes the updated streak when a problem is solved on `todayStr`.
 */
function computeNextStreak(currentStreak, lastProblemSolvedDate, todayStr = getLocalDateStr()) {
  const effective = getEffectiveStreak(currentStreak, lastProblemSolvedDate, todayStr);

  if (lastProblemSolvedDate === todayStr) {
    // Already solved at least one problem today: keep today's streak unchanged (at least 1).
    return {
      streak: Math.max(1, effective),
      lastProblemSolvedDate: todayStr,
      incremented: false,
    };
  }

  const diff = diffCalendarDays(lastProblemSolvedDate, todayStr);
  if (diff === 1 && effective > 0) {
    // Solved yesterday and solving today: extend consecutive streak by 1.
    return {
      streak: effective + 1,
      lastProblemSolvedDate: todayStr,
      incremented: true,
    };
  }

  // First time solving OR skipped at least 1 day (effective === 0): start at 1.
  return {
    streak: 1,
    lastProblemSolvedDate: todayStr,
    incremented: true,
  };
}

module.exports = {
  getLocalDateStr,
  diffCalendarDays,
  getEffectiveStreak,
  computeNextStreak,
};
