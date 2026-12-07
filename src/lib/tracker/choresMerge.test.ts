import { describe, expect, it } from "vitest";
import { completeTask, defaultData, ensureDailyPins, makeTask } from "./model";

const day = new Date(2026, 9, 23, 10, 0);

describe("việc vặt: thưởng thấp + gộp Việc cần làm", () => {
  it("việc vặt chỉ cho 1 xu, không XP, không vé quay, không đánh boss", () => {
    const d0 = defaultData();
    const t = makeTask("Đổ rác", "custom", 0, "2026-10-23", { chore: true });
    const r = completeTask({ ...d0, tasks: [t] }, t.id, day, () => 0);
    expect(r.data.game.catCoins).toBe(d0.game.catCoins + 1);
    expect(r.data.game.xp).toBe(d0.game.xp);
    expect(r.data.game.spinTickets).toBe(d0.game.spinTickets);
    expect(r.drop).toBeNull();
    expect(r.bossDefeated).toBe(false);
  });

  it("việc vặt bấm giờ ≥ 15 phút được 2 xu", () => {
    const d0 = defaultData();
    const t = makeTask("Rửa chén", "custom", 15, "2026-10-23", { chore: true });
    const r = completeTask({ ...d0, tasks: [t] }, t.id, day);
    expect(r.data.game.catCoins).toBe(d0.game.catCoins + 2);
  });

  it("Việc cần làm cũ thành việc vặt ghim 0 phút, giữ trạng thái tick hôm nay", () => {
    const d0 = defaultData();
    const d = {
      ...d0,
      notes: [
        { id: "n1", title: "Dậy sớm 6h", lastDoneDate: "2026-10-23", createdAt: "x" },
        { id: "n2", title: "Đọc 10 trang", lastDoneDate: null, createdAt: "x" },
      ],
    } as typeof d0;
    const next = ensureDailyPins(d, "2026-10-23");
    expect(next.notes).toEqual([]);
    const chores = next.tasks.filter((t) => t.chore && t.pinned && t.minutes === 0);
    expect(chores.map((t) => t.title).sort()).toEqual(["Dậy sớm 6h", "Đọc 10 trang"]);
    expect(chores.find((t) => t.title === "Dậy sớm 6h")!.completed).toBe(true);
    // chạy lại không nhân bản
    expect(ensureDailyPins(next, "2026-10-23").tasks.length).toBe(next.tasks.length);
  });
});
