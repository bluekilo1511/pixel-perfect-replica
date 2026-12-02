import React, { useState, useEffect } from "react";
import { useTracker } from "@/lib/tracker/store";
import {
  WORKOUT_PRESETS,
  calculateWorkoutStats,
  type WorkoutCategory,
  type WorkoutEntry,
} from "@/lib/tracker/workout";
import { logWorkout, deleteWorkout, dateStr } from "@/lib/tracker/model";
import {
  Dumbbell,
  Flame,
  Clock,
  Play,
  Square,
  Plus,
  Trash2,
  Trophy,
  Activity,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";

export const FitnessTab: React.FC = () => {
  const { data, update } = useTracker();
  const workouts = data.workouts ?? [];
  const stats = calculateWorkoutStats(workouts);

  // Form State
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<WorkoutCategory>("calisthenics");
  const [minutes, setMinutes] = useState(15);
  const [sets, setSets] = useState(3);
  const [reps, setReps] = useState(15);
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
    if (preset.defaultSets) setSets(preset.defaultSets);
    if (preset.defaultReps) setReps(preset.defaultReps);
  };

  const handleLogWorkout = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const finalTitle = title.trim();
    if (!finalTitle) {
      toast.error("Vui lòng nhập tên bài tập hoặc chọn một bài gợi ý!");
      return;
    }

    const durationMin = Math.max(1, minutes);
    let earnedXp = 0;

    update((prev) => {
      const res = logWorkout(prev, {
        title: finalTitle,
        category,
        minutes: durationMin,
        sets: sets > 0 ? sets : undefined,
        reps: reps > 0 ? reps : undefined,
        weightKg: weightKg && !Number.isNaN(Number(weightKg)) ? Number(weightKg) : undefined,
        date: dateStr(),
        notes: notes.trim() || undefined,
      });
      earnedXp = res.xpEarned;
      return res.data;
    });

    toast.success(`Đã lưu bài tập: ${finalTitle}!`, {
      description: `+${earnedXp} XP rèn luyện & duy trì chuỗi sức khỏe! 🐾`,
    });

    // Reset some fields
    setNotes("");
    if (isTimerRunning) {
      setIsTimerRunning(false);
      setTimerSeconds(0);
    }
  };

  const handleFinishLiveTimer = () => {
    if (timerSeconds < 30) {
      toast.error("Thời gian tập dưới 30 giây chưa thể ghi nhận!");
      return;
    }
    const elapsedMinutes = Math.max(1, Math.round(timerSeconds / 60));
    setMinutes(elapsedMinutes);
    setIsTimerRunning(false);
    toast.info(`Đã đếm được ${elapsedMinutes} phút tập! Kiểm tra lại thông tin và bấm Lưu bài tập.`);
  };

  const handleDelete = (id: string, name: string) => {
    if (window.confirm(`Bạn có chắc muốn xóa lịch sử bài tập "${name}"?`)) {
      update((prev) => deleteWorkout(prev, id));
      toast.success("Đã xóa bản ghi tập luyện");
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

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
            Mỗi hiệp tập đều tăng cường thể lực, duy trì chuỗi hoạt động và cộng điểm XP cho Bé Cưng!
          </p>
        </div>

        {/* Quick Highlights */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-primary/20 bg-primary/5 text-primary text-xs font-semibold">
            <Flame className="w-4 h-4 text-orange-500 fill-orange-500" />
            <span>Hôm nay: {stats.todayMinutes} phút</span>
          </div>
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <Trophy className="w-4 h-4" />
            <span>{stats.todayReps} reps hôm nay</span>
          </div>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
            <Clock className="w-4 h-4 text-blue-500" />
            Tổng thời gian tập
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {stats.totalMinutes} <span className="text-sm font-normal text-muted-foreground">phút</span>
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
            <Activity className="w-4 h-4 text-emerald-500" />
            Tổng số lần (Reps)
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {stats.totalReps.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">reps</span>
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
            <Dumbbell className="w-4 h-4 text-indigo-500" />
            Tổng số bài / buổi
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {stats.totalSessions} <span className="text-sm font-normal text-muted-foreground">buổi</span>
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-card/60 p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground mb-1.5">
            <Flame className="w-4 h-4 text-orange-500" />
            Ngày rèn luyện tích cực
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {stats.activeDays} <span className="text-sm font-normal text-muted-foreground">ngày</span>
          </div>
        </div>
      </div>

      {/* Main Action Area: Logger & Live Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Logging Form & Presets (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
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
                  {p.title}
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
                <label className="text-xs font-semibold text-muted-foreground">Tên bài tập *</label>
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Thời gian (phút)</label>
                <input
                  type="number"
                  min="1"
                  max="300"
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Số hiệp (Sets)</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={sets}
                  onChange={(e) => setSets(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Reps / hiệp</label>
                <input
                  type="number"
                  min="0"
                  max="1000"
                  value={reps}
                  onChange={(e) => setReps(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Tạ (kg - tùy chọn)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="500"
                  placeholder="0"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Ghi chú thêm</label>
              <input
                type="text"
                placeholder="Cảm giác cơ bắp, mức tạ tăng thêm, ghi chú..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 shadow-md transition-all flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Lưu bài tập & Nhận XP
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
              Đồng hồ bấm giờ tập luyện
            </h3>

            <div className="my-6">
              <div className="text-5xl font-black font-mono tracking-wider text-foreground">
                {formatTimer(timerSeconds)}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {isTimerRunning ? "Đang đếm giờ rèn luyện... Cố lên!" : "Bấm Bắt đầu khi vào hiệp tập"}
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
                  Bắt đầu tập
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
                    Hoàn thành
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Pet Encouragement Box */}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 flex items-center gap-3.5">
            <div className="text-3xl p-2 rounded-xl bg-background shadow-xs">
              🦎
            </div>
            <div className="text-xs leading-relaxed text-foreground">
              <span className="font-bold text-primary block text-sm">Lời nhắc từ Bé Cưng</span>
              "Khỏe mạnh về thể chất giúp não bộ tiếp thu kiến thức nhanh hơn gấp bội! Tập xong nhớ uống một cốc nước nhé bạn ơi!"
            </div>
          </div>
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
            <p className="text-sm text-muted-foreground font-medium">Chưa có buổi tập nào được ghi nhận.</p>
            <p className="text-xs text-muted-foreground/80 mt-1">
              Hãy chọn một bài tập gợi ý ở trên hoặc nhập bài tập của riêng bạn nhé!
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {workouts.slice(0, 30).map((w) => (
              <div
                key={w.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-accent/30 px-2 rounded-lg transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-foreground">{w.title}</span>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground">
                      {w.category}
                    </span>
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      +{w.xpEarned} XP
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-3">
                    <span>{w.date}</span>
                    <span>• {w.minutes} phút</span>
                    {w.sets && w.reps && (
                      <span>• {w.sets} hiệp × {w.reps} reps</span>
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
