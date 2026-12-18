import { describe, expect, it } from "vitest";
import { expeditionStatus, resolveExpedition, startExpedition } from "./extras";
import {
  addWaterCup,
  addXp,
  completePomodoroSession,
  completeTask,
  adjustCompletedTaskMinutes,
  type AppData,
  defaultData,
  editTask,
  ensureDailyPins,
  makeTask,
  markWaterNudged,
  migrate,
  needsBackupReminder,
  nextSlotToday,
  pruneTasks,
  pushDueSlots,
  syncTodaySlots,
  setTaskMood,
  TASK_HARD_CAP,
  shouldNudgeWater,
  addSubtask,
  toggleSubtask,
  removeSubtask,
  deleteSubjectCompletely,
  mergeSubjects,
  setTaskPriority,
  setTaskEisenhower,
  deduceEisenhower,
} from "./model";
import { shiftDate } from "./gamify";

describe("tracker rules", () => {
  it("timetable starts on Sunday with 7 days", () => {
    const d = defaultData();
    expect(d.timetable.days[0]!.label).toBe("Chủ Nhật");
    expect(d.timetable.days[6]!.label).toBe("Thứ Bảy");
  });

  it("fxVolume defaults to 80 and is clamped to 0–100", () => {
    expect(migrate({ settings: {} }).settings.fxVolume).toBe(80);
    expect(migrate({ settings: { fxVolume: 250 } }).settings.fxVolume).toBe(100);
    expect(migrate({ settings: { fxVolume: -3 } }).settings.fxVolume).toBe(0);
  });

  it("customChime migrates only from an explicit true", () => {
    expect(migrate({ settings: {} }).settings.customChime).toBe(false);
    expect(migrate({ settings: { customChime: true } }).settings.customChime).toBe(true);
    expect(migrate({ settings: { customChime: "yes" } }).settings.customChime).toBe(false);
  });

  it("completing a task rewards once and cannot be re-triggered", () => {
    let d = defaultData();
    const t = makeTask("Học", "pomodoro", 25, "2026-10-18");
    d = { ...d, tasks: [t] };
    const a = completeTask(d, t.id);
    expect(a.rewarded).toBe(true);
    expect(a.data.game.spinTickets).toBe(1);
    const b = completeTask(a.data, t.id);
    expect(b.rewarded).toBe(false);
    expect(b.data.game.xp).toBe(a.data.game.xp);
  });

  it("records actual focus minutes when a 45m pomodoro finishes in 15m", () => {
    const t = makeTask("Toán", "pomodoro", 45, "2026-10-18");
    const d = { ...defaultData(), tasks: [t] };
    const res = completeTask(d, t.id, new Date(2026, 9, 18, 10, 15), Math.random, 1, 15);
    expect(res.rewarded).toBe(true);
    expect(res.data.dailyStats["2026-10-18"]?.focusMin).toBe(15);
    const completedTask = res.data.tasks.find((x) => x.id === t.id);
    expect(completedTask?.minutes).toBe(15);
    expect(completedTask?.plannedMinutes).toBe(45);
    expect(completedTask?.completed).toBe(true);
    expect(res.data.sessionLog[res.data.sessionLog.length - 1]?.minutes).toBe(15);
  });

  it("infers elapsed minutes from remainingSeconds when paused early", () => {
    const t = makeTask("Lý", "pomodoro", 45, "2026-10-18");
    // 45m = 2700s; 1800s remaining = 900s elapsed (15 min)
    t.remainingSeconds = 1800;
    const d = { ...defaultData(), tasks: [t] };
    const res = completeTask(d, t.id, new Date(2026, 9, 18, 10, 15));
    expect(res.data.dailyStats["2026-10-18"]?.focusMin).toBe(15);
    const completedTask = res.data.tasks.find((x) => x.id === t.id);
    expect(completedTask?.minutes).toBe(15);
    expect(completedTask?.plannedMinutes).toBe(45);
  });

  it("adjustCompletedTaskMinutes adjusts stats, sessionLog and task minutes", () => {
    const t = makeTask("Hóa", "pomodoro", 45, "2026-10-18");
    const d = { ...defaultData(), tasks: [t] };
    // Complete with 45 minutes
    const completed = completeTask(d, t.id, new Date(2026, 9, 18, 10, 45)).data;
    expect(completed.dailyStats["2026-10-18"]?.focusMin).toBe(45);

    // Adjust to 15 minutes
    const adjusted = adjustCompletedTaskMinutes(completed, t.id, 15);
    expect(adjusted.dailyStats["2026-10-18"]?.focusMin).toBe(15);
    const updatedTask = adjusted.tasks.find((x) => x.id === t.id);
    expect(updatedTask?.minutes).toBe(15);
    expect(updatedTask?.plannedMinutes).toBe(45);
    const log = adjusted.sessionLog.find((s) => s.at === updatedTask?.completedAt);
    expect(log?.minutes).toBe(15);
  });

  it("restores original planned minutes for pinned tasks carried to the next day when finished early", () => {
    // User pins a 45-minute task for today (2026-10-18)
    const t = makeTask("Luyện đề Hóa", "pomodoro", 45, "2026-10-18", { pinned: true });
    const d = { ...defaultData(), tasks: [t] };

    // User finishes early in 30 minutes
    const res = completeTask(d, t.id, new Date(2026, 9, 18, 10, 30), Math.random, 1, 30);
    expect(res.rewarded).toBe(true);
    expect(res.data.dailyStats["2026-10-18"]?.focusMin).toBe(30);

    const completedToday = res.data.tasks.find((x) => x.id === t.id);
    expect(completedToday?.completed).toBe(true);
    expect(completedToday?.minutes).toBe(30);
    expect(completedToday?.plannedMinutes).toBe(45);

    // Day rolls over to 2026-10-19: ensureDailyPins runs
    const nextDay = ensureDailyPins(res.data, "2026-10-19");
    const carriedTask = nextDay.tasks.find((x) => x.title === "Luyện đề Hóa");
    expect(carriedTask).toBeDefined();
    expect(carriedTask?.date).toBe("2026-10-19");
    expect(carriedTask?.completed).toBe(false);
    // Crucial: minutes MUST be restored to planned 45m, countdown reset to 45 * 60s
    expect(carriedTask?.minutes).toBe(45);
    expect(carriedTask?.remainingSeconds).toBe(45 * 60);
    expect(carriedTask?.plannedMinutes).toBeUndefined();
  });

  it("heals existing uncompleted tasks with plannedMinutes on migrate and ensureDailyPins", () => {
    const raw = {
      tasks: [
        {
          id: "t_pinned",
          title: "Toán hình",
          kind: "pomodoro",
          minutes: 30,
          plannedMinutes: 45,
          completed: false,
          pinned: true,
          date: "2026-10-19",
        },
      ],
    };

    const migrated = migrate(raw);
    const task = migrated.tasks[0];
    expect(task?.minutes).toBe(45);
    expect(task?.remainingSeconds).toBe(45 * 60);
    expect(task?.plannedMinutes).toBeUndefined();

    // Also verify ensureDailyPins on today restores uncompleted tasks with plannedMinutes
    const taskBase = makeTask("Vật lý", "pomodoro", 20, "2026-10-19", { pinned: true });
    taskBase.plannedMinutes = 50;
    taskBase.completed = false;
    let d: AppData = {
      ...defaultData(),
      tasks: [taskBase],
    };
    d = ensureDailyPins(d, "2026-10-19");
    const healed = d.tasks[0];
    expect(healed?.minutes).toBe(50);
    expect(healed?.remainingSeconds).toBe(50 * 60);
    expect(healed?.plannedMinutes).toBeUndefined();
  });

  it("levels up when XP bar is full", () => {
    const r = addXp(defaultData().game, 120);
    expect(r.game.level).toBe(2);
    expect(r.game.xp).toBe(20);
  });

  it("water goal is 8 cups", () => {
    let d = defaultData();
    for (let i = 0; i < 10; i++) d = addWaterCup(d).data;
    expect(d.game.water.cups).toBe(8);
  });

  it("pins 3 exercise sessions once per day", () => {
    const d = ensureDailyPins(ensureDailyPins(defaultData(), "2026-10-18"), "2026-10-18");
    expect(d.tasks.filter((t) => t.kind === "exercise" && t.minutes === 5)).toHaveLength(3);
  });

  it("does not resurrect an unpinned task on today even if yesterday was pinned", () => {
    let d = defaultData();
    d = {
      ...d,
      tasks: [
        makeTask("Chạy bộ", "custom", 15, "2026-10-18", { pinned: true }),
        makeTask("Chạy bộ", "custom", 15, "2026-10-19", { pinned: false }),
      ],
      game: { ...d.game, lastDailyPinDate: "2026-10-18" },
    };
    const next = ensureDailyPins(d, "2026-10-19");
    const tasks = next.tasks.filter((t) => t.title === "Chạy bộ" && t.date === "2026-10-19");
    expect(tasks).toHaveLength(1);
    expect(tasks[0]!.pinned).toBe(false);
  });

  it("does not re-spawn exercise tasks on subsequent days once initialized and unpinned", () => {
    let d = defaultData();
    d = ensureDailyPins(d, "2026-10-18");
    expect(d.tasks.filter((t) => t.kind === "exercise")).toHaveLength(3);

    d = {
      ...d,
      tasks: d.tasks.filter((t) => t.kind !== "exercise"),
    };

    const next = ensureDailyPins(d, "2026-10-19");
    expect(next.tasks.filter((t) => t.kind === "exercise")).toHaveLength(0);
  });

  it("repeatMask pinned chores only migrate on matching weekdays", () => {
    // 2026-10-18 = CN, 19 = T2, 20 = T3, 21 = T4, 22 = T5.
    // getDay(): CN=0, T2=1, T3=2, T4=3 → mask T4 = 1 << 3.
    const t4 = 1 << 3;
    let d = defaultData();
    d = {
      ...d,
      tasks: [
        makeTask("Đổ rác", "custom", 0, "2026-10-18", {
          pinned: true,
          chore: true,
          repeatMask: t4, // chỉ lặp thứ Tư (getDay=3)
        }),
      ],
      game: { ...d.game, lastDailyPinDate: "2026-10-18" },
    };
    // Sang T2 (2026-10-19): không khớp → giữ nguyên, không migrate, không xóa.
    let next = ensureDailyPins(d, "2026-10-19");
    let task = next.tasks.find((t) => t.title === "Đổ rác");
    expect(task?.date).toBe("2026-10-18");
    expect(task?.pinned).toBe(true);
    // Sang T4 (2026-10-21): khớp → migrate về hôm nay.
    next = ensureDailyPins(next, "2026-10-21");
    task = next.tasks.find((t) => t.title === "Đổ rác");
    expect(task?.date).toBe("2026-10-21");
    // Sang T5 (2026-10-22): không khớp nữa → seed nằm yên chờ T4 tuần sau.
    next = ensureDailyPins(next, "2026-10-22");
    task = next.tasks.find((t) => t.title === "Đổ rác");
    expect(task?.date).toBe("2026-10-21");
  });

  it("school TKB slots never auto-become tasks (even tracked ones)", () => {
    let d = defaultData();
    d.timetable.days[0]!.slots.push({
      id: "s1",
      start: "07:00",
      end: "07:25",
      title: "Học",
      kind: "pomodoro",
      minutes: 25,
    });
    const sunday8am = new Date(2026, 9, 18, 8, 0); // Oct 18 2026 is a Sunday
    d = pushDueSlots(d, sunday8am).data;
    d = pushDueSlots(d, sunday8am).data;
    d = syncTodaySlots(d, sunday8am).data;
    expect(d.tasks.filter((t) => t.fromSlotId === "s1")).toHaveLength(0);
  });

  it("pushes personal schedule slots into today with their own log key", () => {
    let d = defaultData();
    d.personal.days[0]!.slots.push({
      id: "p1",
      start: "19:00",
      end: "19:25",
      title: "Gia sư",
      kind: "pomodoro",
      minutes: 25,
    });
    const sunday7pm = new Date(2026, 9, 18, 19, 5); // Sunday evening
    d = pushDueSlots(d, sunday7pm).data;
    d = pushDueSlots(d, sunday7pm).data;
    expect(d.tasks.filter((t) => t.fromSlotId === "p1")).toHaveLength(1);
    expect(d.timetableLog).toContain("2026-10-18:p:p1");
  });

  it("nextSlotToday includes personal schedule entries", () => {
    const d = defaultData();
    d.personal.days[0]!.slots.push({
      id: "p1",
      start: "19:00",
      end: "19:25",
      title: "Gia sư",
      kind: "pomodoro",
      minutes: 25,
    });
    const sunday6pm = new Date(2026, 9, 18, 18, 0);
    expect(nextSlotToday(d, sunday6pm)?.id).toBe("p1");
  });

  it("display-only slots never become tasks", () => {
    let d = defaultData();
    d.timetable.days[0]!.slots.push(
      {
        id: "s1",
        start: "07:00",
        end: "07:25",
        title: "Học",
        kind: "pomodoro",
        minutes: 25,
      },
      {
        id: "s2",
        start: "08:00",
        end: "08:45",
        title: "Sử",
        kind: "pomodoro",
        minutes: 25,
        tracked: false,
      },
    );
    const sunday8am = new Date(2026, 9, 18, 8, 0); // Oct 18 2026 is a Sunday
    d = pushDueSlots(d, sunday8am).data;
    d = syncTodaySlots(d, sunday8am).data;
    expect(d.tasks.filter((t) => t.fromSlotId === "s1")).toHaveLength(0);
    expect(d.tasks.filter((t) => t.fromSlotId === "s2")).toHaveLength(0);
  });

  it("migrates old files without losing tasks", () => {
    const d = migrate({
      tasks: [{ id: "a", title: "Cũ", customMinutes: 10, completed: true }],
      gameState: { catCoins: 4 },
    });
    expect(d.tasks[0]!.title).toBe("Cũ");
    expect(d.tasks[0]!.rewardClaimed).toBe(true);
    expect(d.game.catCoins).toBe(4);
    expect(d.game.level).toBe(1);
    expect(d.timetable.days).toHaveLength(7);
  });

  it("finished Pomodoro records a completed entry without extra rewards", () => {
    const d = defaultData();
    const xpBefore = d.game.xp;
    const r = completePomodoroSession(d, 25, new Date(2026, 9, 18, 10, 0));
    const rec = r.data.tasks.find((t) => t.title.includes("Phiên tập trung"));
    expect(rec).toBeDefined();
    expect(rec!.completed).toBe(true);
    expect(rec!.rewardClaimed).toBe(true);
    expect(rec!.date).toBe("2026-10-18");
    expect(r.data.game.xp).toBe(xpBefore); // record only, no XP change
    expect(r.data.dailyStats["2026-10-18"]!.pomodoros).toBe(1);
  });

  it("expedition is manual: compass unlocks at 50 cumulative focus minutes", () => {
    let d = defaultData();
    const day = new Date(2026, 9, 18, 10, 0);
    d = completePomodoroSession(d, 25, day).data;
    expect(d.expedition.startedAt).toBeNull(); // sessions never auto-start anymore
    let st = expeditionStatus(
      d.expedition,
      d.dailyStats["2026-10-18"]?.focusMin ?? 0,
      new Date(2026, 9, 18, 10, 5),
    );
    expect(st.ready).toBe(false);
    expect(st.haveMinutes).toBe(25);
    expect(st.needMinutes).toBe(25);
    d = completePomodoroSession(d, 25, new Date(2026, 9, 18, 14, 0)).data;
    st = expeditionStatus(
      d.expedition,
      d.dailyStats["2026-10-18"]?.focusMin ?? 0,
      new Date(2026, 9, 18, 14, 5),
    );
    expect(st.ready).toBe(true); // 50p cumulative unlocks the compass
    d = {
      ...d,
      expedition: startExpedition(d.expedition, st.haveMinutes, new Date(2026, 9, 18, 15, 0)),
    };
    expect(d.expedition.startedAt).not.toBeNull();
    expect(d.expedition.lastTriggerDate).toBe("2026-10-18");
  });

  it("expedition allows 3 trips per day, each costing 50 more focus minutes", () => {
    let d = defaultData();
    const at = (h: number, m = 0) => new Date(2026, 9, 18, h, m);
    d = completePomodoroSession(d, 25, at(8)).data;
    d = completePomodoroSession(d, 25, at(9)).data;
    d = { ...d, expedition: startExpedition(d.expedition, 50, at(10)) };
    expect(d.expedition.tripsToday).toBe(1);
    // Still away: the compass stays locked until the pet comes home.
    expect(startExpedition(d.expedition, 200, at(10, 5))).toBe(d.expedition);
    let r = resolveExpedition(d.expedition, at(10, 31))!;
    expect(r.drops.length).toBeGreaterThanOrEqual(2);
    d = { ...d, expedition: r.expedition };
    // Trip 2 costs 100 cumulative focus minutes (50 more than trip 1).
    expect(expeditionStatus(d.expedition, 50, at(11)).ready).toBe(false);
    expect(expeditionStatus(d.expedition, 50, at(11)).needMinutes).toBe(50);
    expect(expeditionStatus(d.expedition, 100, at(11)).ready).toBe(true);
    d = { ...d, expedition: startExpedition(d.expedition, 100, at(11)) };
    expect(d.expedition.tripsToday).toBe(2);
    r = resolveExpedition(d.expedition, at(11, 31))!;
    d = { ...d, expedition: r.expedition };
    // Trip 3 costs 150; after that the daily cap blocks any further trip.
    expect(expeditionStatus(d.expedition, 149, at(12)).ready).toBe(false);
    expect(expeditionStatus(d.expedition, 150, at(12)).ready).toBe(true);
    d = { ...d, expedition: startExpedition(d.expedition, 150, at(12)) };
    expect(d.expedition.tripsToday).toBe(3);
    r = resolveExpedition(d.expedition, at(12, 31))!;
    d = { ...d, expedition: r.expedition };
    expect(expeditionStatus(d.expedition, 300, at(13)).usedToday).toBe(true);
    expect(startExpedition(d.expedition, 300, at(13))).toBe(d.expedition);
  });

  it("backup reminder fires after 7 days and snoozes for 24h", () => {
    const now = new Date(2026, 9, 20, 12, 0);
    const fresh = defaultData();
    expect(needsBackupReminder(fresh, now)).toBe(true); // never backed up
    const backedUp = {
      ...fresh,
      backup: { lastBackupAt: now.toISOString(), lastReminderAt: null },
    };
    expect(needsBackupReminder(backedUp, now)).toBe(false);
    const stale = {
      ...fresh,
      backup: {
        lastBackupAt: "2026-10-10T00:00:00.000Z",
        lastReminderAt: null,
      },
    };
    expect(needsBackupReminder(stale, now)).toBe(true);
    const snoozed = {
      ...stale,
      backup: { ...stale.backup, lastReminderAt: now.toISOString() },
    };
    expect(needsBackupReminder(snoozed, now)).toBe(false);
    const snoozeExpired = {
      ...stale,
      backup: { ...stale.backup, lastReminderAt: "2026-10-18T00:00:00.000Z" },
    };
    expect(needsBackupReminder(snoozeExpired, now)).toBe(true);
  });

  it("old files without backup field migrate safely", () => {
    const m = migrate({ version: 3, tasks: [] });
    expect(m.backup).toEqual({ lastBackupAt: null, lastReminderAt: null });
  });
});

describe("task editing", () => {
  it("edits an unfinished task and resets its countdown", () => {
    let d = defaultData();
    const t = makeTask("Học Toán", "pomodoro", 25, "2026-10-20", {
      remainingSeconds: 600,
    });
    d = { ...d, tasks: [t] };
    const next = editTask(d, t.id, {
      title: "Học Lý",
      minutes: 50,
      kind: "custom",
    });
    expect(next).not.toBeNull();
    const edited = next!.tasks.find((x) => x.id === t.id)!;
    expect(edited.title).toBe("Học Lý");
    expect(edited.kind).toBe("custom");
    expect(edited.minutes).toBe(50);
    expect(edited.remainingSeconds).toBe(50 * 60);
  });

  it("keeps the countdown when only the title changes", () => {
    let d = defaultData();
    const t = makeTask("Học Toán", "pomodoro", 25, "2026-10-20", {
      remainingSeconds: 600,
    });
    d = { ...d, tasks: [t] };
    const next = editTask(d, t.id, { title: "  Học Lý  " });
    expect(next!.tasks.find((x) => x.id === t.id)!.title).toBe("Học Lý");
    expect(next!.tasks.find((x) => x.id === t.id)!.remainingSeconds).toBe(600);
  });

  it("moving to another day drops the timetable badge", () => {
    let d = defaultData();
    const t = makeTask("Học", "pomodoro", 25, "2026-10-20", {
      timeRange: "07:30 - 08:15",
      fromSlotId: "s1",
    });
    d = { ...d, tasks: [t] };
    const next = editTask(d, t.id, { date: "2026-10-21" });
    const edited = next!.tasks.find((x) => x.id === t.id)!;
    expect(edited.date).toBe("2026-10-21");
    expect(edited.timeRange).toBeUndefined();
    expect(edited.fromSlotId).toBeUndefined();
  });

  it("refuses to edit a completed task or an unknown id", () => {
    let d = defaultData();
    const t = makeTask("Học", "pomodoro", 25, "2026-10-20");
    d = { ...d, tasks: [{ ...t, completed: true, rewardClaimed: true }] };
    expect(editTask(d, t.id, { title: "X" })).toBeNull();
    expect(editTask(defaultData(), "nope", { title: "X" })).toBeNull();
  });

  it("falls back to the kind label when the title is blank", () => {
    let d = defaultData();
    const t = makeTask("Học", "pomodoro", 25, "2026-10-20");
    d = { ...d, tasks: [t] };
    const next = editTask(d, t.id, { title: "   " });
    expect(next!.tasks.find((x) => x.id === t.id)!.title.length).toBeGreaterThan(0);
  });
});

describe("water nudge", () => {
  const base = (pomodoros: number, cups = 0) => {
    let d = defaultData();
    d = {
      ...d,
      dailyStats: {
        ...d.dailyStats,
        "2026-10-20": {
          tasks: 0,
          focusMin: pomodoros * 25,
          water: cups,
          treats: 0,
          pomodoros,
        },
      },
    };
    d = {
      ...d,
      game: { ...d.game, water: { date: "2026-10-20", cups, rewarded: false } },
    };
    return d;
  };
  const now = new Date(2026, 9, 20, 20, 0);

  it("nudges right after every 2nd Pomodoro while the goal is not reached", () => {
    expect(shouldNudgeWater(base(1), now)).toBe(false);
    expect(shouldNudgeWater(base(2), now)).toBe(true);
    expect(shouldNudgeWater(base(3), now)).toBe(false);
    expect(shouldNudgeWater(base(4), now)).toBe(true);
  });

  it("does not repeat the same nudge or nudge after the goal", () => {
    expect(shouldNudgeWater(markWaterNudged(base(2), now), now)).toBe(false);
    expect(shouldNudgeWater(base(2, 8), now)).toBe(false);
  });

  it("marks the nudge for today", () => {
    const d = markWaterNudged(base(2), now);
    expect(d.game.water.lastNudgePomodoros).toBe(2);
    expect(d.game.water.date).toBe("2026-10-20");
  });
});

describe("pomodoro presets", () => {
  it("keeps custom durations and normalizes saved presets", () => {
    const d = migrate({
      settings: { pomodoroMinutes: 90, customPresets: [90, 90, 25, 300, "70"] },
    });
    expect(d.settings.pomodoroMinutes).toBe(90);
    expect(d.settings.customPresets).toEqual([70, 90]);
  });

  it("falls back to defaults on bad values", () => {
    const d = migrate({
      settings: { pomodoroMinutes: 9999, customPresets: "nope" },
    });
    expect(d.settings.pomodoroMinutes).toBe(25);
    expect(d.settings.customPresets).toEqual([]);
  });
});

describe("task mood", () => {
  it("records a 1..4 mood on the finished task without touching others", () => {
    const base = defaultData();
    const a = makeTask("Học Toán", "pomodoro", 25, "2026-10-20");
    const b = makeTask("Học Văn", "pomodoro", 25, "2026-10-20");
    const d = { ...base, tasks: [a, b] };
    const next = setTaskMood(d, a.id, 3);
    expect(next.tasks.find((t) => t.id === a.id)?.mood).toBe(3);
    expect(next.tasks.find((t) => t.id === b.id)?.mood).toBeUndefined();
  });

  it("clamps out-of-range moods", () => {
    const base = defaultData();
    const a = makeTask("Học Toán", "pomodoro", 25, "2026-10-20");
    const d = { ...base, tasks: [a] };
    expect(setTaskMood(d, a.id, 99).tasks[0]?.mood).toBe(4);
    expect(setTaskMood(d, a.id, 0).tasks[0]?.mood).toBe(1);
  });
});

describe("focus session log", () => {
  it("records a pomodoro session with time, minutes and kind", () => {
    const now = new Date(2026, 9, 20, 9, 30);
    const r = completePomodoroSession(defaultData(), 25, now);
    const last = r.data.sessionLog.at(-1)!;
    expect(last.at).toBe(now.toISOString());
    expect(last.minutes).toBe(25);
    expect(last.kind).toBe("pomodoro");
  });

  it("records warmup sessions with the warmup kind and a warmup title", () => {
    const r = completePomodoroSession(defaultData(), 5, new Date(2026, 9, 20, 9, 30), "warmup");
    expect(r.data.sessionLog.at(-1)!.kind).toBe("warmup");
    expect(r.data.tasks.at(-1)!.title).toContain("Khởi động");
  });

  it("caps the log at 400 entries", () => {
    let d = defaultData();
    for (let i = 0; i < 405; i++) {
      d = completePomodoroSession(d, 25, new Date(2026, 9, 20, 0, i % 60, i % 60)).data;
    }
    expect(d.sessionLog.length).toBe(400);
  });

  it("mirrors the picked mood into the matching session entry", () => {
    const r = completePomodoroSession(defaultData(), 25, new Date(2026, 9, 20, 9, 30));
    const task = r.data.tasks.at(-1)!;
    const d2 = setTaskMood(r.data, task.id, 2);
    expect(d2.sessionLog.at(-1)!.mood).toBe(2);
  });

  it("migrate keeps a valid session log and drops malformed rows", () => {
    const raw = {
      sessionLog: [
        {
          at: new Date(2026, 9, 20, 8).toISOString(),
          minutes: 25,
          kind: "pomodoro",
        },
        { minutes: "oops" },
        null,
        {
          at: new Date(2026, 9, 20, 9).toISOString(),
          minutes: 5,
          kind: "warmup",
          mood: 3,
        },
      ],
    };
    const d = migrate(raw);
    expect(d.sessionLog.length).toBe(2);
    expect(d.sessionLog[1]!.kind).toBe("warmup");
    expect(d.sessionLog[1]!.mood).toBe(3);
  });

  it("migrate defaults break settings for old files", () => {
    const d = migrate({});
    expect(d.settings.breakMinutes).toBe(5);
    expect(d.settings.autoBreak).toBe(true);
  });
});

describe("display names & theme", () => {
  it("migrate keeps ownerName, petName and themeMode", () => {
    const d = migrate({
      ownerName: "  Tuấn  ",
      petState: { petName: "  Mấm  " },
      settings: { themeMode: "light" },
    });
    expect(d.ownerName).toBe("Tuấn");
    expect(d.petState.petName).toBe("Mấm");
    expect(d.settings.themeMode).toBe("light");
  });

  it("migrate defaults themeMode for old files and rejects invalid values", () => {
    expect(migrate({}).settings.themeMode).toBe("auto");
    expect(migrate({ settings: { themeMode: "rainbow" } }).settings.themeMode).toBe("auto");
  });

  it("migrate clears empty pet names", () => {
    const d = migrate({ petState: { petName: "   " } });
    expect(d.petState.petName).toBeUndefined();
  });

  it("old saves with the removed dragon theme still load without it", () => {
    const d = migrate({ settings: { dragonTheme: true } });
    expect("dragonTheme" in d.settings).toBe(false);
  });
});

describe("task pruning", () => {
  it("drops stale records but keeps pinned and recent tasks", () => {
    const d = defaultData();
    const old = makeTask("cũ kĩ", "custom", 0, "2020-01-01");
    const oldPinned = makeTask("ghim cũ", "custom", 0, "2020-01-02", { pinned: true });
    const recent = makeTask("mới", "custom", 0, shiftDate("2026-10-29", -10));
    const r = pruneTasks({ ...d, tasks: [old, oldPinned, recent, ...d.tasks] }, "2026-10-29");
    expect(r.tasks.some((t) => t.id === old.id)).toBe(false);
    expect(r.tasks.some((t) => t.id === oldPinned.id)).toBe(true);
    expect(r.tasks.some((t) => t.id === recent.id)).toBe(true);
  });

  it("hard-caps the list, dropping the oldest non-pinned records first", () => {
    const d = defaultData();
    const tasks = Array.from({ length: TASK_HARD_CAP + 10 }, (_, i) =>
      makeTask(`t${i}`, "custom", 0, shiftDate("2026-10-29", -((i % 40) + 1))),
    );
    const r = pruneTasks({ ...d, tasks }, "2026-10-29");
    expect(r.tasks.length).toBe(TASK_HARD_CAP);
    const kept = new Set(r.tasks.map((t) => t.id));
    const oldest = [...tasks].sort((a, b) => a.date.localeCompare(b.date))[0]!;
    expect(kept.has(oldest.id)).toBe(false);
  });
});

describe("priority, subtasks & eisenhower", () => {
  it("adds, toggles and removes subtasks cleanly", () => {
    let d = defaultData();
    const task = makeTask("Làm bài tập", "custom", 0, "2026-11-08");
    d = { ...d, tasks: [task] };
    d = addSubtask(d, task.id, "Bài 1 trang 12");
    d = addSubtask(d, task.id, "Bài 2 trang 12");
    expect(d.tasks[0]?.subtasks?.length).toBe(2);
    expect(d.tasks[0]?.subtasks?.[0]?.completed).toBe(false);

    const sub1 = d.tasks[0]?.subtasks?.[0]?.id ?? "";
    d = toggleSubtask(d, task.id, sub1);
    expect(d.tasks[0]?.subtasks?.[0]?.completed).toBe(true);

    d = removeSubtask(d, task.id, sub1);
    expect(d.tasks[0]?.subtasks?.length).toBe(1);
    expect(d.tasks[0]?.subtasks?.[0]?.title).toBe("Bài 2 trang 12");
  });

  it("sets priority and deduces eisenhower quadrant", () => {
    let d = defaultData();
    const task = makeTask("Ôn thi Sử", "custom", 0, "2026-11-08");
    d = { ...d, tasks: [task] };
    d = setTaskPriority(d, task.id, "p1");
    expect(d.tasks[0]?.priority).toBe("p1");
    expect(deduceEisenhower(d.tasks[0]!)).toBe("do_first");

    d = setTaskPriority(d, task.id, "p2");
    expect(deduceEisenhower(d.tasks[0]!)).toBe("schedule");

    d = setTaskEisenhower(d, task.id, "delegate");
    expect(deduceEisenhower(d.tasks[0]!)).toBe("delegate");
  });

  it("edits task priority and notes via editTask", () => {
    let d = defaultData();
    const task = makeTask("Viết luận", "custom", 30, "2026-11-08");
    d = { ...d, tasks: [task] };
    const next = editTask(d, task.id, { priority: "p1", notes: "Nhớ dẫn nguồn" });
    expect(next?.tasks[0]?.priority).toBe("p1");
    expect(next?.tasks[0]?.notes).toBe("Nhớ dẫn nguồn");
  });

  it("deleteSubjectCompletely purges subject across grades, extras, notes, combos, and tasks", () => {
    let d = defaultData();
    d = {
      ...d,
      subjects: ["Toán", "N.Văn", "Tiếng Anh"],
      gradeBook: [
        {
          id: "g1",
          subject: "N.Văn",
          semester: 1,
          type: "tx",
          title: "15p",
          date: "2026-11-08",
          score: 8,
          max: 10,
          createdAt: "2026-11-08",
        },
        {
          id: "g2",
          subject: "Toán",
          semester: 1,
          type: "tx",
          title: "15p",
          date: "2026-11-08",
          score: 9,
          max: 10,
          createdAt: "2026-11-08",
        },
      ],
      gradeExtras: [
        {
          id: "e1",
          subject: "N.Văn",
          semester: 1,
          label: "Miệng",
          score: 8,
          max: 10,
          createdAt: "2026-11-08",
        },
      ],
      gradeTargets: { "N.Văn": 8.5, Toán: 9 },
      subjectNotes: {
        "N.Văn": { note: "Văn học dân gian", topics: [{ name: "Văn học dân gian", mark: "good" }] },
      },
      subjectCombos: { KHTN: ["Toán", "N.Văn"] },
      tasks: [
        makeTask("Soạn bài N.Văn", "pomodoro", 25, "2026-11-08", { subject: "N.Văn" }),
        makeTask("Giải Toán", "pomodoro", 25, "2026-11-08", { subject: "Toán" }),
      ],
    };

    const cleaned = deleteSubjectCompletely(d, "N.Văn");
    expect(cleaned.subjects).toEqual(["Toán", "Tiếng Anh"]);
    expect(cleaned.gradeBook.some((g) => g.subject === "N.Văn")).toBe(false);
    expect(cleaned.gradeExtras.some((e) => e.subject === "N.Văn")).toBe(false);
    expect(cleaned.gradeTargets["N.Văn"]).toBeUndefined();
    expect(cleaned.subjectNotes["N.Văn"]).toBeUndefined();
    expect(cleaned.subjectCombos["KHTN"]).toBeUndefined();
    expect(cleaned.tasks[0]?.subject).toBeUndefined();
    expect(cleaned.tasks[1]?.subject).toBe("Toán");
  });

  it("mergeSubjects renames grades, extras, and tasks from alias to target subject", () => {
    let d = defaultData();
    d = {
      ...d,
      subjects: ["Toán", "N.Văn", "Ngữ Văn"],
      gradeBook: [
        {
          id: "g1",
          subject: "N.Văn",
          semester: 1,
          type: "tx",
          title: "15p",
          date: "2026-11-08",
          score: 8,
          max: 10,
          createdAt: "2026-11-08",
        },
        {
          id: "g2",
          subject: "Ngữ Văn",
          semester: 1,
          type: "gk",
          title: "Giữa kì",
          date: "2026-11-08",
          score: 8.5,
          max: 10,
          createdAt: "2026-11-08",
        },
      ],
      gradeExtras: [
        {
          id: "e1",
          subject: "N.Văn",
          semester: 1,
          label: "Miệng",
          score: 8,
          max: 10,
          createdAt: "2026-11-08",
        },
      ],
      tasks: [makeTask("Học N.Văn", "pomodoro", 25, "2026-11-08", { subject: "N.Văn" })],
    };

    const merged = mergeSubjects(d, "N.Văn", "Ngữ Văn");
    expect(merged.subjects).toEqual(["Toán", "Ngữ Văn"]);
    expect(merged.gradeBook.every((g) => g.subject === "Ngữ Văn")).toBe(true);
    expect(merged.gradeExtras[0]?.subject).toBe("Ngữ Văn");
    expect(merged.tasks[0]?.subject).toBe("Ngữ Văn");
  });

  it("deduces eisenhower quadrant from keywords when not explicitly set", () => {
    const urgentTask = makeTask("Làm bài tập gấp mai nộp", "custom", 20, "2026-11-08");
    expect(deduceEisenhower(urgentTask)).toBe("do_first");

    const gameTask = makeTask("Lướt mạng giải trí cuối tuần", "custom", 30, "2026-11-08");
    expect(deduceEisenhower(gameTask)).toBe("dont_do");

    const quickChore = makeTask("Tưới cây", "custom", 0, "2026-11-08");
    expect(deduceEisenhower(quickChore)).toBe("delegate");
  });
});

import { isChoreTask as _isChore, isStudyTask as _isStudy } from "./model";
describe("hub classification (Học tập vs Việc vặt)", () => {
  it("splits every task into exactly one hub", () => {
    const cases = [
      { kind: "pomodoro" as const },
      { kind: "custom" as const, subject: "Toán học" },
      { kind: "custom" as const },
      { kind: "water" as const },
      { kind: "exercise" as const },
      { kind: "pomodoro" as const, chore: true },
    ];
    const study = cases.map((c) => _isStudy(c));
    expect(study).toEqual([true, true, false, false, false, false]);
    cases.forEach((c) => expect(_isStudy(c)).toBe(!_isChore(c)));
  });
});

import {
  setTaskEisenhower as _setQ,
  setTaskPriority as _setP,
  syncedPriority as _sync,
} from "./model";
describe("priority = Eisenhower quadrant", () => {
  it("keeps both in sync whichever is set", () => {
    let d = defaultData();
    const t = makeTask("Ôn thi", "pomodoro", 25, d.updatedAt.slice(0, 10));
    d = { ...d, tasks: [t] };
    d = _setP(d, t.id, "p3");
    expect(d.tasks[0]).toMatchObject({ priority: "p3", eisenhower: "delegate" });
    d = _setQ(d, t.id, "do_first");
    expect(d.tasks[0]).toMatchObject({ priority: "p1", eisenhower: "do_first" });
    d = _setQ(d, t.id, undefined);
    expect(d.tasks[0]?.priority).toBeUndefined();
    expect(d.tasks[0]?.eisenhower).toBeUndefined();
  });
  it("heals conflicting old data on load (quadrant wins)", () => {
    expect(_sync("p2", "delegate")).toEqual({ priority: "p3", eisenhower: "delegate" });
    expect(_sync("p4", undefined)).toEqual({ priority: "p4", eisenhower: "dont_do" });
    const t = {
      ...makeTask("x", "custom", 10, "2026-12-06"),
      priority: "p2",
      eisenhower: "delegate",
    };
    const m = migrate({ ...defaultData(), tasks: [t] });
    expect(m.tasks[0]).toMatchObject({ priority: "p3", eisenhower: "delegate" });
  });
});
