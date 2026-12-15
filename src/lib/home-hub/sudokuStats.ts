/** Daily play streak for Sudoku. Pure functions; storage lives in useSudoku. */
export interface SudokuStats {
  /** Last day (YYYY-MM-DD, local) the player made a move or won. */
  lastPlayed: string | null;
  streak: number;
  best: number;
  daysPlayed: number;
  wins: number;
  /** Fastest solve in seconds per difficulty. */
  bestTimes: Partial<Record<"easy" | "medium" | "hard", number>>;
}

export const EMPTY_STATS: SudokuStats = {
  lastPlayed: null,
  streak: 0,
  best: 0,
  daysPlayed: 0,
  wins: 0,
  bestTimes: {},
};

export function localDay(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Whole days from `a` to `b` (both YYYY-MM-DD). */
export function dayDiff(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y!, m! - 1, d!);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Records that the player played on `today`; a missed day resets the streak. */
export function markPlayed(s: SudokuStats, today: string): SudokuStats {
  if (s.lastPlayed === today) return s;
  const gap = s.lastPlayed ? dayDiff(s.lastPlayed, today) : Infinity;
  if (gap < 0) return s; // clock moved back — keep what we have
  const streak = gap === 1 ? s.streak + 1 : 1;
  return {
    ...s,
    lastPlayed: today,
    streak,
    best: Math.max(s.best, streak),
    daysPlayed: s.daysPlayed + 1,
  };
}

export function recordWin(
  s: SudokuStats,
  today: string,
  difficulty: "easy" | "medium" | "hard",
  seconds: number,
): SudokuStats {
  const played = markPlayed(s, today);
  const prev = played.bestTimes[difficulty];
  return {
    ...played,
    wins: played.wins + 1,
    bestTimes: {
      ...played.bestTimes,
      [difficulty]: prev === undefined ? seconds : Math.min(prev, seconds),
    },
  };
}

/** Streak still counts today if the last play was today or yesterday. */
export function liveStreak(s: SudokuStats, today: string): number {
  if (!s.lastPlayed) return 0;
  const gap = dayDiff(s.lastPlayed, today);
  return gap === 0 || gap === 1 ? s.streak : 0;
}

export function normalizeStats(raw: unknown): SudokuStats {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const n = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  const bt =
    r.bestTimes && typeof r.bestTimes === "object" ? (r.bestTimes as Record<string, unknown>) : {};
  const bestTimes: SudokuStats["bestTimes"] = {};
  for (const k of ["easy", "medium", "hard"] as const) if (n(bt[k])) bestTimes[k] = n(bt[k]);
  return {
    lastPlayed:
      typeof r.lastPlayed === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.lastPlayed)
        ? r.lastPlayed
        : null,
    streak: n(r.streak),
    best: Math.max(n(r.best), n(r.streak)),
    daysPlayed: n(r.daysPlayed),
    wins: n(r.wins),
    bestTimes,
  };
}
