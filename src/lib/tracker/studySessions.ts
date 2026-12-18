/**
 * Study-session helpers: mid-session breaks and merging two study tasks
 * ("ca") that were created separately by mistake.
 */
import { shiftDate } from "./gamify";
import { uid, type AppData, type Task } from "./model";

/** Length of one mid-session break, in minutes (adjustable on the break banner). */
export const MID_BREAK_MINUTES = 5;

/**
 * How many short breaks a session may take, by its planned length:
 * over 50 minutes → 2, 25–50 minutes → 1, shorter → none.
 */
export function midBreakAllowance(minutes: number): number {
  if (!(minutes > 0)) return 0;
  if (minutes > 50) return 2;
  if (minutes >= 25) return 1;
  return 0;
}

export function midBreaksUsed(task: Pick<Task, "midBreaks">): number {
  const n = Number(task.midBreaks);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function midBreaksLeft(
  task: Pick<Task, "minutes" | "plannedMinutes" | "midBreaks">,
): number {
  const planned = task.plannedMinutes ?? task.minutes;
  return Math.max(0, midBreakAllowance(planned) - midBreaksUsed(task));
}

export type MergeResult =
  { ok: true; data: AppData; mergedId: string } | { ok: false; error: string };

/** Seconds still to run on a task's countdown. */
const leftOf = (t: Task) => (t.remainingSeconds > 0 ? t.remainingSeconds : t.minutes * 60);

/**
 * Merges study tasks into the first id. Planned minutes and time already
 * studied add up; sub-steps and notes are kept; finished sessions logged for
 * the merged tasks move to the kept one so statistics don't change.
 * All tasks must be on the same day and either all open or all done.
 */
export function mergeStudyTasks(
  data: AppData,
  ids: string[],
  runningTaskId?: string | null,
): MergeResult {
  const unique = [...new Set(ids)];
  if (unique.length < 2) return { ok: false, error: "Chọn ít nhất 2 ca để gộp." };
  const tasks = unique.map((id) => data.tasks.find((t) => t.id === id));
  if (tasks.some((t) => !t)) return { ok: false, error: "Có ca không còn tồn tại." };
  const list = tasks as Task[];
  const primary = list[0]!;
  if (runningTaskId && unique.includes(runningTaskId))
    return { ok: false, error: "Tạm dừng đồng hồ trước khi gộp ca đang chạy." };
  if (list.some((t) => t.date !== primary.date))
    return { ok: false, error: "Chỉ gộp được các ca trong cùng một ngày." };
  if (list.some((t) => t.completed !== primary.completed))
    return {
      ok: false,
      error:
        "Không gộp ca đã xong với ca chưa xong. Hoàn thành hoặc hoàn tác cho giống nhau trước.",
    };
  if (list.some((t) => t.minutes <= 0))
    return { ok: false, error: "Chỉ gộp được các ca có bấm giờ." };

  const rest = list.slice(1);
  const restIds = new Set(rest.map((t) => t.id));

  const titles: string[] = [];
  for (const t of list) {
    const s = t.title.trim();
    if (s && !titles.some((x) => x.toLowerCase() === s.toLowerCase())) titles.push(s);
  }
  const title = titles.join(" + ").slice(0, 200) || primary.title;
  const subject = primary.subject ?? rest.find((t) => t.subject)?.subject;
  const subtasks = list.flatMap((t) => t.subtasks ?? []);
  const notes = list
    .map((t) => (typeof t.notes === "string" ? t.notes.trim() : ""))
    .filter(Boolean)
    .join("\n")
    .slice(0, 2000);
  const interruptions = list.reduce((s, t) => s + (t.interruptions ?? 0), 0);
  const minutes = list.reduce((s, t) => s + t.minutes, 0);

  // Pinned tasks are recurring daily templates — merging must NOT rewrite the
  // template (minutes/title would leak into every future day). The merged task
  // becomes a one-day, unpinned session, and each pinned source is parked one
  // day FORWARD so it resurfaces the day after the merged session with its
  // original plan. Parking backward does not work: ensureDailyPins runs every
  // 20s and migrates any pinned task dated before today, which would resurrect
  // the template the same day (or drop it on a title+kind dedupe hit).
  const pinnedSources = list.filter((t) => t.pinned);
  const hasPinned = pinnedSources.length > 0;
  const parkedTemplates: Task[] = pinnedSources.map((t) => {
    const planMin = t.plannedMinutes ?? t.minutes;
    const {
      plannedMinutes: _pm,
      midBreaks: _mb,
      completedAt: _ca,
      rewardClaimed: _rr,
      ...rest
    } = t;
    return {
      ...rest,
      id: uid("task"),
      date: shiftDate(t.date, 1),
      pinned: true,
      completed: false,
      completedAt: null,
      rewardClaimed: false,
      minutes: planMin,
      remainingSeconds: planMin * 60,
      ...(t.subtasks ? { subtasks: t.subtasks.map((s) => ({ ...s, completed: false })) } : {}),
    };
  });

  let merged: Task = {
    ...primary,
    title,
    minutes,
    ...(subject ? { subject } : {}),
    ...(subtasks.length ? { subtasks } : {}),
    ...(notes ? { notes } : {}),
    ...(interruptions > 0 ? { interruptions } : {}),
    ...(hasPinned ? { pinned: false } : {}),
  };

  if (primary.completed) {
    const anyPlanned = list.some((t) => t.plannedMinutes);
    const planned = list.reduce((s, t) => s + (t.plannedMinutes ?? t.minutes), 0);
    const completedAt =
      list
        .map((t) => t.completedAt)
        .filter((x): x is string => !!x)
        .sort()
        .pop() ?? primary.completedAt;
    merged = {
      ...merged,
      completedAt,
      remainingSeconds: 0,
      ...(anyPlanned && planned > minutes ? { plannedMinutes: planned } : {}),
    };
    if (!(anyPlanned && planned > minutes)) delete merged.plannedMinutes;
  } else {
    const { plannedMinutes: _pm, ...open } = merged;
    merged = {
      ...open,
      remainingSeconds: list.reduce((s, t) => s + leftOf(t), 0),
      midBreaks: Math.min(
        midBreakAllowance(minutes),
        list.reduce((s, t) => s + midBreaksUsed(t), 0),
      ),
    };
    if (!merged.midBreaks) delete merged.midBreaks;
  }

  const sessionLog = data.sessionLog.map((s) =>
    s.taskId && restIds.has(s.taskId) ? { ...s, taskId: primary.id } : s,
  );
  return {
    ok: true,
    mergedId: primary.id,
    data: {
      ...data,
      sessionLog,
      tasks: [
        ...data.tasks
          .filter((t) => !restIds.has(t.id))
          .map((t) => (t.id === primary.id ? merged : t)),
        ...parkedTemplates,
      ],
    },
  };
}

/** Groups of ≥2 same-subject study tasks on one day that look like split sessions. */
export function mergeSuggestions(tasks: Task[]): { subject: string; ids: string[] }[] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.subject || t.minutes <= 0) continue;
    const k = `${t.completed ? 1 : 0}|${t.subject}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.values()]
    .filter((g) => g.length >= 2)
    .map((g) => ({ subject: g[0]!.subject!, ids: g.map((t) => t.id) }));
}
