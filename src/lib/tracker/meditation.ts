import { dateStr, uid } from "./model";

export type MeditationTechnique = "silent" | "breathing_478" | "box_breathing" | "ambient";

export interface MeditationEntry {
  id: string;
  minutes: number;
  date: string; // YYYY-MM-DD
  completedAt: string; // ISO
  reflection?: string | undefined;
  mood?: number | undefined; // 1: Thảnh thơi, 2: Nhẹ nhõm, 3: Tập trung, 4: Sảng khoái
  technique: MeditationTechnique;
  xpEarned: number;
}

export const MEDITATION_PRESETS = [
  { minutes: 3, label: "3 phút — Tĩnh tâm nhanh" },
  { minutes: 5, label: "5 phút — Thư giãn xả stress" },
  { minutes: 10, label: "10 phút — Thiền sâu & Khởi động lại" },
  { minutes: 15, label: "15 phút — Tĩnh lặng tuyệt đối" },
  { minutes: 20, label: "20 phút — Chánh niệm sâu" },
];

export function normalizeMeditations(raw: unknown): MeditationEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((x): MeditationEntry[] => {
      if (!x || typeof x !== "object") return [];
      const r = x as Record<string, unknown>;
      if (typeof r.minutes !== "number" && !r.id && !r.reflection) return [];
      const minutes = Math.max(
        1,
        Math.min(180, typeof r.minutes === "number" ? Math.round(r.minutes) : 5),
      );
      const technique: MeditationTechnique = [
        "silent",
        "breathing_478",
        "box_breathing",
        "ambient",
      ].includes(String(r.technique))
        ? (r.technique as MeditationTechnique)
        : "silent";
      const date =
        typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : dateStr();
      const completedAt =
        typeof r.completedAt === "string" ? r.completedAt : new Date().toISOString();
      const reflection =
        typeof r.reflection === "string" && r.reflection.trim()
          ? r.reflection.trim().slice(0, 500)
          : undefined;
      const mood = typeof r.mood === "number" && r.mood >= 1 && r.mood <= 4 ? r.mood : undefined;
      const xpEarned =
        typeof r.xpEarned === "number"
          ? r.xpEarned
          : Math.max(10, Math.min(100, Math.round(minutes * 2)));

      return [
        {
          id: typeof r.id === "string" && r.id ? r.id : uid("med"),
          minutes,
          date,
          completedAt,
          reflection,
          mood,
          technique,
          xpEarned,
        },
      ];
    })
    .slice(-500); // keep up to 500 entries
}

export function calculateMeditationStats(meditations: MeditationEntry[]) {
  const totalMinutes = meditations.reduce((acc, m) => acc + m.minutes, 0);
  const totalSessions = meditations.length;

  const dates = Array.from(new Set(meditations.map((m) => m.date)))
    .sort()
    .reverse();
  const today = dateStr();
  const todayMeditations = meditations.filter((m) => m.date === today);
  const todayMinutes = todayMeditations.reduce((acc, m) => acc + m.minutes, 0);

  return {
    totalMinutes,
    totalSessions,
    todayMinutes,
    todaySessions: todayMeditations.length,
    activeDays: dates.length,
  };
}
