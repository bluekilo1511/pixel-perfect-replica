// Pure auto-scheduling rules for the Timeline view (no browser APIs → testable).
import type { AppData, Task } from "./model";
import { fixedBlocksFor } from "./fixedBlocks";

export const DAY_START_MIN = 6 * 60; // timeline starts at 06:00
export const DAY_END_MAX = 23 * 60 + 59;

export interface Block {
  start: number; // minutes from 00:00
  end: number;
  label: string;
  taskId?: string;
  fixed?: boolean; // khung giờ cố định (ăn, tắm…)
}

export interface Placement {
  taskId: string;
  start: number;
  end: number;
}

export interface AutoScheduleOptions {
  from: number; // earliest start (minutes)
  until: number; // everything must end by this
  breakMin: number; // gap kept after each block
  step?: number; // round starts up to this many minutes (default 5)
  /** Giữ nguyên thứ tự `tasks` truyền vào (người dùng tự sắp) thay vì sắp theo ưu tiên. */
  keepOrder?: boolean;
}

export type OrderMode = "priority" | "short" | "long" | "manual";

export interface AutoScheduleResult {
  placed: Placement[];
  unplaced: string[]; // task ids that did not fit
}

const HM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export function parseHM(s: string | undefined | null): number | null {
  if (!s) return null;
  const m = HM.exec(s.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function fmtHM(min: number): string {
  const v = Math.max(0, Math.min(DAY_END_MAX, Math.round(min)));
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
}

/** Start/end of a task on the timeline, or null when it has no time. */
export function taskWindow(t: Pick<Task, "remindAt" | "timeRange" | "minutes">): {
  start: number;
  end: number;
} | null {
  const [a, b] = (t.timeRange ?? "").split("-").map((x) => x.trim());
  const start = parseHM(t.remindAt) ?? parseHM(a);
  if (start === null) return null;
  const rangeEnd = parseHM(b);
  const dur = Math.max(t.minutes || 0, 5);
  const end = rangeEnd !== null && rangeEnd > start ? rangeEnd : start + dur;
  return { start, end };
}

/** Tasks the auto-scheduler may (re)place: today, not done, timed, and without a fixed time. */
export function schedulableTasks(tasks: Task[], today: string, reshuffleAuto: boolean): Task[] {
  return tasks.filter((t) => {
    if (t.date !== today || t.completed || !(t.minutes > 0)) return false;
    if (t.fromSlotId) return false; // timetable-made tasks keep their slot time
    const timed = taskWindow(t) !== null;
    if (!timed) return true;
    return reshuffleAuto && t.autoScheduled === true;
  });
}

/** Everything already occupying today's timeline: school, personal schedule, timed tasks. */
export function busyBlocks(
  data: Pick<AppData, "timetable" | "personal" | "tasks" | "fixedBlocks">,
  today: string,
  dayIndex: number,
  excludeTaskIds: ReadonlySet<string> = new Set(),
): Block[] {
  const blocks: Block[] = [];
  const addSlots = (
    slots: { start: string; end: string; title: string }[] | undefined,
    tag: string,
  ) => {
    for (const s of slots ?? []) {
      const a = parseHM(s.start);
      const b = parseHM(s.end);
      if (a === null || b === null || b <= a) continue;
      blocks.push({ start: a, end: b, label: `${tag} ${s.title}`.trim() });
    }
  };
  addSlots(data.timetable.days[dayIndex]?.slots, "🏫");
  addSlots(data.personal.days[dayIndex]?.slots, "📅");
  for (const f of fixedBlocksFor(data.fixedBlocks, dayIndex, today)) {
    const a = parseHM(f.start);
    const b = parseHM(f.end);
    if (a === null || b === null || b <= a) continue;
    blocks.push({ start: a, end: b, label: `${f.emoji} ${f.title}`, fixed: true });
  }
  for (const t of data.tasks) {
    if (t.date !== today || t.completed || excludeTaskIds.has(t.id)) continue;
    const w = taskWindow(t);
    if (w) blocks.push({ ...w, label: t.title, taskId: t.id });
  }
  return blocks.sort((x, y) => x.start - y.start);
}

const PRIO_RANK: Record<string, number> = { p1: 0, p2: 1, p3: 2, p4: 3 };

/** Order: priority (P1 first, none ≈ P3), exam prep first, then the list's own order. */
export function scheduleOrder(tasks: Task[]): Task[] {
  return tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => {
      const pa = PRIO_RANK[a.t.priority ?? "p3"] ?? 2;
      const pb = PRIO_RANK[b.t.priority ?? "p3"] ?? 2;
      if (pa !== pb) return pa - pb;
      const ea = a.t.examId ? 0 : 1;
      const eb = b.t.examId ? 0 : 1;
      if (ea !== eb) return ea - eb;
      return a.i - b.i;
    })
    .map((x) => x.t);
}

/** Thứ tự xếp theo chế độ người dùng chọn; "manual" giữ nguyên thứ tự truyền vào. */
export function orderBy(tasks: Task[], mode: OrderMode): Task[] {
  if (mode === "manual") return [...tasks];
  if (mode === "priority") return scheduleOrder(tasks);
  const base = scheduleOrder(tasks); // hòa thì vẫn theo ưu tiên
  const rank = new Map(base.map((t, i) => [t.id, i]));
  const dir = mode === "short" ? 1 : -1;
  return [...base].sort(
    (a, b) => dir * (a.minutes - b.minutes) || (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0),
  );
}

/** Greedy first-fit: each task goes into the earliest free gap that holds it. */
export function autoSchedule(
  tasks: Task[],
  busy: Block[],
  opts: AutoScheduleOptions,
): AutoScheduleResult {
  const step = Math.max(1, opts.step ?? 5);
  const roundUp = (m: number) => Math.ceil(m / step) * step;
  const occupied: { start: number; end: number }[] = busy.map((b) => ({
    start: b.start,
    end: b.end,
  }));
  const placed: Placement[] = [];
  const unplaced: string[] = [];
  const from = Math.max(DAY_START_MIN, opts.from);
  const until = Math.min(DAY_END_MAX, opts.until);

  for (const t of opts.keepOrder ? tasks : scheduleOrder(tasks)) {
    const dur = Math.max(5, Math.round(t.minutes));
    let start = roundUp(from);
    let found: number | null = null;
    // Walk forward past any block that overlaps [start, start + dur + break).
    for (let guard = 0; guard < 500 && start + dur <= until; guard++) {
      const clash = occupied.find(
        (o) => start < o.end + opts.breakMin && start + dur + opts.breakMin > o.start,
      );
      if (!clash) {
        found = start;
        break;
      }
      start = roundUp(clash.end + opts.breakMin);
    }
    if (found === null) {
      unplaced.push(t.id);
      continue;
    }
    const p = { taskId: t.id, start: found, end: found + dur };
    placed.push(p);
    occupied.push({ start: p.start, end: p.end });
  }
  placed.sort((a, b) => a.start - b.start);
  return { placed, unplaced };
}

/** Writes a time window onto a task (badge + same-day reminder). */
export function withWindow<T extends Task>(t: T, start: number, end: number, auto?: boolean): T {
  const next = { ...t, timeRange: `${fmtHM(start)} - ${fmtHM(end)}`, remindAt: fmtHM(start) } as T;
  if (auto !== undefined) {
    if (auto) (next as Task).autoScheduled = true;
    else delete (next as Task).autoScheduled;
  }
  return next;
}

/** Moves a timed task earlier/later by delta minutes, keeping its length; null if it can't move. */
export function shiftTask<T extends Task>(t: T, delta: number): T | null {
  const w = taskWindow(t);
  if (!w) return null;
  const len = w.end - w.start;
  const start = Math.max(0, Math.min(DAY_END_MAX - len, w.start + delta));
  if (start === w.start) return null;
  return withWindow(t, start, start + len);
}

/** Moves a task to start at a new time, keeping its length. */
export function moveTaskTo<T extends Task>(t: T, start: number): T {
  const w = taskWindow(t);
  const len = w ? w.end - w.start : Math.max(5, t.minutes || 30);
  const s = Math.max(0, Math.min(DAY_END_MAX - len, start));
  return withWindow(t, s, s + len);
}

/** Removes the time from a task (back to "chưa có giờ"). */
export function clearWindow<T extends Task>(t: T): T {
  const next = { ...t } as Task;
  delete next.timeRange;
  delete next.remindAt;
  delete next.autoScheduled;
  return next as T;
}

/** Giờ bắt đầu khi thả vào hàng `hour` ở vị trí `frac` (0–1) của hàng, làm tròn theo `snap` phút. */
export function dropMinute(hour: number, frac: number, snap = 15): number {
  const f = Math.max(0, Math.min(0.999, frac));
  const m = Math.floor((f * 60) / snap) * snap;
  return Math.max(0, Math.min(DAY_END_MAX, hour * 60 + m));
}

/** First block (other than the task itself) that overlaps the window, for warnings. */
export function findClash(
  busy: Block[],
  start: number,
  end: number,
  selfId?: string,
): Block | null {
  return busy.find((b) => b.taskId !== selfId && start < b.end && end > b.start) ?? null;
}
