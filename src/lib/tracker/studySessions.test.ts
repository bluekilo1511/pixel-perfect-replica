import { describe, expect, it } from "vitest";
import { defaultData, ensureDailyPins, makeTask, migrate, type AppData } from "./model";
import {
  mergeStudyTasks,
  mergeSuggestions,
  midBreakAllowance,
  midBreaksLeft,
} from "./studySessions";

const day = "2026-12-15";
function withTasks(...tasks: ReturnType<typeof makeTask>[]): AppData {
  return { ...defaultData(), tasks };
}

describe("nghỉ giữa buổi", () => {
  it("phiên >50p được 2 lần, 25–50p được 1 lần, ngắn hơn không có", () => {
    expect(midBreakAllowance(60)).toBe(2);
    expect(midBreakAllowance(51)).toBe(2);
    expect(midBreakAllowance(50)).toBe(1);
    expect(midBreakAllowance(25)).toBe(1);
    expect(midBreakAllowance(20)).toBe(0);
  });
  it("trừ lượt đã dùng và tính theo kế hoạch gốc", () => {
    const t = makeTask("Hóa", "pomodoro", 60, day);
    expect(midBreaksLeft({ ...t, midBreaks: 1 })).toBe(1);
    expect(midBreaksLeft({ ...t, midBreaks: 2 })).toBe(0);
    expect(midBreaksLeft({ ...t, minutes: 30, plannedMinutes: 60 })).toBe(2);
  });
  it("migrate giữ số lượt nghỉ của ca chưa xong", () => {
    const t = { ...makeTask("Hóa", "pomodoro", 60, day), midBreaks: 1 };
    const m = migrate({ ...defaultData(), tasks: [t] });
    expect(m.tasks[0]!.midBreaks).toBe(1);
  });
});

describe("gộp ca", () => {
  it("cộng phút và thời gian còn lại, giữ ca đầu", () => {
    const a = {
      ...makeTask("Bài 1", "pomodoro", 45, day, { subject: "Hóa học" }),
      remainingSeconds: 30 * 60,
    };
    const b = makeTask("Bài 2", "pomodoro", 30, day, { subject: "Hóa học" });
    const r = mergeStudyTasks(withTasks(a, b), [a.id, b.id]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.tasks).toHaveLength(1);
    const m = r.data.tasks[0]!;
    expect(m.id).toBe(a.id);
    expect(m.title).toBe("Bài 1 + Bài 2");
    expect(m.minutes).toBe(75);
    expect(m.remainingSeconds).toBe(60 * 60); // 15p đã học được giữ lại
  });
  it("chuyển phiên đã ghi của ca bị gộp sang ca giữ lại", () => {
    const a = {
      ...makeTask("A", "pomodoro", 20, day),
      completed: true,
      completedAt: "2026-12-15T02:00:00Z",
    };
    const b = {
      ...makeTask("B", "pomodoro", 15, day),
      completed: true,
      completedAt: "2026-12-15T03:00:00Z",
    };
    const data = {
      ...withTasks(a, b),
      sessionLog: [{ at: b.completedAt, minutes: 15, kind: "pomodoro" as const, taskId: b.id }],
    };
    const r = mergeStudyTasks(data, [a.id, b.id]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.sessionLog[0]!.taskId).toBe(a.id);
    expect(r.data.tasks[0]!.minutes).toBe(35);
    expect(r.data.tasks[0]!.completedAt).toBe(b.completedAt);
  });
  it("từ chối ca đang chạy, khác ngày hoặc lẫn xong/chưa xong", () => {
    const a = makeTask("A", "pomodoro", 20, day);
    const b = makeTask("B", "pomodoro", 20, day);
    const c = makeTask("C", "pomodoro", 20, "2026-12-16");
    const d = { ...makeTask("D", "pomodoro", 20, day), completed: true };
    const data = withTasks(a, b, c, d);
    expect(mergeStudyTasks(data, [a.id, b.id], b.id).ok).toBe(false);
    expect(mergeStudyTasks(data, [a.id, c.id]).ok).toBe(false);
    expect(mergeStudyTasks(data, [a.id, d.id]).ok).toBe(false);
    expect(mergeStudyTasks(data, [a.id]).ok).toBe(false);
  });
  it("gộp ca ghim không làm hỏng template hàng ngày", () => {
    const a = { ...makeTask("Tiếng Anh", "pomodoro", 45, day), pinned: true };
    const b = makeTask("Toán", "pomodoro", 15, day);
    const r = mergeStudyTasks(withTasks(a, b), [a.id, b.id]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // merged = phiên hôm nay, không ghim, đủ 60p
    const merged = r.data.tasks.find((t) => t.id === a.id)!;
    expect(merged.minutes).toBe(60);
    expect(merged.pinned).toBe(false);
    // template ghim được đậu lại ngày mai — phiên sau merge xong mới quay lại nguyên 45p
    const tpl = r.data.tasks.find((t) => t.id !== a.id && t.pinned)!;
    expect(tpl.title).toBe("Tiếng Anh");
    expect(tpl.minutes).toBe(45);
    expect(tpl.date).toBe("2026-12-16");
    expect(tpl.completed).toBe(false);
    expect(tpl.remainingSeconds).toBe(45 * 60);

    // ensureDailyPins chạy liên tục trong ngày không được hồi sinh template hôm nay
    const sameDay = ensureDailyPins(r.data, day);
    expect(
      sameDay.tasks.filter((t) => t.pinned && t.date === day && t.title === "Tiếng Anh"),
    ).toHaveLength(0);
    // sang ngày mai template xuất hiện lại đúng kế hoạch
    const nextDay = ensureDailyPins(sameDay, "2026-12-16");
    const back = nextDay.tasks.find((t) => t.pinned && t.title === "Tiếng Anh")!;
    expect(back.date).toBe("2026-12-16");
    expect(back.minutes).toBe(45);
    expect(back.completed).toBe(false);
  });
  it("gợi ý gộp các ca cùng môn", () => {
    const a = makeTask("A", "pomodoro", 20, day, { subject: "Hóa học" });
    const b = makeTask("B", "pomodoro", 20, day, { subject: "Hóa học" });
    const c = makeTask("C", "pomodoro", 20, day, { subject: "Vật lí" });
    expect(mergeSuggestions([a, b, c])).toEqual([{ subject: "Hóa học", ids: [a.id, b.id] }]);
  });
});
