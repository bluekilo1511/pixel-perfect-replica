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
  /** Bài thuộc một buổi tập nhiều bài: cùng sessionId = cùng buổi. */
  sessionId?: string | undefined;
  sessionName?: string | undefined;
}

/** Một bài trong chuỗi buổi tập (giáo án). minutes = phút dự kiến. */
export interface RoutineExercise {
  title: string;
  category: WorkoutCategory;
  minutes: number;
  sets?: number | undefined;
  reps?: number | undefined;
  weightKg?: number | undefined;
}

/** Chuỗi bài đã lưu để dùng lại cho các buổi sau. */
export interface WorkoutRoutine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  createdAt: string;
  lastUsedAt?: string | undefined;
}

const CATEGORIES: WorkoutCategory[] = ["calisthenics", "gym", "cardio", "yoga", "other"];

export function normalizeRoutineExercise(raw: unknown): RoutineExercise | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim().slice(0, 100) : "";
  if (!title) return null;
  const minutes = Math.max(
    1,
    Math.min(
      300,
      typeof r.minutes === "number" && Number.isFinite(r.minutes) ? Math.round(r.minutes) : 10,
    ),
  );
  const pos = (v: unknown, max: number, dec = false) =>
    typeof v === "number" && Number.isFinite(v) && v > 0
      ? Math.min(max, dec ? Math.round(v * 10) / 10 : Math.round(v))
      : undefined;
  return {
    title,
    category: CATEGORIES.includes(r.category as WorkoutCategory)
      ? (r.category as WorkoutCategory)
      : "other",
    minutes,
    sets: pos(r.sets, 100),
    reps: pos(r.reps, 10000),
    weightKg: pos(r.weightKg, 1000, true),
  };
}

export function normalizeRoutines(raw: unknown): WorkoutRoutine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((x): WorkoutRoutine[] => {
      if (!x || typeof x !== "object") return [];
      const r = x as Record<string, unknown>;
      const name = typeof r.name === "string" ? r.name.trim().slice(0, 60) : "";
      const exercises = Array.isArray(r.exercises)
        ? r.exercises
            .map(normalizeRoutineExercise)
            .filter((e): e is RoutineExercise => !!e)
            .slice(0, 30)
        : [];
      if (!name || !exercises.length) return [];
      return [
        {
          id: typeof r.id === "string" && r.id ? r.id : uid("rtn"),
          name,
          exercises,
          createdAt: typeof r.createdAt === "string" ? r.createdAt : new Date().toISOString(),
          ...(typeof r.lastUsedAt === "string" ? { lastUsedAt: r.lastUsedAt } : {}),
        },
      ];
    })
    .slice(0, 50);
}

/** XP cho một bài tập theo số phút (khớp logWorkout). */
export function workoutXp(minutes: number): number {
  return Math.max(15, Math.min(120, Math.round(Math.max(1, Math.round(minutes)) * 2)));
}

export function routineTotalMinutes(exercises: RoutineExercise[]): number {
  return exercises.reduce((a, e) => a + e.minutes, 0);
}

/** Số buổi tập: các bài cùng sessionId tính là 1 buổi. */
export function countWorkoutSessions(workouts: WorkoutEntry[]): number {
  return new Set(workouts.map((w) => w.sessionId ?? w.id)).size;
}

export const WORKOUT_PRESETS: {
  title: string;
  category: WorkoutCategory;
  defaultMinutes: number;
}[] = [
  { title: "Hít đất (Push-ups)", category: "calisthenics", defaultMinutes: 10 },
  { title: "Squat (Gập gối)", category: "calisthenics", defaultMinutes: 10 },
  { title: "Plank (Siết cơ bụng)", category: "calisthenics", defaultMinutes: 5 },
  { title: "Kéo xà đơn (Pull-ups)", category: "calisthenics", defaultMinutes: 10 },
  { title: "Chạy bộ / Đi bộ nhanh", category: "cardio", defaultMinutes: 20 },
  { title: "Nhảy dây (Jumping rope)", category: "cardio", defaultMinutes: 15 },
  { title: "Gập bụng (Sit-ups)", category: "calisthenics", defaultMinutes: 10 },
  { title: "Giãn cơ / Yoga nhẹ", category: "yoga", defaultMinutes: 15 },
];

export function normalizeWorkouts(raw: unknown): WorkoutEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((x): WorkoutEntry[] => {
      if (!x || typeof x !== "object") return [];
      const r = x as Record<string, unknown>;
      const title = typeof r.title === "string" ? r.title.trim().slice(0, 100) : "";
      if (!title) return [];
      const minutes = Math.max(
        1,
        Math.min(600, typeof r.minutes === "number" ? Math.round(r.minutes) : 10),
      );
      const sets =
        typeof r.sets === "number" && r.sets > 0 ? Math.min(100, Math.round(r.sets)) : undefined;
      const reps =
        typeof r.reps === "number" && r.reps > 0 ? Math.min(10000, Math.round(r.reps)) : undefined;
      const weightKg =
        typeof r.weightKg === "number" && r.weightKg > 0
          ? Math.min(1000, Math.round(r.weightKg * 10) / 10)
          : undefined;
      const category: WorkoutCategory = ["calisthenics", "gym", "cardio", "yoga", "other"].includes(
        String(r.category),
      )
        ? (r.category as WorkoutCategory)
        : "other";
      const date =
        typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : dateStr();
      const completedAt =
        typeof r.completedAt === "string" ? r.completedAt : new Date().toISOString();
      const notes =
        typeof r.notes === "string" && r.notes.trim() ? r.notes.trim().slice(0, 500) : undefined;
      const sessionId = typeof r.sessionId === "string" && r.sessionId ? r.sessionId : undefined;
      const sessionName =
        typeof r.sessionName === "string" && r.sessionName.trim()
          ? r.sessionName.trim().slice(0, 60)
          : undefined;
      const xpEarned =
        typeof r.xpEarned === "number"
          ? r.xpEarned
          : Math.max(10, Math.min(100, Math.round(minutes * 1.5)));

      return [
        {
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
          ...(sessionId ? { sessionId } : {}),
          ...(sessionName ? { sessionName } : {}),
        },
      ];
    })
    .slice(-500); // keep up to 500 entries
}

export function calculateWorkoutStats(workouts: WorkoutEntry[]) {
  const totalMinutes = workouts.reduce((acc, w) => acc + w.minutes, 0);
  const totalReps = workouts.reduce((acc, w) => acc + (w.sets || 1) * (w.reps || 0), 0);
  const totalSessions = countWorkoutSessions(workouts);

  const dates = Array.from(new Set(workouts.map((w) => w.date)))
    .sort()
    .reverse();
  const today = dateStr();
  const todayWorkouts = workouts.filter((w) => w.date === today);
  const todayMinutes = todayWorkouts.reduce((acc, w) => acc + w.minutes, 0);
  const todayReps = todayWorkouts.reduce((acc, w) => acc + (w.sets || 1) * (w.reps || 0), 0);

  return {
    totalMinutes,
    totalReps,
    totalSessions,
    todayMinutes,
    todayReps,
    todayWorkoutsCount: todayWorkouts.length,
    activeDays: dates.length,
  };
}
