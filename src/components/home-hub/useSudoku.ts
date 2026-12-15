import { useCallback, useEffect, useState } from "react";
import {
  clearNotesAfterPlace,
  emptyNotes,
  generatePuzzle,
  isSolved,
  normalizeNotes,
  toggleNote,
  type Difficulty,
  type Grid,
  type Notes,
} from "@/lib/home-hub/sudoku";
import {
  EMPTY_STATS,
  liveStreak,
  localDay,
  markPlayed,
  normalizeStats,
  recordWin,
  type SudokuStats,
} from "@/lib/home-hub/sudokuStats";

export interface SudokuSave {
  puzzle: Grid;
  solution: Grid;
  grid: Grid;
  notes: Notes;
  difficulty: Difficulty;
  mistakes: number;
  hints: number;
  seconds: number;
  won: boolean;
  /** The win was already added to the stats (so reloading doesn't count it twice). */
  counted?: boolean;
}

const KEY = "ppr.sudoku";
const STATS_KEY = "ppr.sudoku.stats";
export const MAX_MISTAKES = 3;

function fresh(difficulty: Difficulty): SudokuSave {
  const p = generatePuzzle(difficulty);
  return {
    ...p,
    grid: [...p.puzzle],
    notes: emptyNotes(),
    mistakes: 0,
    hints: 0,
    seconds: 0,
    won: false,
  };
}

export function loadSudoku(): SudokuSave | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SudokuSave;
    if (!Array.isArray(s.grid) || s.grid.length !== 81) return null;
    // Saves from before pencil marks existed have no notes.
    return { ...s, notes: normalizeNotes(s.notes), counted: s.counted ?? s.won };
  } catch {
    return null;
  }
}

export function loadSudokuStats(): SudokuStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    return raw ? normalizeStats(JSON.parse(raw)) : EMPTY_STATS;
  } catch {
    return EMPTY_STATS;
  }
}

export function sudokuStatusText(): string {
  const s = loadSudoku();
  const streak = liveStreak(loadSudokuStats(), localDay());
  const tail = streak > 0 ? ` · 🔥 ${streak} ngày` : "";
  if (!s || s.won) return `Bắt đầu ván mới${tail}`;
  const left = s.grid.filter((v) => v === 0).length;
  return `Đang dở · còn ${left} ô${tail}`;
}

/** Game state for one Sudoku board, saved so closing the window keeps progress. */
export function useSudoku(active: boolean) {
  const [game, setGame] = useState<SudokuSave>(() => loadSudoku() ?? fresh("easy"));
  const [stats, setStats] = useState<SudokuStats>(loadSudokuStats);
  const lost = game.mistakes >= MAX_MISTAKES;

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(game));
    } catch {
      /* storage unavailable */
    }
  }, [game]);

  useEffect(() => {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
      /* storage unavailable */
    }
  }, [stats]);

  // A finished board adds one win (and keeps the daily streak) exactly once.
  useEffect(() => {
    if (!game.won || game.counted) return;
    setStats((s) => recordWin(s, localDay(), game.difficulty, game.seconds));
    setGame((g) => ({ ...g, counted: true }));
  }, [game.won, game.counted, game.difficulty, game.seconds]);

  const played = useCallback(() => setStats((s) => markPlayed(s, localDay())), []);

  // Timer only runs while the board is open and the game is in progress.
  useEffect(() => {
    if (!active || game.won || lost) return;
    const t = setInterval(() => setGame((g) => ({ ...g, seconds: g.seconds + 1 })), 1000);
    return () => clearInterval(t);
  }, [active, game.won, lost]);

  const newGame = useCallback((d: Difficulty) => setGame(fresh(d)), []);

  const restart = useCallback(
    () =>
      setGame((g) => ({
        ...g,
        grid: [...g.puzzle],
        notes: emptyNotes(),
        mistakes: 0,
        hints: 0,
        seconds: 0,
        won: false,
        counted: false,
      })),
    [],
  );

  /** Writes `n` (0 = erase) into cell `i`. Wrong numbers count as a mistake. */
  const input = useCallback(
    (i: number, n: number) => {
      setGame((g) => {
        if (g.won || g.mistakes >= MAX_MISTAKES || g.puzzle[i] !== 0) return g;
        if (g.grid[i] === g.solution[i] && n !== 0) return g; // correct cells are locked
        // Erasing an empty cell clears its pencil marks.
        if (n === 0 && g.grid[i] === 0) {
          if (!g.notes[i]?.length) return g;
          const notes = [...g.notes];
          notes[i] = [];
          return { ...g, notes };
        }
        const grid = [...g.grid];
        grid[i] = n;
        const wrong = n !== 0 && n !== g.solution[i];
        return {
          ...g,
          grid,
          notes: n !== 0 && !wrong ? clearNotesAfterPlace(g.notes, i, n) : g.notes,
          mistakes: g.mistakes + (wrong ? 1 : 0),
          won: isSolved(grid, g.solution),
        };
      });
      // Any number written on an open cell counts as playing today.
      if (n !== 0 && game.puzzle[i] === 0 && !game.won && !lost) played();
    },
    [played, game.puzzle, game.won, lost],
  );

  /** Toggles pencil mark `n` in an empty cell. */
  const note = useCallback(
    (i: number, n: number) => {
      setGame((g) => {
        if (g.won || g.mistakes >= MAX_MISTAKES || g.puzzle[i] !== 0 || g.grid[i] !== 0) return g;
        return { ...g, notes: toggleNote(g.notes, i, n) };
      });
      played();
    },
    [played],
  );

  /** Reveals the selected cell, or a random empty/wrong one. Returns the filled index. */
  const hint = useCallback(
    (selected: number | null): number | null => {
      const g = game;
      if (g.won || lost) return null;
      const needs = (i: number) => g.grid[i] !== g.solution[i];
      let target = selected !== null && needs(selected) ? selected : null;
      if (target === null) {
        const open = g.grid.map((_, i) => i).filter(needs);
        if (open.length === 0) return null;
        target = open[Math.floor(Math.random() * open.length)]!;
      }
      const t = target;
      setGame((cur) => {
        const grid = [...cur.grid];
        grid[t] = cur.solution[t]!;
        return {
          ...cur,
          grid,
          notes: clearNotesAfterPlace(cur.notes, t, cur.solution[t]!),
          hints: cur.hints + 1,
          won: isSolved(grid, cur.solution),
        };
      });
      played();
      return t;
    },
    [game, lost, played],
  );

  return { game, lost, stats, newGame, restart, input, note, hint };
}
