import React, { useState, useEffect } from "react";
import { useTracker } from "@/lib/tracker/store";
import {
  WORKOUT_PRESETS,
  calculateWorkoutStats,
  workoutXp,
  type WorkoutCategory,
  type WorkoutEntry,
} from "@/lib/tracker/workout";
import { WorkoutSessionCard, useWorkoutDraft, CATEGORY_LABEL } from "./WorkoutSessionCard";
import { logWorkout, deleteWorkout, dateStr } from "@/lib/tracker/model";
import {
  Dumbbell,
  Flame,
  Clock,
  Play,
  Square,
  Plus,
  Trash2,
  Activity,
  Sparkles,
  CheckCircle2,
  CalendarCheck,
  ListOrdered,
} from "lucide-react";
import { toast } from "sonner";

export const FitnessTab: React.FC = () => {
  const { data, update } = useTracker();
  const workouts = data.workouts ?? [];
  const stats = calculateWorkoutStats(workouts);
  const { draft, setDraft, addExercise } = useWorkoutDraft();

  // Form State - chỉ tính thời gian tập thực tế (minutes), không nhân hiệp hay reps
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<WorkoutCategory>("calisthenics");
  const [minutes, setMinutes] = useState(15);
  const [sets, setSets] = useState<string>("");
  const [reps, setReps] = useState<string>("");
  const [weightKg, setWeightKg] = useState<string>("");
  const [notes, setNotes] = useState("");

  // Live Timer State
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isTimerRunning) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning]);

  const handleApplyPreset = (preset: (typeof WORKOUT_PRESETS)[number]) => {
    setTitle(preset.title);
    setCategory(preset.category);
    setMinutes(preset.defaultMinutes);
  };

  const handleLogWorkout = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const finalTitle = title.trim();
    if (!finalTitle) {
      toast.error("Vui lòng nhập tên bài tập hoặc chọn một bài gợi ý!");
      return;
    }

    // Chỉ tính đúng số phút tập thực tế, không nhân theo hiệp hay reps
    const durationMin = Math.max(1, Math.round(Number(minutes) || 1));
    const parsedSets =
      sets.trim() && !Number.isNaN(Number(sets)) && Number(sets) > 0 ? Number(sets) : undefined;
    const parsedReps =
      reps.trim() && !Number.isNaN(Number(reps)) && Number(reps) > 0 ? Number(reps) : undefined;
    const parsedWeight =
      weightKg.trim() && !Number.isNaN(Number(weightKg)) && Number(weightKg) > 0
        ? Number(weightKg)
        : undefined;

    const earnedXp = workoutXp(durationMin);

    update((prev) => {
      const res = logWorkout(prev, {
        title: finalTitle,
        category,
        minutes: durationMin,
        sets: parsedSets,
        reps: parsedReps,
        weightKg: parsedWeight,
        date: dateStr(),
        notes: notes.trim() || undefined,
      });
      return res.data;
    });

    toast.success(`Đã lưu bài tập: ${finalTitle} (${durationMin} phút)!`, {
      description: `+${earnedXp} XP rèn luyện & duy trì chuỗi sức khỏe! 🐾`,
    });

    // Reset input
    setNotes("");
    if (isTimerRunning) {
      setIsTimerRunning(false);
      setTimerSeconds(0);
    }
  };

  const handleAddToSession = () => {
    const finalTitle = title.trim();
    if (!finalTitle) {
      toast.error("Nhập tên bài hoặc chọn bài gợi ý trước đã!");
      return;
    }
    const n = (v: string) => (v.trim() && Number(v) > 0 ? Number(v) : undefined);
    addExercise({
      title: finalTitle,
      category,
      minutes: Math.max(1, Math.round(Number(minutes) || 1)),
      sets: n(sets),
      reps: n(reps),
      weightKg: n(weightKg),
    });
    toast.success(`Đã thêm "${finalTitle}" vào chuỗi buổi tập`);
  };

  const handleFinishLiveTimer = () => {
    if (timerSeconds < 30) {
      toast.error("Thời gian tập dưới 30 giây chưa thể ghi nhận!");
      return;
    }
    const elapsedMinutes = Math.max(1, Math.round(timerSeconds / 60));
    setMinutes(elapsedMinutes);
    setIsTimerRunning(false);
    toast.info(
      `Đã đếm được ${elapsedMinutes} phút tập thực tế! Kiểm tra lại thông tin và bấm Lưu bài tập.`,
    );
  };

  const handleDelete = (id: string, name: string) => {
    if (window.confirm(`Bạn có chắc muốn xóa lịch sử bài tập "${name}"?`)) {
      update((prev) => deleteWorkout(prev, id));
      toast.success("Đã xóa bản ghi tập luyện");
    }
  };

  const renderRow = (w: WorkoutEntry) => (
    <div
      key={w.id}
      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-accent/30 px-2 rounded-lg transition-colors"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm text-foreground">{w.title}</span>
          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground">
            {CATEGORY_LABEL[w.category] ?? w.category}
          </span>
          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            +{w.xpEarned} XP
          </span>
        </div>
        <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-3">
          <span>{w.date}</span>
          <span className="font-medium text-foreground">• {w.minutes} phút tập</span>
          {w.sets && w.reps && (
            <span className="text-muted-foreground/80">
              • ({w.sets} hiệp × {w.reps} reps)
            </span>
          )}
          {w.weightKg && <span>• Tạ {w.weightKg} kg</span>}
          {w.notes && <span className="italic text-foreground/80">"{w.notes}"</span>}
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center">
        <button
          type="button"
          onClick={() => handleDelete(w.id, w.title)}
          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
          title="Xóa bài tập này"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  type HistoryGroup =
    | { kind: "single"; entry: WorkoutEntry }
    | {
        kind: "session";
        id: string;
        name: string;
        date: string;
        entries: WorkoutEntry[];
        minutes: number;
        xp: number;
      };
  const historyGroups: HistoryGroup[] = [];
  {
    const seen = new Map<string, Extract<HistoryGroup, { kind: "session" }>>();
    for (const w of workouts.slice(0, 60)) {
      if (!w.sessionId) {
        historyGroups.push({ kind: "single", entry: w });
        continue;
      }
      let g = seen.get(w.sessionId);
      if (!g) {
        g = {
          kind: "session",
          id: w.sessionId,
          name: w.sessionName || "Buổi tập",
          date: w.date,
          entries: [],
          minutes: 0,
          xp: 0,
        };
        seen.set(w.sessionId, g);
        historyGroups.push(g);
      }
      g.entries.push(w);
      g.minutes += w.minutes;
      g.xp += w.xpEarned;
    }
  }

  const handleDeleteSession = (sessionId: string, name: string) => {
    if (window.confirm(`Xóa toàn bộ buổi "${name}" khỏi nhật ký?`)) {
      update((prev) => ({
        ...prev,
        workouts: (prev.workouts ?? []).filter((w) => w.sessionId !== sessionId),
      }));
      toast.success("Đã xóa buổi tập");
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const [pane, setPane] = useState<"do" | "log">("do");
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto p-4 sm:p-6 space-y-6">
      {/* Top Banner & Stats Overview */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border/60 pb-5">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-primary/10 text-primary">
              <Dumbbell className="w-6 h-6" />
            </span>
            Khu Rèn Luyện Thể Lực & Sức Khỏe
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tính đúng thời gian tập luyện thực tế (không nhân theo hiệp/rep), giúp duy trì thể lực
            và nhận thưởng XP cho Bé Cưng!
          </p>
        </div>

        {/* Quick Highlights */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-primary/20 bg-primary/5 text-primary text-xs font-semibold">
            <Flame className="w-4 h-4 text-orange-500 fill-orange-500" />
            <span>Hôm nay: {stats.todayMinutes} phút tập</span>
          </div>
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <Activity className="w-4 h-4" />
            <span>
              {(stats.todayWorkoutsCount ?? stats.todayMinutes > 0) ? "Đã tập hôm nay" : "Chưa tập"}
            </span>
          </div>
        </div>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="Chế độ xem">
        {(
          [
            ["do", "💪 Tập ngay"],
            ["log", "📜 Lịch sử & thống kê"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={pane === k}
            onClick={() => setPane(k)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              pane === k
                ? "bg-primary text-primary-foreground shadow"
                : "bg-secondary/60 text-foreground/75 hover:bg-secondary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {pane === "do" && (
        <>
          {/* Main Action Area: Logger & Live Timer */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Logging Form & Presets (7 cols) */}
            <div className="lg:col-span-7 space-y-5">
              <WorkoutSessionCard draft={draft} setDraft={setDraft} />

              {/* Quick Presets */}
              <div className="rounded-2xl border border-border/60 bg-card/40 p-4 sm:p-5 shadow-sm">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2 text-foreground">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Chọn nhanh bài tập gợi ý
                </h3>
                <div className="flex flex-wrap gap-2">
                  {WORKOUT_PRESETS.map((p) => (
                    <button
                      key={p.title}
                      type="button"
                      onClick={() => handleApplyPreset(p)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${
                        title === p.title
                          ? "border-primary bg-primary text-primary-foreground shadow-sm"
                          : "border-border/70 hover:border-primary/40 bg-background/80 hover:bg-accent text-foreground"
                      }`}
                    >
                      {p.title} ({p.defaultMinutes}p)
                    </button>
                  ))}
                </div>
              </div>

              {/* Detailed Input Form */}
              <form
                onSubmit={handleLogWorkout}
                className="rounded-2xl border border-border/60 bg-card p-5 space-y-4 shadow-sm"
              >
                <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                  <Plus className="w-4 h-4 text-primary" />
                  Ghi nhận bài tập mới
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Tên bài tập *
                    </label>
                    <input
                      type="text"
                      placeholder="Ví dụ: Hít đất, Squat, Chạy bộ..."
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">Phân loại</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as WorkoutCategory)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    >
                      <option value="calisthenics">Calisthenics (Trọng lượng cơ thể)</option>
                      <option value="gym">Gym / Tạ (Nâng tạ chuyên sâu)</option>
                      <option value="cardio">Cardio (Chạy bộ, nhảy dây, đạp xe)</option>
                      <option value="yoga">Yoga / Giãn cơ</option>
                      <option value="other">Khác</option>
                    </select>
                  </div>
                </div>

                {/* Time & Optional Sets/Reps */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                      <span>Thời gian tập thực tế (phút) *</span>
                      <span className="text-[10px] text-muted-foreground font-normal">
                        Chỉ tính đúng số phút này
                      </span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="300"
                      value={minutes}
                      onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 rounded-xl border-2 border-primary/40 bg-background text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/60"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Số hiệp (tùy chọn)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      placeholder="Ví dụ: 3"
                      value={sets}
                      onChange={(e) => setSets(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Reps/hiệp (tùy chọn)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="1000"
                      placeholder="Ví dụ: 12"
                      value={reps}
                      onChange={(e) => setReps(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Mức tạ (kg - tùy chọn)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="500"
                      placeholder="0 (nếu dùng tạ)"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">
                      Ghi chú thêm (tùy chọn)
                    </label>
                    <input
                      type="text"
                      placeholder="Cảm giác cơ bắp, mức tạ tăng thêm..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </div>

                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleAddToSession}
                    disabled={draft.guided}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-border bg-background font-semibold text-sm text-foreground hover:bg-accent transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    title={draft.guided ? "Đang tập theo chuỗi" : "Thêm bài này vào chuỗi buổi tập"}
                  >
                    <Plus className="w-4 h-4" />
                    Thêm vào chuỗi
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 shadow-md transition-all flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Lưu bài tập ({minutes} phút) & Nhận XP
                  </button>
                </div>
              </form>
            </div>

            {/* Right Column: Live Stopwatch & Quick Motivation (5 cols) */}
            <div className="lg:col-span-5 space-y-5">
              {/* Live Workout Stopwatch Card */}
              <div className="rounded-2xl border border-border/60 bg-gradient-to-br from-card to-card/60 p-5 shadow-sm text-center">
                <h3 className="text-sm font-semibold text-muted-foreground flex items-center justify-center gap-2">
                  <Clock className="w-4 h-4 text-primary" />
                  Đồng hồ bấm giờ tập luyện thực tế
                </h3>

                <div className="my-6">
                  <div className="text-5xl font-black font-mono tracking-wider text-foreground">
                    {formatTimer(timerSeconds)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {isTimerRunning
                      ? "Đang đếm giờ rèn luyện... Cố lên!"
                      : "Bấm Bắt đầu khi vào hiệp tập để lấy đúng số phút"}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-3">
                  {!isTimerRunning ? (
                    <button
                      type="button"
                      onClick={() => setIsTimerRunning(true)}
                      className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 shadow transition-all flex items-center gap-2"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Bắt đầu bấm giờ
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsTimerRunning(false)}
                        className="px-4 py-2.5 rounded-xl bg-secondary text-secondary-foreground font-semibold text-sm hover:bg-secondary/80 transition-all"
                      >
                        Tạm dừng
                      </button>
                      <button
                        type="button"
                        onClick={handleFinishLiveTimer}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 shadow transition-all flex items-center gap-2"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        Lấy giờ tập
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Pet Encouragement Box */}
              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 flex items-center gap-3.5">
                <div className="text-3xl p-2 rounded-xl bg-background shadow-xs">🦎</div>
                <div className="text-xs leading-relaxed text-foreground">
                  <span className="font-bold text-primary block text-sm">Lời nhắc từ Bé Cưng</span>
                  "Tập luyện chuẩn thời gian giúp cơ thể bền bỉ mà không bị quá tải. Tập xong nhớ
                  uống một cốc nước nhé!"
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {pane === "log" && (
        <>
          {/* 4 Stat Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                <Clock className="w-4 h-4 text-blue-500" />
                Tổng thời gian tập
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {stats.totalMinutes}{" "}
                <span className="text-sm font-normal text-muted-foreground">phút</span>
              </div>
              <p className="text-[11px] text-muted-foreground/80 mt-1">Chỉ tính phút thực tế</p>
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                <Dumbbell className="w-4 h-4 text-indigo-500" />
                Tổng số buổi tập
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {stats.totalSessions}{" "}
                <span className="text-sm font-normal text-muted-foreground">buổi</span>
              </div>
              <p className="text-[11px] text-muted-foreground/80 mt-1">Đã lưu trong lịch sử</p>
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                <Flame className="w-4 h-4 text-orange-500" />
                Thời gian hôm nay
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {stats.todayMinutes}{" "}
                <span className="text-sm font-normal text-muted-foreground">phút</span>
              </div>
              <p className="text-[11px] text-muted-foreground/80 mt-1">Cộng dồn trong ngày</p>
            </div>

            <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
                <CalendarCheck className="w-4 h-4 text-emerald-500" />
                Ngày rèn luyện
              </div>
              <div className="text-2xl font-bold tracking-tight text-foreground">
                {stats.activeDays}{" "}
                <span className="text-sm font-normal text-muted-foreground">ngày</span>
              </div>
              <p className="text-[11px] text-muted-foreground/80 mt-1">Duy trì thói quen</p>
            </div>
          </div>

          {/* Workout History Table */}
          <div className="rounded-2xl border border-border/60 bg-card p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Activity className="w-5 h-5 text-primary" />
                Nhật ký các buổi tập gần đây
              </h3>
              <span className="text-xs text-muted-foreground">
                {workouts.length} buổi đã ghi nhận
              </span>
            </div>

            {workouts.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-border rounded-xl">
                <Dumbbell className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground font-medium">
                  Chưa có buổi tập nào được ghi nhận.
                </p>
                <p className="text-xs text-muted-foreground/80 mt-1">
                  Hãy chọn một bài tập gợi ý ở trên hoặc nhập bài tập của riêng bạn nhé!
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {historyGroups.map((g) =>
                  g.kind === "single" ? (
                    renderRow(g.entry)
                  ) : (
                    <div key={g.id} className="py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <ListOrdered className="w-4 h-4 text-primary" />
                          <span className="font-bold text-sm text-foreground">{g.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {g.date} • {g.entries.length} bài •{" "}
                            <b className="text-foreground">{g.minutes} phút</b>
                          </span>
                          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                            +{g.xp} XP
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(g.id, g.name)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          title="Xóa cả buổi này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="ml-4 border-l-2 border-primary/20 pl-2">
                        {g.entries.map((w) => renderRow(w))}
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
