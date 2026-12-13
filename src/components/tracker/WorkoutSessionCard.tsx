import React, { useEffect, useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import {
  logWorkoutSession,
  saveWorkoutRoutine,
  deleteWorkoutRoutine,
  touchWorkoutRoutine,
  uid,
} from "@/lib/tracker/model";
import {
  routineTotalMinutes,
  workoutXp,
  type RoutineExercise,
  type WorkoutCategory,
} from "@/lib/tracker/workout";
import {
  ListOrdered,
  Play,
  Pause,
  SkipForward,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  X,
  Save,
  Trash2,
  FolderOpen,
  Flag,
} from "lucide-react";
import { toast } from "sonner";

/** Một bài trong buổi đang soạn / đang tập. */
export interface DraftExercise extends RoutineExercise {
  key: string;
  status?: "done" | "skipped" | undefined;
  actualMin?: number | undefined;
}

export interface WorkoutDraft {
  name: string;
  routineId?: string | undefined;
  items: DraftExercise[];
  /** Chế độ tập theo chuỗi */
  guided: boolean;
  current: number;
  elapsedSec: number; // giây đã tích lũy cho bài hiện tại (lúc tạm dừng)
  runningSince?: number | undefined; // epoch ms khi đang chạy
}

const DRAFT_KEY = "bluelizard.workoutDraft.v1";
const EMPTY: WorkoutDraft = { name: "", items: [], guided: false, current: 0, elapsedSec: 0 };

const newKey = () => Math.random().toString(36).slice(2, 10);

export const CATEGORY_LABEL: Record<WorkoutCategory, string> = {
  calisthenics: "Calisthenics",
  gym: "Gym",
  cardio: "Cardio",
  yoga: "Yoga",
  other: "Khác",
};

function loadDraft(): WorkoutDraft {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return EMPTY;
    const d = JSON.parse(raw) as Partial<WorkoutDraft>;
    if (!d || !Array.isArray(d.items)) return EMPTY;
    return {
      ...EMPTY,
      ...d,
      items: d.items
        .filter((i) => i && typeof i.title === "string")
        .map((i) => ({ ...i, key: i.key || newKey() })),
    };
  } catch {
    return EMPTY;
  }
}

/** Buổi tập đang soạn được giữ lại khi chuyển tab / tải lại trang. */
export function useWorkoutDraft() {
  const [draft, setDraft] = useState<WorkoutDraft>(EMPTY);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setDraft(loadDraft());
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      if (!draft.items.length && !draft.name) window.localStorage.removeItem(DRAFT_KEY);
      else window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* ignore quota */
    }
  }, [draft, ready]);
  const addExercise = (e: RoutineExercise) =>
    setDraft((d) => ({ ...d, items: [...d.items, { ...e, key: newKey() }].slice(0, 30) }));
  return { draft, setDraft, addExercise };
}

const fmt = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const elapsedOf = (d: WorkoutDraft, now: number) =>
  d.elapsedSec + (d.runningSince ? Math.max(0, (now - d.runningSince) / 1000) : 0);

const numOrUndef = (v: string) => {
  const n = Number(v);
  return v.trim() && Number.isFinite(n) && n > 0 ? n : undefined;
};

export const WorkoutSessionCard: React.FC<{
  draft: WorkoutDraft;
  setDraft: React.Dispatch<React.SetStateAction<WorkoutDraft>>;
}> = ({ draft, setDraft }) => {
  const { data, update } = useTracker();
  const routines = data.workoutRoutines ?? [];
  const [now, setNow] = useState(() => Date.now());
  const [quickTitle, setQuickTitle] = useState("");
  const [quickMin, setQuickMin] = useState(5);

  useEffect(() => {
    if (!draft.runningSince) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [draft.runningSince]);

  const items = draft.items;
  const planned = routineTotalMinutes(items);
  const finishedAll = draft.guided && draft.current >= items.length;
  const cur = draft.guided ? items[draft.current] : undefined;
  const elapsed = elapsedOf(draft, now);

  const patchItem = (key: string, patch: Partial<DraftExercise>) =>
    setDraft((d) => ({
      ...d,
      items: d.items.map((i) => (i.key === key ? { ...i, ...patch } : i)),
    }));
  const move = (idx: number, dir: -1 | 1) =>
    setDraft((d) => {
      const j = idx + dir;
      if (j < 0 || j >= d.items.length) return d;
      const arr = [...d.items];
      [arr[idx], arr[j]] = [arr[j]!, arr[idx]!];
      return { ...d, items: arr };
    });
  const remove = (key: string) =>
    setDraft((d) => ({ ...d, items: d.items.filter((i) => i.key !== key) }));

  const addQuick = (e: React.FormEvent) => {
    e.preventDefault();
    const t = quickTitle.trim();
    if (!t) return;
    setDraft((d) => ({
      ...d,
      items: [
        ...d.items,
        {
          key: newKey(),
          title: t,
          category: "other" as WorkoutCategory,
          minutes: Math.max(1, quickMin),
        },
      ].slice(0, 30),
    }));
    setQuickTitle("");
  };

  const loadRoutine = (id: string) => {
    const r = routines.find((x) => x.id === id);
    if (!r) return;
    if (
      draft.guided &&
      !finishedAll &&
      !window.confirm("Đang tập dở một buổi. Bỏ buổi đó để nạp giáo án mới?")
    )
      return;
    setDraft({
      ...EMPTY,
      name: r.name,
      routineId: r.id,
      items: r.exercises.map((e) => ({ ...e, key: newKey() })),
    });
    toast.success(`Đã nạp giáo án "${r.name}" (${r.exercises.length} bài)`);
  };

  /**
   * Lưu giáo án.
   * - mode "update": ghi lại đúng giáo án đang nạp (chỉ hiện khi có giáo án đang nạp).
   * - mode "new": luôn hỏi tên. Trùng tên giáo án khác → hỏi ghi đè; khác tên → tạo giáo án MỚI,
   *   không bao giờ âm thầm đè lên giáo án đang nạp.
   */
  const saveRoutine = (mode: "update" | "new") => {
    if (!items.length) {
      toast.error("Chuỗi đang trống, thêm vài bài trước đã nhé!");
      return;
    }
    const loaded = draft.routineId ? routines.find((r) => r.id === draft.routineId) : undefined;
    let name = draft.name.trim();
    let id: string;
    let updating = false;
    if (mode === "update" && loaded) {
      id = loaded.id;
      name = name || loaded.name;
      updating = true;
    } else {
      const typed = window.prompt(
        "Đặt tên cho giáo án mới (VD: Ngày tay, Cardio sáng…)",
        loaded ? "" : name,
      );
      if (!typed?.trim()) return;
      name = typed.trim().slice(0, 60);
      const same = routines.find((r) => r.name.trim().toLowerCase() === name.toLowerCase());
      if (same) {
        if (!window.confirm(`Đã có giáo án "${same.name}". Ghi đè lên nó?`)) return;
        id = same.id;
        updating = true;
      } else {
        id = uid("rtn");
      }
    }
    const exercises = items.map(({ title, category, minutes, sets, reps, weightKg }) => ({
      title,
      category,
      minutes,
      sets,
      reps,
      weightKg,
    }));
    update((d) => saveWorkoutRoutine(d, name, exercises, id));
    setDraft((d) => ({ ...d, name, routineId: id }));
    toast.success(updating ? `Đã cập nhật giáo án "${name}"` : `Đã lưu giáo án mới "${name}"`);
  };

  const removeRoutine = (id: string, name: string) => {
    if (!window.confirm(`Xóa giáo án "${name}"? (Lịch sử các buổi đã tập vẫn giữ nguyên)`)) return;
    update((d) => deleteWorkoutRoutine(d, id));
    if (draft.routineId === id) setDraft((d) => ({ ...d, routineId: undefined }));
  };

  const start = () => {
    if (!items.length) {
      toast.error("Thêm ít nhất 1 bài vào chuỗi trước khi bắt đầu!");
      return;
    }
    setDraft((d) => ({
      ...d,
      guided: true,
      current: 0,
      elapsedSec: 0,
      runningSince: Date.now(),
      items: d.items.map((i) => ({ ...i, status: undefined, actualMin: undefined })),
    }));
    if (draft.routineId) update((d) => touchWorkoutRoutine(d, draft.routineId!));
  };

  const togglePause = () =>
    setDraft((d) =>
      d.runningSince
        ? { ...d, elapsedSec: elapsedOf(d, Date.now()), runningSince: undefined }
        : { ...d, runningSince: Date.now() },
    );

  const advance = (status: "done" | "skipped") =>
    setDraft((d) => {
      const item = d.items[d.current];
      if (!item) return d;
      const sec = elapsedOf(d, Date.now());
      const actualMin = status === "done" ? Math.max(1, Math.round(sec / 60)) : undefined;
      const nextIdx = d.current + 1;
      return {
        ...d,
        items: d.items.map((i, k) => (k === d.current ? { ...i, status, actualMin } : i)),
        current: nextIdx,
        elapsedSec: 0,
        runningSince: nextIdx < d.items.length && d.runningSince ? Date.now() : undefined,
      };
    });

  const cancelGuided = () => {
    if (!window.confirm("Dừng buổi tập? Các bài đã làm sẽ không được lưu.")) return;
    setDraft((d) => ({
      ...d,
      guided: false,
      current: 0,
      elapsedSec: 0,
      runningSince: undefined,
      items: d.items.map((i) => ({ ...i, status: undefined, actualMin: undefined })),
    }));
  };

  /** Lưu buổi: chế độ tập theo chuỗi → các bài đã xong (phút thực tế); không thì toàn bộ chuỗi theo phút dự kiến. */
  const saveSession = () => {
    const list = draft.guided
      ? items
          .filter((i) => i.status === "done")
          .map((i) => ({ ...i, minutes: i.actualMin ?? i.minutes }))
      : items;
    if (!list.length) {
      toast.error("Chưa có bài nào hoàn thành để lưu.");
      return;
    }
    if (
      !draft.guided &&
      !window.confirm(
        `Lưu cả buổi ${list.length} bài · ${routineTotalMinutes(list)} phút (theo số phút đã nhập)?`,
      )
    )
      return;
    const payload = list.map(({ title, category, minutes, sets, reps, weightKg }) => ({
      title,
      category,
      minutes,
      sets,
      reps,
      weightKg,
    }));
    const sessionName = draft.name || "Buổi tập";
    update((d) => logWorkoutSession(d, sessionName, payload).data);
    const totalMin = payload.reduce((a, e) => a + Math.max(1, Math.round(e.minutes)), 0);
    const totalXp = payload.reduce((a, e) => a + workoutXp(e.minutes), 0);
    toast.success(`Đã lưu buổi tập: ${payload.length} bài · ${totalMin} phút!`, {
      description: `+${totalXp} XP cho Bé Cưng 🐾`,
    });
    // Giữ nguyên chuỗi để lần sau tập tiếp, chỉ reset trạng thái.
    setDraft((d) => ({
      ...d,
      guided: false,
      current: 0,
      elapsedSec: 0,
      runningSince: undefined,
      items: d.items.map((i) => ({ ...i, status: undefined, actualMin: undefined })),
    }));
  };

  const doneCount = items.filter((i) => i.status === "done").length;
  const doneMin = items.reduce((a, i) => a + (i.status === "done" ? (i.actualMin ?? 0) : 0), 0);

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
          <ListOrdered className="w-4 h-4 text-primary" />
          Chuỗi bài trong buổi
        </h3>
        {items.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {items.length} bài · dự kiến {planned} phút
          </span>
        )}
      </div>

      {/* Giáo án đã lưu */}
      {routines.length > 0 && !draft.guided && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Giáo án đã lưu</p>
          <div className="flex flex-wrap gap-2">
            {routines.map((r) => (
              <div
                key={r.id}
                className={`group flex items-center rounded-lg border text-xs transition ${
                  draft.routineId === r.id
                    ? "border-primary bg-primary/10"
                    : "border-border/70 bg-background"
                }`}
              >
                <button
                  type="button"
                  onClick={() => loadRoutine(r.id)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 font-medium text-foreground hover:text-primary"
                  title="Nạp giáo án này vào buổi"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  {r.name}
                  <span className="text-muted-foreground font-normal">
                    · {r.exercises.length} bài · {routineTotalMinutes(r.exercises)}p
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeRoutine(r.id, r.name)}
                  className="px-1.5 py-1.5 text-muted-foreground hover:text-destructive"
                  aria-label={`Xóa giáo án ${r.name}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Đang tập theo chuỗi */}
      {draft.guided && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-center space-y-3">
          {!finishedAll && cur ? (
            <>
              <p className="text-xs font-semibold text-primary">
                Bài {draft.current + 1}/{items.length}
                {draft.name ? ` · ${draft.name}` : ""}
              </p>
              <p className="text-lg font-black text-foreground">{cur.title}</p>
              <p className="text-xs text-muted-foreground">
                Dự kiến {cur.minutes} phút
                {cur.sets && cur.reps ? ` · ${cur.sets} hiệp × ${cur.reps} reps` : ""}
                {cur.weightKg ? ` · ${cur.weightKg} kg` : ""}
              </p>
              <div className="text-4xl font-black font-mono tracking-wider text-foreground">
                {fmt(elapsed)}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={togglePause}
                  className="px-3.5 py-2 rounded-xl bg-secondary text-secondary-foreground font-semibold text-sm flex items-center gap-1.5"
                >
                  {draft.runningSince ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  {draft.runningSince ? "Tạm dừng" : "Tiếp tục"}
                </button>
                <button
                  type="button"
                  onClick={() => advance("done")}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm flex items-center gap-1.5 hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4" /> Xong bài này
                </button>
                <button
                  type="button"
                  onClick={() => advance("skipped")}
                  className="px-3 py-2 rounded-xl border border-border text-muted-foreground text-sm flex items-center gap-1.5 hover:text-foreground"
                >
                  <SkipForward className="w-4 h-4" /> Bỏ qua
                </button>
              </div>
              {items[draft.current + 1] && (
                <p className="text-[11px] text-muted-foreground">
                  Tiếp theo: {items[draft.current + 1]!.title}
                </p>
              )}
            </>
          ) : (
            <>
              <Flag className="w-8 h-8 mx-auto text-primary" />
              <p className="text-base font-bold text-foreground">Hết chuỗi rồi! 🎉</p>
              <p className="text-xs text-muted-foreground">
                Đã xong {doneCount}/{items.length} bài · {doneMin} phút tập thực tế
              </p>
            </>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={saveSession}
              disabled={!doneCount}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" /> Lưu buổi ({doneCount} bài · {doneMin}p)
            </button>
            <button
              type="button"
              onClick={cancelGuided}
              className="px-3 py-2 text-xs text-muted-foreground hover:text-destructive"
            >
              Hủy buổi
            </button>
          </div>
        </div>
      )}

      {/* Danh sách bài */}
      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
          Chưa có bài nào. Thêm nhanh ở dưới, hoặc điền form "Ghi nhận bài tập" rồi bấm{" "}
          <b>Thêm vào chuỗi</b>.
        </div>
      ) : (
        <ol className="space-y-1.5">
          {items.map((it, idx) => {
            const isCur = draft.guided && idx === draft.current;
            return (
              <li
                key={it.key}
                className={`flex flex-wrap items-center gap-2 rounded-xl border px-2.5 py-2 text-sm ${
                  isCur
                    ? "border-primary bg-primary/10"
                    : it.status === "done"
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : it.status === "skipped"
                        ? "border-border/50 opacity-60"
                        : "border-border/60 bg-background"
                }`}
              >
                <span className="w-5 text-center text-xs font-bold text-muted-foreground">
                  {it.status === "done" ? "✓" : it.status === "skipped" ? "–" : idx + 1}
                </span>
                <span
                  className={`min-w-0 flex-1 font-semibold text-foreground ${it.status === "skipped" ? "line-through" : ""}`}
                >
                  {it.title}
                  <span className="ml-1.5 text-[10px] font-medium uppercase text-muted-foreground">
                    {CATEGORY_LABEL[it.category]}
                  </span>
                </span>
                {draft.guided ? (
                  <span className="text-xs text-muted-foreground">
                    {it.status === "done" ? `${it.actualMin}p thực tế` : `${it.minutes}p`}
                  </span>
                ) : (
                  <>
                    <label className="flex items-center gap-1 text-xs text-muted-foreground">
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={it.minutes}
                        onChange={(e) =>
                          patchItem(it.key, {
                            minutes: Math.max(1, Math.min(300, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-14 rounded-lg border border-input bg-background px-1.5 py-1 text-xs text-foreground"
                        aria-label="Số phút"
                      />
                      p
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder="hiệp"
                      value={it.sets ?? ""}
                      onChange={(e) => patchItem(it.key, { sets: numOrUndef(e.target.value) })}
                      className="w-14 rounded-lg border border-input bg-background px-1.5 py-1 text-xs text-foreground"
                      aria-label="Số hiệp"
                    />
                    <span className="text-xs text-muted-foreground">×</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="reps"
                      value={it.reps ?? ""}
                      onChange={(e) => patchItem(it.key, { reps: numOrUndef(e.target.value) })}
                      className="w-14 rounded-lg border border-input bg-background px-1.5 py-1 text-xs text-foreground"
                      aria-label="Reps mỗi hiệp"
                    />
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => move(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                        aria-label="Lên"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(idx, 1)}
                        disabled={idx === items.length - 1}
                        className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                        aria-label="Xuống"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(it.key)}
                        className="p-1 text-muted-foreground hover:text-destructive"
                        aria-label="Bỏ khỏi chuỗi"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {!draft.guided && (
        <>
          <form onSubmit={addQuick} className="flex gap-2">
            <input
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Thêm nhanh bài vào chuỗi…"
              className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <input
              type="number"
              min={1}
              max={300}
              value={quickMin}
              onChange={(e) => setQuickMin(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 rounded-xl border border-input bg-background px-2 py-2 text-sm text-foreground"
              aria-label="Số phút"
            />
            <button
              type="submit"
              className="rounded-xl bg-secondary px-3 text-sm font-semibold text-secondary-foreground"
            >
              Thêm
            </button>
          </form>

          {items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
              <button
                type="button"
                onClick={start}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-1.5 shadow"
              >
                <Play className="w-4 h-4 fill-current" /> Bắt đầu tập theo chuỗi
              </button>
              <button
                type="button"
                onClick={saveSession}
                className="px-3 py-2 rounded-xl border border-border text-sm font-semibold text-foreground flex items-center gap-1.5 hover:bg-accent"
                title="Đã tập xong rồi, ghi nhận nhanh theo số phút đã nhập"
              >
                <CheckCircle2 className="w-4 h-4" /> Ghi nhận cả buổi
              </button>
              {draft.routineId && routines.some((r) => r.id === draft.routineId) && (
                <button
                  type="button"
                  onClick={() => saveRoutine("update")}
                  className="px-3 py-2 rounded-xl border border-border text-sm font-semibold text-foreground flex items-center gap-1.5 hover:bg-accent"
                  title="Ghi lại thay đổi vào giáo án đang nạp"
                >
                  <Save className="w-4 h-4" /> Cập nhật "
                  {routines.find((r) => r.id === draft.routineId)?.name}"
                </button>
              )}
              <button
                type="button"
                onClick={() => saveRoutine("new")}
                className="px-3 py-2 rounded-xl border border-border text-sm font-semibold text-foreground flex items-center gap-1.5 hover:bg-accent"
                title="Lưu chuỗi này thành một giáo án mới (không đè giáo án cũ)"
              >
                <Save className="w-4 h-4" /> Lưu thành giáo án mới
              </button>
              {draft.routineId && (
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, routineId: undefined, name: "" }))}
                  className="px-2 py-2 text-xs text-muted-foreground hover:text-foreground"
                  title="Giữ các bài nhưng tách khỏi giáo án đang nạp"
                >
                  Tách khỏi giáo án
                </button>
              )}
              <button
                type="button"
                onClick={() => window.confirm("Xóa toàn bộ chuỗi đang soạn?") && setDraft(EMPTY)}
                className="ml-auto p-2 text-muted-foreground hover:text-destructive"
                aria-label="Xóa chuỗi"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
