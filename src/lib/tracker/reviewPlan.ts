// Weekly review planner: xếp ca ôn tập theo môn cho 7 ngày tới.
// Pure rules only — components wire them to the store.
import { dateStr, makeTask, type AppData, type Task } from "./model";
import { shiftDate } from "./gamify";

export const REVIEW_DAYS = 7;
export const REVIEW_MINUTES = 25;

export const isReviewTask = (t: Pick<Task, "reviewPlan">) => t.reviewPlan === true;

/** Thêm một ca ôn `minutes` phút cho `subject` vào `date` (YYYY-MM-DD). */
export function addReviewSession(
  data: AppData,
  date: string,
  subject: string,
  minutes: number = REVIEW_MINUTES,
): { data: AppData; task: Task } {
  const task = makeTask(`Ôn ${subject}`, "pomodoro", Math.max(5, Math.round(minutes)), date, {
    subject,
    reviewPlan: true,
  });
  return { data: { ...data, tasks: [...data.tasks, task] }, task };
}

export function removeReviewSession(data: AppData, id: string): AppData {
  return { ...data, tasks: data.tasks.filter((t) => t.id !== id) };
}

export interface ReviewDayCell {
  open: Task[];
  done: Task[];
  minutes: number; // tổng phút của các ca chưa xong
}

export interface ReviewWeekDay {
  date: string;
  cells: Record<string, ReviewDayCell>;
  totalMinutes: number;
}

/** Lưới ôn tập 7 ngày: mỗi ngày × mỗi môn → các ca ôn đã xếp. */
export function reviewWeek(
  data: Pick<AppData, "tasks">,
  subjects: string[],
  today = dateStr(),
): ReviewWeekDay[] {
  return Array.from({ length: REVIEW_DAYS }, (_, i) => shiftDate(today, i)).map((date) => {
    const cells: Record<string, ReviewDayCell> = {};
    for (const s of subjects) cells[s] = { open: [], done: [], minutes: 0 };
    let totalMinutes = 0;
    for (const t of data.tasks) {
      if (!isReviewTask(t) || t.date !== date || !t.subject) continue;
      const cell = cells[t.subject];
      if (!cell) continue;
      if (t.completed) cell.done.push(t);
      else {
        cell.open.push(t);
        cell.minutes += t.minutes;
        totalMinutes += t.minutes;
      }
    }
    return { date, cells, totalMinutes };
  });
}
