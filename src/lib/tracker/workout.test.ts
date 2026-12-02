import { describe, it, expect } from "vitest";
import { normalizeWorkouts, calculateWorkoutStats, type WorkoutEntry } from "./workout";

describe("workout tracking", () => {
  it("normalizes raw workout entries safely", () => {
    const raw = [
      {
        id: "w1",
        title: "Hít đất",
        category: "calisthenics",
        minutes: 15,
        sets: 4,
        reps: 20,
        date: "2026-10-18",
      },
      {
        title: "Chạy bộ",
        minutes: 30,
      },
      null,
      {},
    ];

    const clean = normalizeWorkouts(raw);
    expect(clean).toHaveLength(2);
    expect(clean[0]!.title).toBe("Hít đất");
    expect(clean[0]!.sets).toBe(4);
    expect(clean[0]!.reps).toBe(20);
    expect(clean[0]!.xpEarned).toBeGreaterThan(0);
    expect(clean[1]!.title).toBe("Chạy bộ");
    expect(clean[1]!.category).toBe("other");
  });

  it("calculates workout statistics correctly", () => {
    const sample: WorkoutEntry[] = [
      {
        id: "1",
        title: "Squat",
        category: "calisthenics",
        minutes: 20,
        sets: 4,
        reps: 25,
        date: "2026-10-18",
        completedAt: new Date().toISOString(),
        xpEarned: 30,
      },
      {
        id: "2",
        title: "Plank",
        category: "calisthenics",
        minutes: 10,
        sets: 3,
        reps: 60,
        date: "2026-10-18",
        completedAt: new Date().toISOString(),
        xpEarned: 20,
      },
    ];

    const stats = calculateWorkoutStats(sample);
    expect(stats.totalMinutes).toBe(30);
    expect(stats.totalSessions).toBe(2);
    // 4*25 + 3*60 = 100 + 180 = 280
    expect(stats.totalReps).toBe(280);
  });
});
