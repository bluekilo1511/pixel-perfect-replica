import React, { useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import { dateStr, makeTask } from "@/lib/tracker/model";
import { GradeBookCard } from "./GradeBookCard";
import { SubjectChartCard } from "./SubjectChartCard";
import { Timetable } from "./Timetable";
import { ExamCard, WeekGoalsCard } from "./TodayPanel";
import { SpecialDaysCard } from "./SpecialDaysCard";
import { WeeklyGoalCard } from "./WeeklyGoalCard";
import { ExtraScheduleCard } from "./ExtraScheduleCard";
import { PersonalScheduleCard } from "./PersonalScheduleCard";
import { StudyTab } from "./StudyTab";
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
  Trash2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export type StudySubTab = "tasks" | "grades" | "schedule" | "library";

interface StudyHubProps {
  initialSubTab?: StudySubTab;
}

export const StudyHub: React.FC<StudyHubProps> = ({ initialSubTab = "tasks" }) => {
  const [activeSubTab, setActiveSubTab] = useState<StudySubTab>(initialSubTab);
  const { data, update, finish, startTimer } = useTracker();
  const today = dateStr();

  // Task form for study
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState("");
  const [taskMinutes, setTaskMinutes] = useState(25);

  const subjects = data.subjects ?? [];

  // Filter study-related tasks: tasks that have a subject or kind === "pomodoro"
  const studyTasks = data.tasks.filter(
    (t) => (t.subject || t.kind === "pomodoro") && t.date === today
  );

  const handleAddStudyTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = taskTitle.trim();
    if (!title) {
      toast.error("Vui lòng nhập tên bài tập hoặc nội dung cần học!");
      return;
    }

    const newTask = makeTask(title, "pomodoro", Math.max(5, taskMinutes), today, {
      ...(taskSubject.trim() ? { subject: taskSubject.trim() } : {}),
    });

    update((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
    }));

    toast.success(`Đã thêm bài học: ${title}!`);
    setTaskTitle("");
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto p-4 sm:p-6 space-y-5">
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
            onClick={() => setActiveSubTab("tasks")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeSubTab === "tasks"
                ? "bg-background text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Nhiệm vụ học</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab("grades")}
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
            onClick={() => setActiveSubTab("schedule")}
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
            onClick={() => setActiveSubTab("library")}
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

      {/* Sub-tab 1: Study Tasks */}
      {activeSubTab === "tasks" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add Study Task Form (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleAddStudyTask}
              className="rounded-2xl border border-border/60 bg-card p-5 space-y-4 shadow-sm"
            >
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Plus className="w-4 h-4 text-primary" />
                Thêm bài tập / Tiết ôn tập
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Tên bài học / Bài tập *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Làm bài tập Hóa học trang 45, Ôn Sử..."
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
                    {subjects.map((s) => (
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
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 shadow transition-all flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Thêm vào danh sách học hôm nay
              </button>
            </form>

            <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-blue-500 flex-shrink-0" />
              <div className="text-xs text-foreground leading-relaxed">
                <span className="font-bold text-blue-600 dark:text-blue-400 block text-xs">Phân môn & Tổ hợp</span>
                Môn học được tính theo tiết học lẻ (Hóa, Lí, Sinh, Sử, Địa) để đếm giờ chính xác, và tự động gom vào bảng KHTN / LS&ĐL ở tab Sổ điểm!
              </div>
            </div>
          </div>

          {/* Study Tasks List (7 cols) */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <h3 className="text-sm font-bold flex items-center gap-2 text-foreground">
                <BookOpen className="w-4 h-4 text-primary" />
                Bài tập & Tiết học hôm nay ({studyTasks.length})
              </h3>
            </div>

            {studyTasks.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-border rounded-2xl bg-card/40">
                <GraduationCap className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm font-semibold text-muted-foreground">Hôm nay chưa có bài tập học nào!</p>
                <p className="text-xs text-muted-foreground/80 mt-1">
                  Hãy thêm bài tập mới hoặc tải tiết từ Thời khóa biểu sang nhé.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {studyTasks.map((t) => (
                  <div
                    key={t.id}
                    className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      t.completed
                        ? "border-border/50 bg-card/40 opacity-70"
                        : "border-border bg-card shadow-xs hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          finish(t.id);
                          toast.success(`Hoàn thành: ${t.title}!`);
                        }}
                        className="text-muted-foreground hover:text-primary transition-colors flex-shrink-0"
                      >
                        {t.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 fill-emerald-500/20" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>

                      <div className="min-w-0 space-y-0.5">
                        <div className={`text-sm font-semibold truncate ${t.completed ? "line-through text-muted-foreground" : "text-foreground"}`}>
                          {t.title}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          {t.subject && (
                            <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-semibold text-[10px]">
                              {t.subject}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {t.minutes}p
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {!t.completed && (
                        <button
                          type="button"
                          onClick={() => startTimer(t.id)}
                          className="px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold flex items-center gap-1 transition-colors"
                          title="Bắt đầu học ngay"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Học
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          update((prev) => ({
                            ...prev,
                            tasks: prev.tasks.filter((x) => x.id !== t.id),
                          }));
                        }}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Grades & Subjects */}
      {activeSubTab === "grades" && (
        <div className="space-y-5">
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

      {/* Sub-tab 4: Library & Flashcards */}
      {activeSubTab === "library" && <StudyTab />}
    </div>
  );
};
