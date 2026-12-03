import React, { useState, useEffect } from "react";
import { useTracker } from "@/lib/tracker/store";
import { dateStr, makeTask, type Task } from "@/lib/tracker/model";
import { GradeBookCard } from "./GradeBookCard";
import { SubjectChartCard } from "./SubjectChartCard";
import { Timetable } from "./Timetable";
import { ExamCard, WeekGoalsCard } from "./TodayPanel";
import { SpecialDaysCard } from "./SpecialDaysCard";
import { WeeklyGoalCard } from "./WeeklyGoalCard";
import { ExtraScheduleCard } from "./ExtraScheduleCard";
import { PersonalScheduleCard } from "./PersonalScheduleCard";
import { StudyTab } from "./StudyTab";
import { requestTimerFullscreen } from "./TimerFullscreen";
import { CompleteTaskDialog } from "./CompleteTaskDialog";
import {
  BookOpen,
  GraduationCap,
  Calendar,
  Library,
  Clock,
  Plus,
  CheckCircle2,
  Circle,
  Play,
  Pause,
  Trash2,
  Sparkles,
  Maximize2,
  Pin,
  Flame,
  Edit2,
  Check,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export type StudySubTab = "tasks" | "grades" | "schedule" | "library";

interface StudyHubProps {
  initialSubTab?: StudySubTab;
  onSubTabChange?: (tab: StudySubTab) => void;
}

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

// Presets for popular subjects including Vietnam middle/high school integrated & combo subjects
const COMMON_SUBJECTS = [
  "Toán học",
  "Ngữ văn",
  "Tiếng Anh",
  "KHTN (Lí - Hóa - Sinh)",
  "Hóa học",
  "Vật lí",
  "Sinh học",
  "LS&ĐL (Sử - Địa)",
  "Lịch sử",
  "Địa lí",
  "Tin học",
  "GDCD",
  "Công nghệ",
];

export const StudyHub: React.FC<StudyHubProps> = ({
  initialSubTab = "tasks",
  onSubTabChange,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<StudySubTab>(initialSubTab);
  const {
    data,
    update,
    timer,
    startTimer,
    pauseTimer,
    finish,
    adjustCompletedTaskMinutes,
  } = useTracker();
  const today = dateStr();

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const setSubTab = (tab: StudySubTab) => {
    setActiveSubTab(tab);
    onSubTabChange?.(tab);
  };

  // Task form for study
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState("");
  const [taskMinutes, setTaskMinutes] = useState(25);
  const [isPinned, setIsPinned] = useState(false);
  const [taskRemindAt, setTaskRemindAt] = useState("");

  // Early finish dialog state
  const [dialogTask, setDialogTask] = useState<Task | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Quick adjust modal or inline state
  const [adjustTaskId, setAdjustTaskId] = useState<string | null>(null);
  const [adjustMinutes, setAdjustMinutes] = useState<number>(25);

  // Filter study-related tasks: tasks for today that have a subject or kind === "pomodoro" or are study-oriented
  // We also show all tasks today if user wants, but default to study tasks or all today tasks
  const [taskFilter, setTaskFilter] = useState<"all" | "pending" | "completed">("all");

  const todayTasks = data.tasks.filter((t) => t.date === today && !t.chore);
  const filteredTasks = todayTasks.filter((t) => {
    if (taskFilter === "pending") return !t.completed;
    if (taskFilter === "completed") return t.completed;
    return true;
  });

  const runningTask = timer ? data.tasks.find((t) => t.id === timer.taskId) : null;
  const timerElapsedSecs =
    runningTask && timer
      ? Math.max(0, runningTask.minutes * 60 - timer.remaining)
      : undefined;

  const handleAddStudyTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = taskTitle.trim();
    if (!title) {
      toast.error("Vui lòng nhập tên bài tập hoặc nội dung cần học!");
      return;
    }

    const newTask = makeTask(title, "pomodoro", Math.max(5, taskMinutes), today, {
      ...(taskSubject.trim() ? { subject: taskSubject.trim() } : {}),
      ...(isPinned ? { pinned: true } : {}),
      ...(taskRemindAt.trim() ? { remindAt: taskRemindAt.trim() } : {}),
    });

    update((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));

    toast.success(`Đã thêm bài học: ${title}!`);
    setTaskTitle("");
    setTaskRemindAt("");
    setIsPinned(false);
  };

  const handleOpenFinishDialog = (task: Task) => {
    setDialogTask(task);
    setDialogOpen(true);
  };

  const handleConfirmFinish = (actualMinutes: number) => {
    if (!dialogTask) return;
    finish(dialogTask.id, false, actualMinutes);
    toast.success(`Đã hoàn thành ${dialogTask.title} (${actualMinutes} phút tập trung)!`);
    setDialogTask(null);
  };

  const handleToggleTask = (task: Task) => {
    if (task.completed) {
      // Toggle back to incomplete
      update((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === task.id ? { ...t, completed: false, completedAt: null } : t
        ),
      }));
      toast("Đã đặt lại trạng thái chưa hoàn thành.");
    } else {
      // Open dialog to verify actual minutes if running or partially done
      const isRunning = timer?.taskId === task.id;
      if (isRunning || (task.remainingSeconds && task.remainingSeconds < task.minutes * 60)) {
        handleOpenFinishDialog(task);
      } else {
        // Direct finish at planned duration
        finish(task.id);
        toast.success(`Đã hoàn thành ${task.title}!`);
      }
    }
  };

  const handleTogglePin = (task: Task) => {
    update((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, pinned: !t.pinned } : t
      ),
    }));
    toast(task.pinned ? "Đã bỏ ghim nhiệm vụ" : "📌 Đã ghim nhiệm vụ học mỗi ngày");
  };

  const handleSaveAdjust = (taskId: string) => {
    const val = Math.max(1, Math.min(600, Math.round(Number(adjustMinutes) || 1)));
    adjustCompletedTaskMinutes(taskId, val);
    setAdjustTaskId(null);
    toast.success(`Đã cập nhật thời gian hoàn thành thành ${val} phút!`);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto p-4 sm:p-6 space-y-6">
      {/* Complete Task Dialog */}
      <CompleteTaskDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        task={dialogTask}
        timerElapsedSeconds={timerElapsedSecs}
        onConfirm={handleConfirmFinish}
      />

      {/* Top Hub Navigation Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
              <GraduationCap className="w-6 h-6" />
            </span>
            Trung Tâm Học Tập & Học Đường
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Không gian chuyên biệt cho bài tập, sổ điểm tổ hợp, thời khóa biểu và thư viện flashcards.
          </p>
        </div>

        {/* Sub-tab Switcher Pill */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-muted/60 border border-border/60">
          <button
            type="button"
            onClick={() => setSubTab("tasks")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeSubTab === "tasks"
                ? "bg-background text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Nhiệm vụ học & Bấm giờ</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("grades")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeSubTab === "grades"
                ? "bg-background text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>Sổ điểm & Môn</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("schedule")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeSubTab === "schedule"
                ? "bg-background text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Thời khóa biểu & Thi</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("library")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeSubTab === "library"
                ? "bg-background text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Library className="w-4 h-4" />
            <span>Thư viện & Mindmap</span>
          </button>
        </div>
      </div>

      {/* Sub-tab 1: Study Tasks & Live Timer */}
      {activeSubTab === "tasks" && (
        <div className="space-y-6">
          {/* Active Live Timer Hero Bar */}
          {runningTask && timer && (
            <div className="rounded-2xl border-2 border-primary/60 bg-gradient-to-r from-primary/15 via-card to-card p-4 sm:p-5 shadow-lg backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground font-bold shadow-md animate-pulse">
                  <Flame className="w-6 h-6 text-amber-300" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      Đang tập trung học
                    </span>
                    {runningTask.subject && (
                      <span className="px-2 py-0.5 rounded-md bg-primary/20 text-primary font-bold text-[10px]">
                        {runningTask.subject}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-foreground truncate mt-0.5">
                    {runningTask.title}
                  </h3>
                </div>
              </div>

              {/* Time display & Controls */}
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
                <div className="font-mono text-2xl sm:text-3xl font-black text-primary px-3 py-1 rounded-xl bg-background/80 border border-primary/30 shadow-inner">
                  {fmt(timer.remaining)}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={pauseTimer}
                    className="h-9 px-3 gap-1.5 font-semibold"
                    title="Tạm dừng đồng hồ"
                  >
                    <Pause className="w-4 h-4" />
                    <span>Tạm dừng</span>
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={requestTimerFullscreen}
                    className="h-9 px-2.5 text-xs font-semibold"
                    title="Mở toàn màn hình cùng bé pet"
                  >
                    <Maximize2 className="w-4 h-4 text-primary" />
                  </Button>

                  <Button
                    size="sm"
                    onClick={() => handleOpenFinishDialog(runningTask)}
                    className="h-9 px-3 gap-1.5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Xong sớm</span>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Main 2-column layout: Add Task Form & Task List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Form Column (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              <form
                onSubmit={handleAddStudyTask}
                className="rounded-2xl border border-border/60 bg-card p-5 space-y-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                    <Plus className="w-4 h-4 text-primary" />
                    Thêm bài tập / Tiết ôn tập
                  </h3>
                  <span className="text-[11px] text-muted-foreground font-medium">Hôm nay ({today})</span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Tên bài học / Bài tập *
                  </label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Ôn tập Hóa học HK2, Làm bài tập Toán trang 45..."
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">Môn học</label>
                    <select
                      value={taskSubject}
                      onChange={(e) => setTaskSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    >
                      <option value="">Chung / Tự học</option>
                      {COMMON_SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">Thời lượng (phút)</label>
                    <input
                      type="number"
                      min="5"
                      max="180"
                      step="5"
                      value={taskMinutes}
                      onChange={(e) => setTaskMinutes(Math.max(5, Number(e.target.value) || 25))}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground">⏰ Giờ nhắc</label>
                    <input
                      type="time"
                      value={taskRemindAt}
                      onChange={(e) => setTaskRemindAt(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </div>
                </div>

                {/* Quick Minute Selection Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground font-medium mr-1">Gợi ý:</span>
                  {[
                    { label: "15p", val: 15 },
                    { label: "25p (Pomo)", val: 25 },
                    { label: "45p (Tiết)", val: 45 },
                    { label: "60p", val: 60 },
                    { label: "90p", val: 90 },
                  ].map((chip) => (
                    <button
                      key={chip.val}
                      type="button"
                      onClick={() => setTaskMinutes(chip.val)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                        taskMinutes === chip.val
                          ? "bg-primary text-primary-foreground font-bold shadow-xs"
                          : "bg-muted hover:bg-muted/80 text-muted-foreground"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {/* Pin toggle */}
                <label className="flex items-center gap-2 cursor-pointer pt-1 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="rounded border-input text-primary focus:ring-primary h-4 w-4"
                  />
                  <Pin className="w-3.5 h-3.5 text-amber-500" />
                  <span>Ghim nhiệm vụ này lặp lại mỗi ngày (tự động reset sau 00:00)</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 shadow transition-all flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Thêm vào danh sách học hôm nay
                </button>
              </form>

              {/* Tips & Explanation Card */}
              <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-blue-500 flex-shrink-0" />
                <div className="text-xs text-foreground leading-relaxed">
                  <span className="font-bold text-blue-600 dark:text-blue-400 block text-xs">
                    Môn lẻ & Tổ hợp chuẩn Cấp 2
                  </span>
                  Bạn học môn nào (Lí, Hóa, Sinh, Sử, Địa) cứ chọn đúng môn đó. Khi kết thúc, thời gian
                  sẽ được tính riêng cho từng môn lẻ, và tự động gom tổng vào KHTN / LS&ĐL ở tab Sổ điểm!
                </div>
              </div>
            </div>

            {/* Tasks List Column (7 cols) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                <h3 className="text-sm font-bold flex items-center gap-2 text-foreground">
                  <BookOpen className="w-4 h-4 text-primary" />
                  Bài tập & Tiết học hôm nay ({todayTasks.length})
                </h3>

                {/* Filter buttons */}
                <div className="flex items-center gap-1 bg-muted/60 p-0.5 rounded-lg border border-border/60">
                  <button
                    type="button"
                    onClick={() => setTaskFilter("all")}
                    className={`px-2 py-0.5 rounded text-xs font-medium transition ${
                      taskFilter === "all"
                        ? "bg-background text-foreground font-bold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskFilter("pending")}
                    className={`px-2 py-0.5 rounded text-xs font-medium transition ${
                      taskFilter === "pending"
                        ? "bg-background text-foreground font-bold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Chưa xong
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskFilter("completed")}
                    className={`px-2 py-0.5 rounded text-xs font-medium transition ${
                      taskFilter === "completed"
                        ? "bg-background text-foreground font-bold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Đã xong
                  </button>
                </div>
              </div>

              {filteredTasks.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-border rounded-2xl bg-card/40">
                  <GraduationCap className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-muted-foreground">
                    {taskFilter === "pending"
                      ? "Tuyệt vời! Bạn đã hoàn thành hết các bài học!"
                      : "Hôm nay chưa có bài tập học nào!"}
                  </p>
                  <p className="text-xs text-muted-foreground/80 mt-1">
                    Hãy thêm bài học mới ở khung bên trái hoặc lên lịch cho hôm nay nhé.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredTasks.map((t) => {
                    const isRunning = timer?.taskId === t.id;
                    const isEditingAdjust = adjustTaskId === t.id;

                    return (
                      <div
                        key={t.id}
                        className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                          isRunning
                            ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/30"
                            : t.completed
                              ? "border-border/50 bg-card/40 opacity-75"
                              : "border-border bg-card shadow-xs hover:border-primary/40"
                        }`}
                      >
                        {/* Task Checkbox & Title */}
                        <div className="flex items-center gap-3 min-w-0 w-full sm:w-auto flex-1">
                          <button
                            type="button"
                            onClick={() => handleToggleTask(t)}
                            className="text-muted-foreground hover:text-primary transition-colors flex-shrink-0 cursor-pointer"
                            title={t.completed ? "Đánh dấu chưa xong" : "Hoàn thành bài học"}
                          >
                            {t.completed ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-500 fill-emerald-500/20" />
                            ) : (
                              <Circle className="w-5 h-5" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-sm font-semibold truncate ${
                                  t.completed ? "line-through text-muted-foreground" : "text-foreground"
                                }`}
                              >
                                {t.title}
                              </span>
                              {t.pinned && (
                                <span
                                  className="text-amber-500 shrink-0 text-xs"
                                  title="Nhiệm vụ lặp lại hằng ngày"
                                >
                                  📌
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              {t.subject && (
                                <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-semibold text-[10px]">
                                  {t.subject}
                                </span>
                              )}

                              <span className="flex items-center gap-1 font-mono">
                                <Clock className="w-3 h-3" />
                                {isRunning ? (
                                  <strong className="text-primary font-bold">
                                    {fmt(timer.remaining)}
                                  </strong>
                                ) : (
                                  <span>{t.minutes}p</span>
                                )}
                              </span>

                              {t.plannedMinutes && t.plannedMinutes !== t.minutes && (
                                <span className="text-[10px] text-muted-foreground italic">
                                  (Kế hoạch: {t.plannedMinutes}p)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Controls / Actions */}
                        <div className="flex items-center gap-1.5 flex-shrink-0 w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-border/40">
                          {/* Inline Adjust Completed Minutes */}
                          {t.completed && (
                            <>
                              {isEditingAdjust ? (
                                <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg">
                                  <input
                                    type="number"
                                    min="1"
                                    max="600"
                                    value={adjustMinutes}
                                    onChange={(e) => setAdjustMinutes(Number(e.target.value))}
                                    className="w-14 px-1.5 py-0.5 text-xs font-mono rounded border bg-background"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveAdjust(t.id)}
                                    className="p-1 rounded text-emerald-600 hover:bg-emerald-500/10"
                                    title="Lưu số phút"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAdjustTaskId(null)}
                                    className="p-1 rounded text-muted-foreground hover:bg-muted"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setAdjustTaskId(t.id);
                                    setAdjustMinutes(t.minutes);
                                  }}
                                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                                  title="Chỉnh sửa số phút thực tế đã học"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>Sửa phút</span>
                                </Button>
                              )}
                            </>
                          )}

                          {/* Not Completed: Timer actions */}
                          {!t.completed && (
                            <>
                              {isRunning ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={pauseTimer}
                                    className="h-7 px-2.5 text-xs font-semibold gap-1"
                                  >
                                    <Pause className="w-3 h-3" />
                                    <span>Tạm dừng</span>
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={requestTimerFullscreen}
                                    className="h-7 px-2 text-xs"
                                    title="Màn hình đếm giờ"
                                  >
                                    <Maximize2 className="w-3 h-3 text-primary" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() => handleOpenFinishDialog(t)}
                                    className="h-7 px-2.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                                  >
                                    Xong sớm
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => startTimer(t.id)}
                                  className="h-7 px-2.5 text-xs font-semibold gap-1"
                                  title="Bắt đầu học ngay"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Học</span>
                                </Button>
                              )}
                            </>
                          )}

                          {/* Pin Toggle */}
                          <button
                            type="button"
                            onClick={() => handleTogglePin(t)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              t.pinned
                                ? "text-amber-500 bg-amber-500/10"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                            }`}
                            title={t.pinned ? "Bỏ ghim" : "Ghim lặp lại hằng ngày"}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Task */}
                          <button
                            type="button"
                            onClick={() => {
                              update((prev) => ({
                                ...prev,
                                tasks: prev.tasks.filter((x) => x.id !== t.id),
                              }));
                              toast("Đã xóa bài học");
                            }}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                            title="Xóa bài học"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Grades & Subjects */}
      {activeSubTab === "grades" && (
        <div className="space-y-6">
          <GradeBookCard />
          <SubjectChartCard />
        </div>
      )}

      {/* Sub-tab 3: Timetable & Exams */}
      {activeSubTab === "schedule" && (
        <div className="space-y-6">
          <Timetable />
          <div className="grid gap-5 grid-cols-1 xl:grid-cols-2">
            <div className="space-y-5">
              <ExamCard />
              <SpecialDaysCard />
            </div>
            <div className="space-y-5">
              <WeeklyGoalCard />
              <WeekGoalsCard />
              <ExtraScheduleCard />
              <PersonalScheduleCard />
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Library, Flashcards & Mindmaps */}
      {activeSubTab === "library" && <StudyTab />}
    </div>
  );
};
