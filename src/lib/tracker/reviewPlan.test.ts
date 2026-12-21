import { describe, expect, it } from "vitest";
import { defaultData, migrate, makeTask, type AppData } from "./model";
import {
  addReviewSession,
  isReviewTask,
  removeReviewSession,
  reviewWeek,
  REVIEW_DAYS,
  REVIEW_MINUTES,
} from "./reviewPlan";

const today = "2026-12-21";
const subjects = ["Toán", "Văn"];

function withTasks(...tasks: ReturnType<typeof makeTask>[]): AppData {
  return { ...defaultData(), tasks };
}

describe("dòng thời gian ôn tập", () => {
  it("thêm ca ôn 25p gắn môn và cờ reviewPlan", () => {
    const d = defaultData();
    const r = addReviewSession(d, today, "Toán");
    const t = r.data.tasks.at(-1)!;
    expect(t.minutes).toBe(REVIEW_MINUTES);
    expect(t.subject).toBe("Toán");
    expect(t.date).toBe(today);
    expect(t.kind).toBe("pomodoro");
    expect(isReviewTask(t)).toBe(true);
    expect(r.task.id).toBe(t.id);
  });

  it("reviewWeek trả về đúng 7 ngày, gom ca theo môn", () => {
    let d = defaultData();
    d = addReviewSession(d, today, "Toán").data;
    d = addReviewSession(d, today, "Toán").data;
    d = addReviewSession(d, "2026-12-23", "Văn").data;
    // Ca thường cùng môn/ngày không lọt vào lưới ôn tập.
    d = {
      ...d,
      tasks: [...d.tasks, makeTask("Bài tập tay", "pomodoro", 30, today, { subject: "Toán" })],
    };
    const week = reviewWeek(d, subjects, today);
    expect(week).toHaveLength(REVIEW_DAYS);
    expect(week[0]!.date).toBe(today);
    expect(week[0]!.cells["Toán"]!.open).toHaveLength(2);
    expect(week[0]!.cells["Toán"]!.minutes).toBe(50);
    expect(week[0]!.cells["Văn"]!.open).toHaveLength(0);
    expect(week[2]!.date).toBe("2026-12-23");
    expect(week[2]!.cells["Văn"]!.open).toHaveLength(1);
    expect(week[0]!.totalMinutes).toBe(50);
  });

  it("ca đã xong tách riêng, không tính phút kế hoạch", () => {
    const { data } = addReviewSession(defaultData(), today, "Toán");
    const t = { ...data.tasks[0]!, completed: true };
    const week = reviewWeek(withTasks(t), subjects, today);
    expect(week[0]!.cells["Toán"]!.done).toHaveLength(1);
    expect(week[0]!.cells["Toán"]!.open).toHaveLength(0);
    expect(week[0]!.cells["Toán"]!.minutes).toBe(0);
    expect(week[0]!.totalMinutes).toBe(0);
  });

  it("bỏ môn khỏi danh sách thì ca của môn đó không hiện", () => {
    const { data } = addReviewSession(defaultData(), today, "Toán");
    const week = reviewWeek(data, ["Văn"], today);
    expect(week[0]!.cells["Toán"]).toBeUndefined();
  });

  it("removeReviewSession xóa đúng ca", () => {
    const { data, task } = addReviewSession(defaultData(), today, "Toán");
    const next = removeReviewSession(data, task.id);
    expect(next.tasks).toHaveLength(0);
  });

  it("migrate giữ cờ reviewPlan của task cũ/mới", () => {
    const t = { ...makeTask("Ôn Toán", "pomodoro", 25, today), reviewPlan: true };
    const d = migrate({ ...defaultData(), tasks: [t] });
    expect(isReviewTask(d.tasks[0]!)).toBe(true);
    const d2 = migrate({
      ...defaultData(),
      tasks: [makeTask("Bình thường", "pomodoro", 25, today)],
    });
    expect(d2.tasks[0]!.reviewPlan).toBeUndefined();
  });
});
