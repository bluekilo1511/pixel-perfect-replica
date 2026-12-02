import { dateStr, uid } from "./model";

export type WorkoutCategory = "calisthenics" | "gym" | "cardio" | "yoga" | "other";

export interface WorkoutEntry {
  id: string;
  title: string;
  category: WorkoutCategory;
  minutes: number;
  sets?: number | undefined;
  reps?: number | undefined;
  weightKg?: number | undefined;
  date: string; // YYYY-MM-DD
  completedAt: string; // ISO
  notes?: string | undefined;
  xpEarned: number;
}

export const WORKOUT_PRESETS: { title: string; category: WorkoutCategory; defaultMinutes: number; defaultSets?: number; defaultReps?: number }[] = [
  { title: "Hít đất (Push-ups)", category: "calisthenics", defaultMinutes: 10, defaultSets: 4, defaultReps: 15 },
  { title: "Squat (Gập gối)", category: "calisthenics", defaultMinutes: 10, defaultSets: 4, defaultReps: 20 },
  { title: "Plank (Siết cơ bụng)", category: "calisthenics", defaultMinutes: 5, defaultSets: 3, defaultReps: 60 },
  { title: "Kéo xà đơn (Pull-ups)", category: "calisthenics", defaultMinutes: 12, defaultSets: 4, defaultReps: 8 },
  { title: "Chạy bộ / Đi bộ nhanh", category: "cardio", defaultMinutes: 20 },
  { title: "Nhảy dây (Jumping rope)", category: "cardio", defaultMinutes: 15, defaultSets: 3, defaultReps: 100 },
  { title: "Gập bụng (Sit-ups)", category: "calisthenics", defaultMinutes: 10, defaultSets: 3, defaultReps: 25 },
  { title: "Giãn cơ / Yoga nhẹ", category: "yoga", defaultMinutes: 15 },
];

export function normalizeWorkouts(raw: unknown): WorkoutEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): WorkoutEntry[] => {
    if (!x || typeof x !== "object") return [];
    const r = x as Record<string, unknown>;
    const title = typeof r.title === "string" ? r.title.trim().slice(0, 100) : "";
    if (!title) return [];
    const minutes = Math.max(1, Math.min(600, typeof r.minutes === "number" ? Math.round(r.minutes) : 10));
    const sets = typeof r.sets === "number" && r.sets > 0 ? Math.min(100, Math.round(r.sets)) : undefined;
    const reps = typeof r.reps === "number" && r.reps > 0 ? Math.min(10000, Math.round(r.reps)) : undefined;
    const weightKg = typeof r.weightKg === "number" && r.weightKg > 0 ? Math.min(1000, Math.round(r.weightKg * 10) / 10) : undefined;
    const category: WorkoutCategory = ["calisthenics", "gym", "cardio", "yoga", "other"].includes(String(r.category))
      ? (r.category as WorkoutCategory)
      : "other";
    const date = typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : dateStr();
    const completedAt = typeof r.completedAt === "string" ? r.completedAt : new Date().toISOString();
    const notes = typeof r.notes === "string" && r.notes.trim() ? r.notes.trim().slice(0, 500) : undefined;
    const xpEarned = typeof r.xpEarned === "number" ? r.xpEarned : Math.max(10, Math.min(100, Math.round(minutes * 1.5)));

    return [{
      id: typeof r.id === "string" && r.id ? r.id : uid("wkt"),
      title,
      category,
      minutes,
      sets,
      reps,
      weightKg,
      date,
      completedAt,
      notes,
      xpEarned,
    }];
  }).slice(-500); // keep up to 500 entries
}

export function calculateWorkoutStats(workouts: WorkoutEntry[]) {
  const totalMinutes = workouts.reduce((acc, w) => acc + w.minutes, 0);
  const totalReps = workouts.reduce((acc, w) => acc + ((w.sets || 1) * (w.reps || 0)), 0);
  const totalSessions = workouts.length;

  const dates = Array.from(new Set(workouts.map((w) => w.date))).sort().reverse();
  const today = dateStr();
  const todayWorkouts = workouts.filter((w) => w.date === today);
  const todayMinutes = todayWorkouts.reduce((acc, w) => acc + w.minutes, 0);
  const todayReps = todayWorkouts.reduce((acc, w) => acc + ((w.sets || 1) * (w.reps || 0)), 0);

  return {
    totalMinutes,
    totalReps,
    totalSessions,
    todayMinutes,
    todayReps,
    activeDays: dates.length,
  };
}
