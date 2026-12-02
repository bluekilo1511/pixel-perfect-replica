import { describe, it, expect } from "vitest";
import { normalizeMeditations, calculateMeditationStats, type MeditationEntry } from "./meditation";

describe("meditation tracking", () => {
  it("normalizes raw meditation entries safely", () => {
    const raw = [
      {
        id: "m1",
        minutes: 10,
        technique: "breathing_478",
        date: "2026-10-18",
        mood: 2,
        reflection: "Thấy tĩnh tâm và nhẹ đầu hơn nhiều",
      },
      null,
      {},
    ];

    const clean = normalizeMeditations(raw);
    expect(clean).toHaveLength(1);
    expect(clean[0]!.minutes).toBe(10);
    expect(clean[0]!.technique).toBe("breathing_478");
    expect(clean[0]!.reflection).toBe("Thấy tĩnh tâm và nhẹ đầu hơn nhiều");
    expect(clean[0]!.xpEarned).toBeGreaterThan(0);
  });

  it("calculates meditation statistics correctly", () => {
    const sample: MeditationEntry[] = [
      {
        id: "1",
        minutes: 5,
        technique: "box_breathing",
        date: "2026-10-18",
        completedAt: new Date().toISOString(),
        xpEarned: 15,
      },
      {
        id: "2",
        minutes: 15,
        technique: "silent",
        date: "2026-10-18",
        completedAt: new Date().toISOString(),
        xpEarned: 30,
      },
    ];

    const stats = calculateMeditationStats(sample);
    expect(stats.totalMinutes).toBe(20);
    expect(stats.totalSessions).toBe(2);
  });
});
