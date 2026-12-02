import { describe, it, expect } from "vitest";
import { normalizeWorkouts, calculateWorkoutStats, type WorkoutEntry } from "./workout";
import { defaultData, logWorkout } from "./model";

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

  it("calculates workout statistics correctly without multiplying reps/sets into duration", () => {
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
    // Total workout time must strictly be 20 + 10 = 30 minutes, never multiplied by reps or sets!
    expect(stats.totalMinutes).toBe(30);
    expect(stats.totalSessions).toBe(2);
  });

  it("adds exactly input.minutes to dailyStats.focusMin without double-counting", () => {
    const initial = defaultData();
    // Simulate existing 45 min focus today
    initial.dailyStats["2026-12-02"] = {
      tasks: 2,
      focusMin: 45,
      water: 0,
      treats: 0,
      pomodoros: 1,
    };

    const res = logWorkout(initial, {
      title: "Hít đất",
      category: "calisthenics",
      minutes: 15,
      sets: 4,
      reps: 20,
      date: "2026-12-02",
    });

    // 45 + 15 = 60 focus minutes (not 45 + 45 + 15 = 105)
    expect(res.data.dailyStats["2026-12-02"]?.focusMin).toBe(60);
    expect(res.data.dailyStats["2026-12-02"]?.tasks).toBe(3);
    expect(res.data.workouts?.[0]?.minutes).toBe(15);
  });
});
