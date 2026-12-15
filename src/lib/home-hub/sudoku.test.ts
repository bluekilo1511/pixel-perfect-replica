import { describe, expect, it } from "vitest";
import { conflicts, countSolutions, generatePuzzle, isSolved, solve } from "./sudoku";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe("sudoku", () => {
  it("solves an empty board into a valid grid", () => {
    const g = solve(Array(81).fill(0), seeded(1))!;
    expect(g).toHaveLength(81);
    expect(conflicts(g).size).toBe(0);
    expect(g.every((v) => v >= 1 && v <= 9)).toBe(true);
  });

  it.each(["easy", "medium", "hard"] as const)("generates a %s puzzle with one solution", (d) => {
    const p = generatePuzzle(d, seeded(7));
    expect(countSolutions(p.puzzle, 2)).toBe(1);
    p.puzzle.forEach((v, i) => {
      if (v) expect(v).toBe(p.solution[i]);
    });
    expect(isSolved(p.solution, p.solution)).toBe(true);
    expect(isSolved(p.puzzle, p.solution)).toBe(false);
  });

  it("flags duplicate numbers", () => {
    const g = Array(81).fill(0);
    g[0] = 5;
    g[8] = 5;
    expect([...conflicts(g)].sort()).toEqual([0, 8]);
  });
});
