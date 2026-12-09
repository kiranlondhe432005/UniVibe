export function getLocalDateStr(date = new Date()) {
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

export function diffCalendarDays(fromDateStr, toDateStr) {
  const fromMs = parseDateToUtcMs(fromDateStr);
  const toMs = parseDateToUtcMs(toDateStr);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / 86400000);
}

export function getEffectiveStreak(streak, lastProblemSolvedDate, todayStr = getLocalDateStr()) {
  const current = Math.max(0, Number(streak) || 0);
  if (current === 0 || !lastProblemSolvedDate) return 0;
  const diff = diffCalendarDays(lastProblemSolvedDate, todayStr);
  if (diff === null || diff > 1) return 0;
  return current;
}

export function computeNextStreak(currentStreak, lastProblemSolvedDate, todayStr = getLocalDateStr()) {
  const effective = getEffectiveStreak(currentStreak, lastProblemSolvedDate, todayStr);

  if (lastProblemSolvedDate === todayStr) {
    return {
      streak: Math.max(1, effective),
      lastProblemSolvedDate: todayStr,
      incremented: false,
    };
  }

  const diff = diffCalendarDays(lastProblemSolvedDate, todayStr);
  if (diff === 1 && effective > 0) {
    return {
      streak: effective + 1,
      lastProblemSolvedDate: todayStr,
      incremented: true,
    };
  }

  return {
    streak: 1,
    lastProblemSolvedDate: todayStr,
    incremented: true,
  };
}
