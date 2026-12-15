import { describe, expect, it } from "vitest";
import { EMPTY_STATS, liveStreak, markPlayed, normalizeStats, recordWin } from "./sudokuStats";
import { clearNotesAfterPlace, emptyNotes, normalizeNotes, toggleNote } from "./sudoku";

describe("chuỗi ngày Sudoku", () => {
  it("tăng khi chơi ngày liền kề, reset khi bỏ ngày", () => {
    let s = markPlayed(EMPTY_STATS, "2026-12-13");
    s = markPlayed(s, "2026-12-13");
    s = markPlayed(s, "2026-12-14");
    expect(s.streak).toBe(2);
    expect(s.daysPlayed).toBe(2);
    s = markPlayed(s, "2026-12-17");
    expect(s.streak).toBe(1);
    expect(s.best).toBe(2);
  });
  it("chuỗi vẫn sống tới hết hôm sau", () => {
    const s = markPlayed(EMPTY_STATS, "2026-12-14");
    expect(liveStreak(s, "2026-12-15")).toBe(1);
    expect(liveStreak(s, "2026-12-16")).toBe(0);
  });
  it("thắng ghi kỷ lục thời gian", () => {
    let s = recordWin(EMPTY_STATS, "2026-12-15", "easy", 300);
    s = recordWin(s, "2026-12-15", "easy", 400);
    expect(s.wins).toBe(2);
    expect(s.bestTimes.easy).toBe(300);
    expect(normalizeStats(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe("ghi chú Sudoku", () => {
  it("bật/tắt số ghi chú và xóa ở ô liên quan khi điền", () => {
    let n = toggleNote(emptyNotes(), 1, 5);
    n = toggleNote(n, 9, 5);
    n = toggleNote(n, 80, 5);
    n = toggleNote(n, 0, 3);
    n = clearNotesAfterPlace(n, 0, 5);
    expect(n[0]).toEqual([]);
    expect(n[1]).toEqual([]);
    expect(n[9]).toEqual([]);
    expect(n[80]).toEqual([5]);
    expect(toggleNote(n, 80, 5)[80]).toEqual([]);
  });
  it("bản lưu cũ không có ghi chú vẫn tải được", () => {
    expect(normalizeNotes(undefined)).toHaveLength(81);
    expect(normalizeNotes(Array(81).fill([9, 9, 0, 2]))[0]).toEqual([2, 9]);
  });
});
