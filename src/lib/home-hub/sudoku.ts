/** Sudoku logic: generate, validate and solve 9×9 boards. 0 = empty cell. */
export type Grid = number[]; // 81 cells, row-major
export type Difficulty = "easy" | "medium" | "hard";

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Dễ",
  medium: "Vừa",
  hard: "Khó",
};

/** Number of given cells left on the board for each difficulty. */
const GIVENS: Record<Difficulty, number> = { easy: 42, medium: 34, hard: 28 };

export const rowOf = (i: number) => Math.floor(i / 9);
export const colOf = (i: number) => i % 9;
export const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

/** Indices sharing a row, column or 3×3 box with `i` (excluding `i`). */
export function peersOf(i: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < 81; j++) {
    if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) {
      out.push(j);
    }
  }
  return out;
}
const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => peersOf(i));

export function canPlace(grid: Grid, i: number, n: number): boolean {
  return PEERS[i]!.every((p) => grid[p] !== n);
}

function shuffled<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Counts solutions up to `limit` (backtracking, most-constrained cell first). */
export function countSolutions(input: Grid, limit = 2): number {
  const grid = [...input];
  let count = 0;
  const walk = (): boolean => {
    let best = -1;
    let bestOpts: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (grid[i] !== 0) continue;
      const opts: number[] = [];
      for (let n = 1; n <= 9; n++) if (canPlace(grid, i, n)) opts.push(n);
      if (opts.length === 0) return false;
      if (best === -1 || opts.length < bestOpts.length) {
        best = i;
        bestOpts = opts;
        if (opts.length === 1) break;
      }
    }
    if (best === -1) {
      count++;
      return count >= limit;
    }
    for (const n of bestOpts) {
      grid[best] = n;
      if (walk()) return true;
    }
    grid[best] = 0;
    return false;
  };
  walk();
  return count;
}

/** Fills a board completely (used to make the solution of a new puzzle). */
export function solve(input: Grid, rand: () => number = Math.random): Grid | null {
  const grid = [...input];
  const walk = (): boolean => {
    const i = grid.indexOf(0);
    if (i === -1) return true;
    for (const n of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rand)) {
      if (canPlace(grid, i, n)) {
        grid[i] = n;
        if (walk()) return true;
      }
    }
    grid[i] = 0;
    return false;
  };
  return walk() ? grid : null;
}

export interface Puzzle {
  puzzle: Grid;
  solution: Grid;
  difficulty: Difficulty;
}

/** New puzzle with exactly one solution. */
export function generatePuzzle(difficulty: Difficulty, rand: () => number = Math.random): Puzzle {
  const solution = solve(Array(81).fill(0), rand)!;
  const puzzle = [...solution];
  let filled = 81;
  for (const i of shuffled(
    Array.from({ length: 81 }, (_, k) => k),
    rand,
  )) {
    if (filled <= GIVENS[difficulty]) break;
    const keep = puzzle[i]!;
    puzzle[i] = 0;
    if (countSolutions(puzzle, 2) !== 1) puzzle[i] = keep;
    else filled--;
  }
  return { puzzle, solution, difficulty };
}

/** Cells whose value clashes with a peer (same number in row/col/box). */
export function conflicts(grid: Grid): Set<number> {
  const bad = new Set<number>();
  for (let i = 0; i < 81; i++) {
    const v = grid[i];
    if (!v) continue;
    if (PEERS[i]!.some((p) => grid[p] === v)) bad.add(i);
  }
  return bad;
}

export function isSolved(grid: Grid, solution: Grid): boolean {
  return grid.every((v, i) => v === solution[i]);
}

/** Pencil marks: for each cell, the candidate numbers the player wrote down. */
export type Notes = number[][];

export const emptyNotes = (): Notes => Array.from({ length: 81 }, () => []);

export function normalizeNotes(raw: unknown): Notes {
  if (!Array.isArray(raw) || raw.length !== 81) return emptyNotes();
  return raw.map((c) =>
    Array.isArray(c)
      ? [...new Set(c.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 9))].sort()
      : [],
  );
}

/** Adds or removes candidate `n` in cell `i`. */
export function toggleNote(notes: Notes, i: number, n: number): Notes {
  const cur = notes[i] ?? [];
  const next = [...notes];
  next[i] = cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort();
  return next;
}

/** After `n` is placed in cell `i`: clear that cell's marks and `n` from its peers. */
export function clearNotesAfterPlace(notes: Notes, i: number, n: number): Notes {
  const next = [...notes];
  next[i] = [];
  for (const p of PEERS[i]!) {
    if (next[p]!.includes(n)) next[p] = next[p]!.filter((x) => x !== n);
  }
  return next;
}
