import { describe, expect, it } from "vitest";
import { defaultData, makeTask } from "./model";
import {
  autoSchedule,
  busyBlocks,
  clearWindow,
  fmtHM,
  moveTaskTo,
  parseHM,
  schedulableTasks,
  shiftTask,
  taskWindow,
} from "./autoSchedule";

const today = "2026-12-09";

describe("autoSchedule", () => {
  it("parses and formats times", () => {
    expect(parseHM("07:05")).toBe(425);
    expect(parseHM("7:05")).toBe(425);
    expect(parseHM("25:00")).toBeNull();
    expect(fmtHM(425)).toBe("07:05");
  });

  it("puts high priority first and skips busy blocks with breaks", () => {
    const a = makeTask("Ôn Văn", "pomodoro", 30, today, { priority: "p3" });
    const b = makeTask("Ôn Toán", "pomodoro", 45, today, { priority: "p1" });
    const busy = [{ start: 19 * 60 + 50, end: 20 * 60 + 30, label: "Ăn tối" }];
    const r = autoSchedule([a, b], busy, { from: 19 * 60, until: 22 * 60, breakMin: 5 });
    // Toán (45p) can't fit 19:00–19:45 + 5 break before 19:50 → 19:00 start ends 19:45, gap ok? 19:45+5=19:50 → fits exactly.
    expect(r.placed.find((p) => p.taskId === b.id)).toEqual({
      taskId: b.id,
      start: 1140,
      end: 1185,
    });
    // Văn goes after dinner + break.
    expect(r.placed.find((p) => p.taskId === a.id)!.start).toBe(20 * 60 + 35);
    expect(r.unplaced).toEqual([]);
  });

  it("reports tasks that don't fit before the end time", () => {
    const a = makeTask("Dài", "custom", 120, today);
    const r = autoSchedule([a], [], { from: 21 * 60, until: 22 * 60, breakMin: 5 });
    expect(r.placed).toEqual([]);
    expect(r.unplaced).toEqual([a.id]);
  });

  it("only takes untimed, unfinished, timed-length tasks of today (and re-shuffles auto ones)", () => {
    const free = makeTask("Chưa giờ", "pomodoro", 25, today);
    const fixed = makeTask("Có giờ", "pomodoro", 25, today, { remindAt: "20:00" });
    const auto = {
      ...makeTask("Tự xếp", "pomodoro", 25, today, { remindAt: "21:00" }),
      autoScheduled: true,
    };
    const chore = makeTask("Đổ rác", "custom", 0, today);
    const other = makeTask("Mai", "pomodoro", 25, "2026-12-10");
    const all = [free, fixed, auto, chore, other];
    expect(schedulableTasks(all, today, false).map((t) => t.id)).toEqual([free.id]);
    expect(schedulableTasks(all, today, true).map((t) => t.id)).toEqual([free.id, auto.id]);
  });

  it("collects school, personal and timed task blocks", () => {
    const d = defaultData();
    d.timetable.days[3]!.slots = [
      { id: "s1", start: "07:30", end: "08:15", title: "Toán", kind: "pomodoro", minutes: 45 },
    ];
    d.personal.days[3]!.slots = [
      { id: "p1", start: "18:00", end: "18:30", title: "Ăn", kind: "custom", minutes: 30 },
    ];
    d.tasks = [makeTask("Ôn", "pomodoro", 30, today, { timeRange: "20:00 - 20:30" })];
    const blocks = busyBlocks(d, today, 3);
    expect(blocks.map((b) => [b.start, b.end])).toEqual([
      [450, 495],
      [1080, 1110],
      [1200, 1230],
    ]);
  });

  it("shifts and moves keeping the length, and clears", () => {
    const t = makeTask("Ôn", "pomodoro", 30, today, {
      timeRange: "20:00 - 20:40",
      remindAt: "20:00",
    });
    const s = shiftTask(t, 15)!;
    expect(s.timeRange).toBe("20:15 - 20:55");
    expect(s.remindAt).toBe("20:15");
    const m = moveTaskTo(t, 7 * 60);
    expect(taskWindow(m)).toEqual({ start: 420, end: 460 });
    const c = clearWindow(m);
    expect(c.timeRange).toBeUndefined();
    expect(c.remindAt).toBeUndefined();
  });
});
