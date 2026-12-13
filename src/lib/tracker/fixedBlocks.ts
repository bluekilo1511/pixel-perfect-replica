// Khung giờ cố định hằng ngày (ăn, tắm, ngủ trưa…): bộ tự xếp lịch & kéo thả tự né,
// không phải nhập lại thành việc mỗi ngày.

export interface FixedBlock {
  id: string;
  title: string;
  emoji: string;
  start: string; // HH:MM
  end: string; // HH:MM
  days: number[]; // 0 = CN … 6 = T7
  /** Ngày (YYYY-MM-DD) người dùng tạm tắt khung này; chỉ có tác dụng đúng ngày đó. */
  skipDate?: string | undefined;
}

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const DAY_LABELS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export const FIXED_BLOCK_PRESETS: Omit<FixedBlock, "id" | "days">[] = [
  { emoji: "🍳", title: "Ăn sáng", start: "06:30", end: "07:00" },
  { emoji: "🍚", title: "Ăn trưa", start: "11:30", end: "12:15" },
  { emoji: "😴", title: "Ngủ trưa", start: "12:15", end: "13:00" },
  { emoji: "🍲", title: "Ăn tối", start: "18:30", end: "19:15" },
  { emoji: "🚿", title: "Tắm", start: "19:15", end: "19:45" },
  { emoji: "🛏️", title: "Đi ngủ", start: "23:00", end: "23:59" },
];

const HM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const toMin = (s: string) => {
  const m = HM.exec(s.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export function normalizeFixedBlocks(raw: unknown): FixedBlock[] {
  if (!Array.isArray(raw)) return [];
  const out: FixedBlock[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const start = typeof o["start"] === "string" ? o["start"] : "";
    const end = typeof o["end"] === "string" ? o["end"] : "";
    const a = toMin(start);
    const b = toMin(end);
    if (a === null || b === null || b <= a) continue;
    const days = Array.isArray(o["days"])
      ? [...new Set(o["days"].filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))]
      : ALL_DAYS;
    out.push({
      id: typeof o["id"] === "string" && o["id"] ? o["id"] : `fb_${out.length}_${a}`,
      title: (typeof o["title"] === "string" && o["title"].trim()) || "Bận",
      emoji: (typeof o["emoji"] === "string" && o["emoji"]) || "⛔",
      start,
      end,
      days: days.sort(),
      ...(typeof o["skipDate"] === "string" ? { skipDate: o["skipDate"] } : {}),
    });
  }
  return out.slice(0, 30);
}

/** Khung cố định có hiệu lực vào ngày `date` (thứ `dayIndex`), sắp theo giờ. */
export function fixedBlocksFor(
  blocks: FixedBlock[] | undefined,
  dayIndex: number,
  date: string,
): FixedBlock[] {
  return (blocks ?? [])
    .filter((b) => b.days.includes(dayIndex) && b.skipDate !== date)
    .sort((x, y) => (toMin(x.start) ?? 0) - (toMin(y.start) ?? 0));
}
