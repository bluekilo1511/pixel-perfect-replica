import { describe, expect, it } from "vitest";
import { defaultData, makeTask, migrate } from "./model";
import { autoSchedule, busyBlocks, dropMinute, orderBy } from "./autoSchedule";
import { fixedBlocksFor, normalizeFixedBlocks } from "./fixedBlocks";

const today = "2026-12-13"; // Chủ nhật → dayIndex 0

describe("smarter scheduling", () => {
  const a = makeTask("Ôn Văn", "pomodoro", 60, today, { priority: "p1" });
  const b = makeTask("Ôn Toán", "pomodoro", 20, today, { priority: "p3" });
  const c = makeTask("Ôn Anh", "pomodoro", 40, today, { priority: "p2" });

  it("orders by priority, short-first, long-first", () => {
    expect(orderBy([a, b, c], "priority").map((t) => t.title)).toEqual([
      "Ôn Văn",
      "Ôn Anh",
      "Ôn Toán",
    ]);
    expect(orderBy([a, b, c], "short").map((t) => t.title)).toEqual([
      "Ôn Toán",
      "Ôn Anh",
      "Ôn Văn",
    ]);
    expect(orderBy([a, b, c], "long").map((t) => t.title)).toEqual(["Ôn Văn", "Ôn Anh", "Ôn Toán"]);
  });

  it("keeps the user's own order when keepOrder is set", () => {
    const r = autoSchedule([b, c, a], [], {
      from: 19 * 60,
      until: 23 * 60,
      breakMin: 0,
      keepOrder: true,
    });
    expect(r.placed.map((p) => p.taskId)).toEqual([b.id, c.id, a.id]);
  });

  it("avoids fixed daily blocks (meal, shower) without them being tasks", () => {
    const d = {
      ...defaultData(),
      fixedBlocks: normalizeFixedBlocks([
        { id: "f1", title: "Ăn tối", emoji: "🍲", start: "19:20", end: "20:00", days: [0, 1] },
      ]),
    };
    const busy = busyBlocks(d, today, 0);
    expect(busy.some((x) => x.fixed && x.label.includes("Ăn tối"))).toBe(true);
    const r = autoSchedule([c], busy, { from: 19 * 60, until: 23 * 60, breakMin: 0 });
    expect(r.placed[0]!.start).toBe(20 * 60); // 40p không lọt 19:00–19:20 → sau bữa tối
    // Ngày không chọn (T3) hoặc tắt riêng hôm nay thì không né.
    expect(busyBlocks(d, today, 2).some((x) => x.fixed)).toBe(false);
    const skipped = { ...d, fixedBlocks: d.fixedBlocks.map((f) => ({ ...f, skipDate: today })) };
    expect(fixedBlocksFor(skipped.fixedBlocks, 0, today)).toEqual([]);
    expect(fixedBlocksFor(skipped.fixedBlocks, 1, "2026-12-14")).toHaveLength(1);
  });

  it("survives reload and drops invalid blocks", () => {
    const r = migrate(
      JSON.parse(
        JSON.stringify({
          ...defaultData(),
          fixedBlocks: [
            { id: "ok", title: "Tắm", emoji: "🚿", start: "19:15", end: "19:45" },
            { id: "bad", title: "X", start: "20:00", end: "19:00" },
          ],
        }),
      ),
    );
    expect(r.fixedBlocks?.map((f) => f.id)).toEqual(["ok"]);
    expect(r.fixedBlocks?.[0]?.days).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("snaps a drop position to 15-minute steps inside the hour row", () => {
    expect(dropMinute(14, 0)).toBe(14 * 60);
    expect(dropMinute(14, 0.55)).toBe(14 * 60 + 30);
    expect(dropMinute(14, 1.2)).toBe(14 * 60 + 45);
  });
});
