import { useCallback, useEffect, useState } from "react";
import { generatePuzzle, isSolved, type Difficulty, type Grid } from "@/lib/home-hub/sudoku";

export interface SudokuSave {
  puzzle: Grid;
  solution: Grid;
  grid: Grid;
  difficulty: Difficulty;
  mistakes: number;
  hints: number;
  seconds: number;
  won: boolean;
}

const KEY = "ppr.sudoku";
export const MAX_MISTAKES = 3;

function fresh(difficulty: Difficulty): SudokuSave {
  const p = generatePuzzle(difficulty);
  return { ...p, grid: [...p.puzzle], mistakes: 0, hints: 0, seconds: 0, won: false };
}

export function loadSudoku(): SudokuSave | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as SudokuSave;
    return Array.isArray(s.grid) && s.grid.length === 81 ? s : null;
  } catch {
    return null;
  }
}

export function sudokuStatusText(): string {
  const s = loadSudoku();
  if (!s || s.won) return "Bắt đầu ván mới";
  const left = s.grid.filter((v) => v === 0).length;
  return `Đang dở · còn ${left} ô`;
}

/** Game state for one Sudoku board, saved so closing the window keeps progress. */
export function useSudoku(active: boolean) {
  const [game, setGame] = useState<SudokuSave>(() => loadSudoku() ?? fresh("easy"));
  const lost = game.mistakes >= MAX_MISTAKES;

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(game));
    } catch {
      /* storage unavailable */
    }
  }, [game]);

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
        mistakes: 0,
        hints: 0,
        seconds: 0,
        won: false,
      })),
    [],
  );

  /** Writes `n` (0 = erase) into cell `i`. Wrong numbers count as a mistake. */
  const input = useCallback((i: number, n: number) => {
    setGame((g) => {
      if (g.won || g.mistakes >= MAX_MISTAKES || g.puzzle[i] !== 0) return g;
      if (g.grid[i] === g.solution[i] && n !== 0) return g; // correct cells are locked
      const grid = [...g.grid];
      grid[i] = n;
      const wrong = n !== 0 && n !== g.solution[i];
      return {
        ...g,
        grid,
        mistakes: g.mistakes + (wrong ? 1 : 0),
        won: isSolved(grid, g.solution),
      };
    });
  }, []);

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
        return { ...cur, grid, hints: cur.hints + 1, won: isSolved(grid, cur.solution) };
      });
      return t;
    },
    [game, lost],
  );

  return { game, lost, newGame, restart, input, hint };
}
