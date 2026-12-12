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

  it("synchronizes streak, defeats daily boss, and writes to sessionLog", () => {
    const initial = defaultData();
    initial.dailyBoss = { date: "2026-12-02", defeated: false };
    initial.streak = {
      count: 3,
      best: 5,
      lastQualifiedDate: "2026-12-01",
      lastCheckDate: "2026-12-01",
      today: { date: "2026-12-01", done: 3 },
      restDates: [],
    };

    const res = logWorkout(initial, {
      title: "Chạy bộ sáng",
      category: "cardio",
      minutes: 25,
      date: "2026-12-02",
    });

    // Streak records activity for today
    expect(res.data.streak.today.date).toBe("2026-12-02");
    expect(res.data.streak.today.done).toBe(1);

    // Daily boss defeated
    expect(res.data.dailyBoss.defeated).toBe(true);

    // Mirrored to sessionLog for Focus Journal and Golden Hours
    const lastSession = res.data.sessionLog[res.data.sessionLog.length - 1];
    expect(lastSession?.kind).toBe("exercise");
    expect(lastSession?.minutes).toBe(25);
    expect(lastSession?.subject).toBe("Thể dục");
  });
});

import {
  logWorkoutSession,
  saveWorkoutRoutine,
  deleteWorkoutRoutine,
  defaultData as __dd,
  migrate as __mig,
} from "./model";
import { countWorkoutSessions, calculateWorkoutStats as __stats } from "./workout";

describe("workout sessions & routines", () => {
  it("logs a multi-exercise session as one session with separate entries in order", () => {
    const res = logWorkoutSession(__dd(), "Ngày tay", [
      { title: "Khởi động", category: "other", minutes: 5 },
      { title: "Hít đất", category: "calisthenics", minutes: 10, sets: 3, reps: 12 },
      { title: "Plank", category: "calisthenics", minutes: 4 },
    ]);
    const w = res.data.workouts ?? [];
    expect(res.count).toBe(3);
    expect(res.minutes).toBe(19);
    expect(w.map((x) => x.title)).toEqual(["Khởi động", "Hít đất", "Plank"]);
    expect(new Set(w.map((x) => x.sessionId)).size).toBe(1);
    expect(w[0]?.sessionName).toBe("Ngày tay");
    expect(countWorkoutSessions(w)).toBe(1);
    expect(__stats(w).totalMinutes).toBe(19);
    expect(res.data.dailyStats[w[0]!.date]?.focusMin).toBe(19);
  });

  it("saves, updates and deletes routines and survives migration", () => {
    let d = saveWorkoutRoutine(
      __dd(),
      "Cardio sáng",
      [{ title: "Chạy bộ", category: "cardio", minutes: 20 }],
      "rtn_a",
    );
    d = saveWorkoutRoutine(
      d,
      "Cardio sáng 2",
      [
        { title: "Chạy bộ", category: "cardio", minutes: 20 },
        { title: "Nhảy dây", category: "cardio", minutes: 10 },
      ],
      "rtn_a",
    );
    expect(d.workoutRoutines).toHaveLength(1);
    expect(d.workoutRoutines?.[0]?.exercises).toHaveLength(2);
    const restored = __mig(JSON.parse(JSON.stringify(d)));
    expect(restored.workoutRoutines?.[0]?.name).toBe("Cardio sáng 2");
    expect(deleteWorkoutRoutine(d, "rtn_a").workoutRoutines).toHaveLength(0);
  });
});
