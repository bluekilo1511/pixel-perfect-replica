import { describe, expect, it } from "vitest";
import { defaultData, makeTask, migrate } from "./model";
import { dueReminders, pruneFiredKeys } from "./reminders";

const today = "2026-10-22";
const task = (over: Partial<Parameters<typeof makeTask>[4]> = {}) =>
  makeTask("Ôn Hóa", "pomodoro", 25, today, { remindAt: "20:00", ...over });

describe("dueReminders", () => {
  it("gives a heads-up 5 minutes before, then the start reminder", () => {
    const t = task();
    const fired = new Set<string>();
    expect(dueReminders([t], today, 19 * 60 + 54, fired, 15, 5)).toHaveLength(0);
    const pre = dueReminders([t], today, 19 * 60 + 55, fired, 15, 5);
    expect(pre).toHaveLength(1);
    expect(pre[0]!.kind).toBe("pre");
    expect(pre[0]!.minutesLeft).toBe(5);
    fired.add(pre[0]!.key);
    expect(dueReminders([t], today, 19 * 60 + 57, fired, 15, 5)).toHaveLength(0);
    const start = dueReminders([t], today, 20 * 60, fired, 15, 5);
    expect(start.map((r) => r.kind)).toEqual(["start"]);
    expect(start[0]!.key).toBe(`${t.id}@${today}`);
    expect(pruneFiredKeys([...fired, start[0]!.key], today)).toHaveLength(2);
  });

  it("skips the heads-up once the start reminder has fired", () => {
    const t = task();
    const fired = new Set([`${t.id}@${today}`]);
    expect(dueReminders([t], today, 19 * 60 + 58, fired, 15, 5)).toHaveLength(0);
  });

  it("fires when the time has arrived, once per day", () => {
    const t = task();
    const fired = new Set<string>();
    expect(dueReminders([t], today, 19 * 60, fired)).toHaveLength(0);
    const due = dueReminders([t], today, 20 * 60, fired);
    expect(due).toHaveLength(1);
    expect(due[0]!.hhmm).toBe("20:00");
    expect(due[0]!.key).toBe(`${t.id}@${today}`);
  });

  it("skips completed tasks, other days and invalid times", () => {
    const done = task({ completed: true });
    const otherDay = task();
    otherDay.date = "2026-10-23";
    const bad = task({ remindAt: "25:99" });
    const none = makeTask("Không hẹn giờ", "custom", 0, today, {});
    expect(dueReminders([done, otherDay, bad, none], today, 23 * 59, new Set())).toHaveLength(0);
  });

  it("ignores already-fired keys and sorts by time", () => {
    const a = task({ remindAt: "21:00" });
    const b = task({ remindAt: "19:00" });
    const fired = new Set([`${a.id}@${today}`]);
    const due = dueReminders([a, b], today, 22 * 60, fired);
    expect(due.map((r) => r.hhmm)).toEqual(["19:00"]);
  });
  it("respects maxLookbackMinutes to avoid stale notification storms", () => {
    const morningTask = task({ remindAt: "08:00" });
    const recentTask = task({ remindAt: "13:50" });
    const fired = new Set<string>();
    // User opens app at 14:00 (now = 14 * 60 = 840) with 15-minute lookback (825 to 840)
    const due = dueReminders([morningTask, recentTask], today, 14 * 60, fired, 15);
    expect(due).toHaveLength(1);
    expect(due[0]!.hhmm).toBe("13:50");
  });
});

describe("pruneFiredKeys", () => {
  it("keeps only today's keys", () => {
    expect(pruneFiredKeys(["a@2026-10-22", "b@2026-10-21"], today)).toEqual(["a@2026-10-22"]);
  });
});

describe("model integration", () => {
  it("stores remindAt through makeTask and survives migrate", () => {
    const data = defaultData();
    const t = task();
    const migrated = migrate({ ...data, tasks: [t] });
    expect(migrated.tasks[0]!.remindAt).toBe("20:00");
  });
});
