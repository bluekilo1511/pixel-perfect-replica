import { describe, expect, it } from "vitest";
import {
  adjustCompletedTaskMinutes,
  completeTask,
  defaultData,
  ensureDailyPins,
  makeTask,
  uncompleteTask,
  type AppData,
} from "./model";

const at = (d: string, h = 10) => new Date(`${d}T${String(h).padStart(2, "0")}:00:00`);
const withTasks = (tasks: AppData["tasks"]): AppData => ({ ...defaultData(), tasks });

describe("undo a completion", () => {
  it("takes back minutes, session, coins and tickets so re-completing is not double counted", () => {
    const t = makeTask("Ôn Hóa", "custom", 45, "2026-12-11", { subject: "Hoá học" });
    const d0 = withTasks([t]);
    const done = completeTask(d0, t.id, at("2026-12-11"), () => 0.99, 1, 30).data;
    expect(done.dailyStats["2026-12-11"]?.focusMin).toBe(30);
    const back = uncompleteTask(done, t.id);
    const bt = back.tasks.find((x) => x.id === t.id)!;
    expect(bt.completed).toBe(false);
    expect(bt.minutes).toBe(45);
    expect(back.dailyStats["2026-12-11"]?.focusMin).toBe(0);
    expect(back.dailyStats["2026-12-11"]?.tasks).toBe(0);
    expect(back.sessionLog.filter((s) => s.taskId === t.id)).toHaveLength(0);
    expect(back.game.catCoins).toBe(d0.game.catCoins);
    expect(back.game.spinTickets).toBe(d0.game.spinTickets);
    const again = completeTask(back, t.id, at("2026-12-11"), () => 0.99, 1, 30).data;
    expect(again.dailyStats["2026-12-11"]?.focusMin).toBe(30);
    expect(again.sessionLog.filter((s) => s.taskId === t.id)).toHaveLength(1);
  });
});

describe("editing minutes of a finished task", () => {
  it("books the change on the day it was completed, not the day it was planned", () => {
    const t = makeTask("Ôn Lí", "custom", 45, "2026-12-10");
    const done = completeTask(withTasks([t]), t.id, at("2026-12-11"), () => 0.99, 1, 30).data;
    const fixed = adjustCompletedTaskMinutes(done, t.id, 40);
    expect(fixed.dailyStats["2026-12-11"]?.focusMin).toBe(40);
    expect(fixed.dailyStats["2026-12-10"]).toBeUndefined();
  });
  it("does not touch lifetime pomodoro focus for a non-pomodoro task", () => {
    const t = makeTask("Ôn Sinh", "custom", 30, "2026-12-11");
    const done = completeTask(withTasks([t]), t.id, at("2026-12-11"), () => 0.99, 1, 30).data;
    const before = done.achievements.lifetime.focusMin ?? 0;
    const fixed = adjustCompletedTaskMinutes(done, t.id, 50);
    expect(fixed.achievements.lifetime.focusMin ?? 0).toBe(before);
  });
});

describe("daily boss ignores chores", () => {
  it("chores done earlier today do not count toward the 5 hits", () => {
    const today = "2026-12-11";
    const chores = Array.from({ length: 4 }, (_, i) =>
      makeTask(`Đổ rác ${i}`, "custom", 0, today, { chore: true }),
    );
    const study = makeTask("Ôn Văn", "custom", 25, today, { subject: "Ngữ văn" });
    let d = withTasks([...chores, study]);
    for (const c of chores) d = completeTask(d, c.id, at(today), () => 0.99).data;
    const r = completeTask(d, study.id, at(today), () => 0.99);
    expect(r.bossDefeated).toBe(false);
  });
});
