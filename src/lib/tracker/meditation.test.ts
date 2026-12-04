import { describe, it, expect } from "vitest";
import { normalizeMeditations, calculateMeditationStats, type MeditationEntry } from "./meditation";
import { defaultData, logMeditation } from "./model";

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

  it("synchronizes streak, defeats daily boss, and writes to sessionLog", () => {
    const initial = defaultData();
    initial.dailyBoss = { date: "2026-12-02", defeated: false };
    initial.streak = {
      count: 2,
      best: 5,
      lastQualifiedDate: "2026-12-01",
      lastCheckDate: "2026-12-01",
      today: { date: "2026-12-01", done: 3 },
      restDates: [],
    };

    const res = logMeditation(initial, {
      technique: "breathing_478",
      minutes: 10,
      date: "2026-12-02",
      reflection: "Thư giãn sâu",
    });

    expect(res.data.streak.today.date).toBe("2026-12-02");
    expect(res.data.streak.today.done).toBe(1);
    expect(res.data.dailyBoss.defeated).toBe(true);

    const lastSession = res.data.sessionLog[res.data.sessionLog.length - 1];
    expect(lastSession?.kind).toBe("meditation");
    expect(lastSession?.minutes).toBe(10);
    expect(lastSession?.subject).toBe("Thiền định");
  });

});
