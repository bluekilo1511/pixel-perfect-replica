import { CompleteTaskDialog } from "./CompleteTaskDialog";
import { SubjectOptions } from "./SubjectOptions";
import { AdjustDurationDialog } from "./AdjustDurationDialog";
import { useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import { toast } from "sonner";
import { MorningBriefingCard } from "./MorningBriefingCard";
import { WeeklyGoalCard } from "./WeeklyGoalCard";
import { DailyChallengeCard, DailyQuestsCard, RaidBossCard } from "./QuestRaid";
import {
  STUDY_MODES,
  gamifyHidden,
  modeMeta,
  normalizeStudyMode,
  type StudyMode,
} from "@/lib/tracker/studyModes";
import { clearScratch, promoteScratch, removeScratch } from "@/lib/tracker/scratch";
import {
  addExam,
  dateStr,
  isChoreTask,
  isStudyTask,
  sortDayTasks,
  editTask,
  setTaskSubject,
  KIND_META,
  PICKABLE_KINDS,
  makeTask,
  removeExam,
  removeTemplate,
  updateTemplate,
  saveTaskAsTemplate,
  setTaskMood,
  syncTodaySlots,
  uncompleteTask,
  EISENHOWER_META,
  deduceEisenhower,
  type EisenhowerQuadrant,
  taskFromTemplate,
  updateExam,
  WATER_GOAL,
  PRIORITY_META,
  type Task,
  type TaskKind,
} from "@/lib/tracker/model";
import {
  daysUntil,
  examLabel,
  formatDateVN,
  upcomingExams,
  type ExamEvent,
} from "@/lib/tracker/exams";
import {
  addExamPrepTasks,
  EXAM_PREP_PER_DAY,
  EXAM_PREP_WINDOW,
  nextPrepSuggestion,
  slotSubject,
} from "@/lib/tracker/tkb";
import { shiftDate } from "@/lib/tracker/gamify";
import {
  addWeekGoal,
  currentWeekGoals,
  pinTaskAsWeekGoal,
  removeWeekGoal,
  toggleWeekGoalDone,
} from "@/lib/tracker/goals";
import { weeklyGoalProgress } from "@/lib/tracker/weeklyGoal";
import { mondayOf } from "@/lib/tracker/weeklyReport";
import { weakTopics } from "@/lib/tracker/subjectNotes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DateInputVN } from "./DateInputVN";
import { requestTimerFullscreen } from "./TimerFullscreen";
import { MidBreakButton } from "./MidBreakButton";

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const MOODS = [
  { v: 1, emoji: "😄", label: "Đã hăng!" },
  { v: 2, emoji: "🙂", label: "Ổn áp" },
  { v: 3, emoji: "😐", label: "Hơi mệt" },
  { v: 4, emoji: "😪", label: "Kiệt sức" },
] as const;

/** One switch retunes the app: exam mode hides the gamified cards, rest mode quiets them too. */
function StudyModeBar({ mode, onChange }: { mode: StudyMode; onChange: (m: StudyMode) => void }) {
  const meta = modeMeta(mode);
  return (
    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Chế độ học">
      {STUDY_MODES.map((m) => (
        <button
          key={m.key}
          type="button"
          role="radio"
          aria-checked={mode === m.key}
          title={m.desc}
          onClick={() => onChange(m.key)}
          className={
            mode === m.key
              ? "rounded-full px-3 py-1.5 text-xs font-semibold bg-primary text-primary-foreground shadow"
              : "rounded-full px-3 py-1.5 text-xs font-medium bg-secondary/60 text-foreground/70 hover:bg-secondary hover:text-foreground"
          }
        >
          {m.emoji} {m.label}
        </button>
      ))}
      <span className="text-xs text-muted-foreground">{meta.desc}</span>
    </div>
  );
}

/** Mid-focus jotted notes, promoted into today's tasks or deleted one by one. */
function ScratchCard() {
  const { data, update } = useTracker();
  if (!data.scratch.length) return null;
  return (
    <div className="mt-3 rounded-xl border border-dashed border-primary/40 bg-muted/50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold">📝 Mảnh ghi chú trong phiên</p>
        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground"
          onClick={() => update((d) => clearScratch(d))}
        >
          Xoá tất cả
        </button>
      </div>
      <ul className="space-y-1.5">
        {data.scratch.map((n) => (
          <li key={n.id} className="flex items-center gap-2 text-sm">
            <span className="flex-1">{n.text}</span>
            <button
              type="button"
              className="shrink-0 text-xs text-primary hover:underline"
              title="Thêm thành nhiệm vụ hôm nay"
              onClick={() => update((d) => promoteScratch(d, n.id, dateStr()) ?? d)}
            >
              → Việc
            </button>
            <button
              type="button"
              className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
              aria-label="Xoá ghi chú"
              onClick={() => update((d) => removeScratch(d, n.id))}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TaskRow({
  task,
  variant = "default",
  quickCheck = false,
}: {
  task: Task;
  /** "chore" hides study-only chrome (Eisenhower badge, week-goal pin, subject chip). */
  variant?: "default" | "chore";
  /** Render a leading tap-to-done checkbox for untimed chores. */
  quickCheck?: boolean;
}) {
  const { data, timer, startTimer, pauseTimer, finish, update, adjustCompletedTaskMinutes } =
    useTracker();
  const running = timer?.taskId === task.id;
  const secs = running ? timer.remaining : task.remainingSeconds || task.minutes * 60;
  const locked = task.completed || task.rewardClaimed;
  const [editing, setEditing] = useState(false);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [draft, setDraft] = useState({
    title: task.title,
    kind: task.kind,
    minutes: task.minutes,
    date: task.date,
    subject: task.subject ?? "",
    remindAt: task.remindAt ?? "",
  });
  const openEditor = () => {
    setDraft({
      title: task.title,
      kind: task.kind,
      minutes: task.minutes,
      date: task.date,
      subject: task.subject ?? "",
      remindAt: task.remindAt ?? "",
    });
    setEditing(true);
  };
  const saveEdit = () => {
    if (running) pauseTimer();
    if (locked) {
      if (draft.minutes !== task.minutes && draft.minutes > 0) {
        adjustCompletedTaskMinutes(task.id, draft.minutes);
      }
      update((d) => {
        const nextTasks = d.tasks.map((t) => {
          if (t.id !== task.id) return t;
          const updated = {
            ...t,
            title: draft.title.trim() || t.title,
            date: draft.date || t.date,
          };
          if (draft.subject) updated.subject = draft.subject;
          else delete updated.subject;
          if (draft.remindAt) updated.remindAt = draft.remindAt;
          else delete updated.remindAt;
          return updated;
        });
        const updatedData = { ...d, tasks: nextTasks };
        return setTaskSubject(updatedData, task.id, draft.subject || null) ?? updatedData;
      });
      setEditing(false);
      toast.success("Đã cập nhật số phút & thông tin nhiệm vụ ✏️");
      return;
    }
    update((d) => {
      const edited = editTask(d, task.id, { ...draft, remindAt: draft.remindAt || null }) ?? d;
      return setTaskSubject(edited, task.id, draft.subject || null) ?? edited;
    });
    setEditing(false);
    toast.success("Đã cập nhật nhiệm vụ ✏️");
  };

  const finishWithUndo = (fromTimer?: boolean, actualMin?: number) => {
    finish(task.id, fromTimer, actualMin);
    toast.success(`Đã hoàn thành "${task.title}" ✓`, {
      action: {
        label: "Hoàn tác",
        onClick: () => update((d) => uncompleteTask(d, task.id)),
      },
    });
  };

  const togglePin = () => {
    const nextPinned = !task.pinned;
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) =>
        t.id === task.id || (!nextPinned && t.title === task.title && t.kind === task.kind)
          ? { ...t, pinned: nextPinned }
          : t,
      ),
    }));
    toast.success(nextPinned ? "Đã ghim lặp lại mỗi ngày 📌" : "Đã bỏ ghim 📌");
  };

  const pinWeekGoal = () => {
    let success = false;
    update((prev) => {
      const r = pinTaskAsWeekGoal(prev, task.id);
      if (!r) return prev;
      success = true;
      return r;
    });
    if (success) toast.success("Đã ghim làm mục tiêu cả tuần 🎯");
    else toast.error("Mục tiêu tuần đã đầy hoặc nhiệm vụ này đã được ghim rồi 🎯");
  };

  const removeTaskWithUndo = () => {
    const doomed = data.tasks.filter(
      (t) => t.id === task.id || (t.pinned && t.title === task.title && t.kind === task.kind),
    );
    update((d) => ({
      ...d,
      tasks: d.tasks.filter(
        (t) => t.id !== task.id && !(t.pinned && t.title === task.title && t.kind === task.kind),
      ),
    }));
    toast.success(`Đã xóa "${task.title}"`, {
      action: {
        label: "Hoàn tác",
        onClick: () => update((d) => ({ ...d, tasks: [...d.tasks, ...doomed] })),
      },
    });
  };

  const exam = task.examId ? data.exams.find((e) => e.id === task.examId) : undefined;
  if (editing) {
    return (
      <li className="rounded-xl border border-primary/40 bg-muted p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="min-w-[160px] flex-1"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            aria-label="Tên nhiệm vụ"
          />
          <select
            className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
            value={draft.kind}
            onChange={(e) => setDraft({ ...draft, kind: e.target.value as TaskKind })}
            aria-label="Loại nhiệm vụ"
          >
            {(Object.keys(KIND_META) as TaskKind[])
              .filter((k) => PICKABLE_KINDS.includes(k) || k === draft.kind)
              .map((k) => (
                <option key={k} value={k}>
                  {KIND_META[k].emoji} {KIND_META[k].label}
                </option>
              ))}
          </select>
          <Input
            type="number"
            min={0}
            className="w-20"
            value={draft.minutes}
            onChange={(e) => setDraft({ ...draft, minutes: Math.max(0, +e.target.value) })}
            aria-label="Số phút"
          />
          <DateInputVN
            className="w-36"
            value={draft.date}
            onChange={(iso) => setDraft({ ...draft, date: iso })}
            ariaLabel="Ngày"
          />
          <Input
            type="time"
            className="w-28"
            value={draft.remindAt}
            onChange={(e) => setDraft({ ...draft, remindAt: e.target.value })}
            aria-label="Giờ nhắc"
            title="Giờ nhắc hôm nay (tuỳ chọn)"
          />
          <select
            className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
            value={draft.subject}
            onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
            aria-label="Môn học"
          >
            <option value="">— môn? —</option>
            <SubjectOptions subjects={data.subjects} current={draft.subject} />
          </select>
          <Button size="sm" onClick={saveEdit}>
            💾 Lưu
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Hủy
          </Button>
        </div>
      </li>
    );
  }
  return (
    <li
      className={`flex flex-wrap items-center gap-3 rounded-xl border border-border p-3 transition ${running ? "bg-secondary glass-glow" : "bg-muted"} ${locked ? "opacity-60" : ""}`}
    >
      {quickCheck && task.minutes === 0 && !locked && (
        <button
          type="button"
          aria-label={`Đánh dấu xong: ${task.title}`}
          title="Bấm để đánh dấu xong ngay"
          onClick={() => finishWithUndo()}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-primary/50 text-transparent transition hover:border-primary hover:bg-primary/15 hover:text-primary"
        >
          ✓
        </button>
      )}
      {exam && (
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">
          📝 {exam.name} · {formatDateVN(exam.date)} · {examLabel(daysUntil(exam.date, dateStr()))}
        </span>
      )}
      {task.priority && (
        <span
          className={`rounded border px-1.5 py-0.5 text-[11px] font-bold ${PRIORITY_META[task.priority].badgeClass}`}
        >
          {PRIORITY_META[task.priority].short}
        </span>
      )}
      {variant !== "chore" &&
        (() => {
          const q = deduceEisenhower(task, data.exams);
          const meta = EISENHOWER_META[q];
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const order: EisenhowerQuadrant[] = ["do_first", "schedule", "delegate", "dont_do"];
                const nextQ = order[(order.indexOf(q) + 1) % order.length]!;
                const prio =
                  nextQ === "do_first"
                    ? "p1"
                    : nextQ === "schedule"
                      ? "p2"
                      : nextQ === "delegate"
                        ? "p3"
                        : "p4";
                update((d) => ({
                  ...d,
                  tasks: d.tasks.map((t) =>
                    t.id === task.id ? { ...t, eisenhower: nextQ, priority: prio } : t,
                  ),
                }));
                toast.success(`Đã đổi ô: ${EISENHOWER_META[nextQ].badge}`);
              }}
              className={`rounded-full border border-border/50 px-2 py-0.5 text-[11px] font-bold transition hover:scale-105 ${meta.colorClass}`}
              title={`Ma trận Eisenhower: ${meta.badge} · Bấm để đổi ô`}
            >
              🧭 {meta.badge}
            </button>
          );
        })()}
      {variant !== "chore" && task.subject && (
        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
          📚 {task.subject}
        </span>
      )}
      <span className="text-xl">{task.emoji ?? KIND_META[task.kind].emoji}</span>
      <div
        className="min-w-40 flex-1 cursor-pointer"
        onClick={() =>
          window.dispatchEvent(new CustomEvent("ppr:select-task", { detail: task.id }))
        }
      >
        <p
          className={`truncate font-medium hover:text-primary transition ${locked ? "line-through opacity-60" : ""}`}
        >
          {task.title}
        </p>
        <p className="text-xs text-muted-foreground">
          {task.timeRange && (
            <span className="mr-1.5 rounded-full bg-time-badge px-2 py-0.5 font-semibold text-primary-foreground">
              🕒 {task.timeRange}
            </span>
          )}
          {task.remindAt && (
            <span className="mr-1.5 rounded-full bg-secondary px-2 py-0.5 font-semibold">
              ⏰ {task.remindAt}
            </span>
          )}
          {task.subtasks && task.subtasks.length > 0 && (
            <span className="mr-1.5 rounded bg-muted px-1.5 py-0.5 font-medium text-muted-foreground">
              ✓ {task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length}
            </span>
          )}
          {task.pinned ? "📌 Ghim hằng ngày · " : ""}
          {task.fromSlotId ? "🗓️ Từ thời khóa biểu · " : ""}
          {task.minutes > 0
            ? task.plannedMinutes && task.plannedMinutes !== task.minutes
              ? `${task.minutes} phút (kế hoạch ${task.plannedMinutes}p)`
              : `${task.minutes} phút`
            : "Không hẹn giờ"}
        </p>
      </div>
      {task.minutes > 0 && !locked && (
        <span className="font-display text-lg tabular-nums">{fmt(secs)}</span>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Thêm tác vụ"
            title="Thêm tác vụ"
            className="opacity-60 hover:opacity-100"
          >
            ⋯
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={togglePin}>
            {task.pinned ? "📌 Bỏ ghim lặp lại" : "📌 Ghim lặp lại mỗi ngày"}
          </DropdownMenuItem>
          {variant !== "chore" && (
            <DropdownMenuItem onClick={pinWeekGoal}>🎯 Ghim làm mục tiêu tuần</DropdownMenuItem>
          )}
          {!locked && <DropdownMenuItem onClick={openEditor}>✎ Sửa nhiệm vụ</DropdownMenuItem>}
          {!locked && !task.pinned && !running && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={removeTaskWithUndo}
                className="text-destructive focus:text-destructive"
              >
                🗑 Xóa nhiệm vụ
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {locked ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-success px-3 py-1 text-xs font-semibold text-primary-foreground">
            ✓ Đã hoàn thành
          </span>
          {task.minutes > 0 && (
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 transition cursor-pointer"
              title="Nhấn để chỉnh sửa lại số phút thực tế đã học"
              onClick={() => setAdjustModalOpen(true)}
            >
              ✎ {task.minutes}p
            </button>
          )}
          {task.minutes > 0 && (
            <span
              className="flex items-center gap-0.5"
              role="group"
              aria-label="Cảm xúc sau khi hoàn thành"
            >
              {MOODS.map((m) => (
                <button
                  key={m.v}
                  type="button"
                  title={m.label}
                  aria-label={m.label}
                  aria-pressed={task.mood === m.v}
                  onClick={() => update((d) => setTaskMood(d, task.id, m.v))}
                  className={`rounded-full px-1 text-base transition ${task.mood === m.v ? "bg-secondary" : "opacity-40 hover:opacity-100"}`}
                >
                  {m.emoji}
                </button>
              ))}
            </span>
          )}
        </div>
      ) : (
        <div className="flex gap-2">
          {task.minutes > 0 &&
            (running ? (
              <>
                <Button size="sm" variant="secondary" onClick={pauseTimer} title="Tạm dừng đồng hồ">
                  ⏸ Dừng
                </Button>
                {!isChoreTask(task) && (
                  <MidBreakButton task={task} variant="secondary" compact className="gap-1" />
                )}
                <Button
                  size="sm"
                  data-ocean
                  onClick={() => setFinishModalOpen(true)}
                  title="Hoàn thành & nhập số phút học thực tế"
                >
                  ✓ Xong
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Phóng to toàn màn hình"
                  title="Ghim đồng hồ lên toàn màn hình — vòng tiến độ + pet canh chừng"
                  onClick={requestTimerFullscreen}
                >
                  ⛶
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" onClick={() => startTimer(task.id)}>
                  ▶ Bắt đầu
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFinishModalOpen(true)}
                  title="Hoàn thành & nhập số phút học thực tế"
                >
                  ✓ Xong
                </Button>
              </>
            ))}
          {task.minutes === 0 && !quickCheck && (
            <Button size="sm" data-ocean onClick={() => finishWithUndo()}>
              ✓ Xong
            </Button>
          )}
        </div>
      )}
      <CompleteTaskDialog
        open={finishModalOpen}
        onOpenChange={setFinishModalOpen}
        task={task}
        timerElapsedSeconds={
          running
            ? Math.max(0, task.minutes * 60 - secs)
            : task.remainingSeconds && task.remainingSeconds < task.minutes * 60
              ? Math.max(0, task.minutes * 60 - task.remainingSeconds)
              : undefined
        }
        onConfirm={(actualMin) => finishWithUndo(true, actualMin)}
      />
      <AdjustDurationDialog
        open={adjustModalOpen}
        onOpenChange={setAdjustModalOpen}
        task={task}
        onConfirm={(newMin) => adjustCompletedTaskMinutes(task.id, newMin)}
      />
    </li>
  );
}

type ExamDraft = {
  name: string;
  date: string;
  mon: string;
  buoi: string;
  gioBatDau: string;
  thoiGian: string;
  khoi: string;
};

const emptyExamDraft = (): ExamDraft => ({
  name: "",
  date: "",
  mon: "",
  buoi: "",
  gioBatDau: "",
  thoiGian: "",
  khoi: "",
});

const examDraftOf = (e: ExamEvent): ExamDraft => ({
  name: e.name,
  date: e.date,
  mon: e.mon ?? "",
  buoi: e.buoi ?? "",
  gioBatDau: e.gioBatDau ?? "",
  thoiGian: e.thoiGian ?? "",
  khoi: e.khoi ?? "",
});

function ExamForm({
  draft,
  setDraft,
  subjects,
}: {
  draft: ExamDraft;
  setDraft: (d: ExamDraft) => void;
  subjects: string[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        className="min-w-[160px] flex-1"
        placeholder="Môn thi / tên kỳ thi… (VD: Ngữ văn Tin)"
        value={draft.name}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        aria-label="Môn thi"
      />
      <DateInputVN
        className="w-36"
        value={draft.date}
        onChange={(iso) => setDraft({ ...draft, date: iso })}
        ariaLabel="Ngày thi (dd/mm/yyyy)"
      />
      <select
        className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
        value={draft.mon}
        onChange={(e) => setDraft({ ...draft, mon: e.target.value })}
        aria-label="Gắn môn học"
        title="Gắn kỳ thi với một môn học (tùy chọn) — việc ôn sẽ mang đúng môn"
      >
        <option value="">— gắn môn? —</option>
        <SubjectOptions subjects={subjects} current={draft.mon} />
      </select>
      <select
        className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
        value={draft.buoi}
        onChange={(e) => setDraft({ ...draft, buoi: e.target.value })}
        aria-label="Buổi thi"
      >
        <option value="">— buổi? —</option>
        <option value="Sáng">Sáng</option>
        <option value="Chiều">Chiều</option>
      </select>
      <Input
        type="time"
        className="w-28"
        value={draft.gioBatDau}
        onChange={(e) => setDraft({ ...draft, gioBatDau: e.target.value })}
        aria-label="Giờ vào thi"
        title="Giờ vào thi (tuỳ chọn)"
      />
      <Input
        className="w-28"
        placeholder="90 phút"
        value={draft.thoiGian}
        onChange={(e) => setDraft({ ...draft, thoiGian: e.target.value })}
        aria-label="Thời gian làm bài"
        title="Thời gian làm bài (tuỳ chọn)"
      />
      <Input
        className="w-24"
        placeholder="Khối 8, 9"
        value={draft.khoi}
        onChange={(e) => setDraft({ ...draft, khoi: e.target.value })}
        aria-label="Khối"
        title="Khối (tuỳ chọn)"
      />
    </div>
  );
}

function ExamDetail({ e }: { e: ExamEvent }) {
  const bits = [
    e.mon ? `🔗 ${e.mon}` : "",
    e.buoi,
    e.gioBatDau,
    e.thoiGian,
    e.khoi ? `Khối ${e.khoi}` : "",
  ].filter(Boolean) as string[];
  if (!bits.length) return null;
  return <p className="text-xs text-muted-foreground">{bits.join(" · ")}</p>;
}

export function ExamCard() {
  const { data, update } = useTracker();
  const [draft, setDraft] = useState<ExamDraft>(emptyExamDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ExamDraft>(emptyExamDraft);
  const today = dateStr();
  const upcoming = upcomingExams(data.exams, today);
  const past = data.exams
    .filter((e) => daysUntil(e.date, today) < 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const add = () => {
    if (!draft.name.trim() || !draft.date) {
      toast.error("Cần tên môn thi và ngày thi (dd/mm/yyyy).");
      return;
    }
    update((d) =>
      addExam(d, draft.name, draft.date, {
        mon: draft.mon,
        buoi: draft.buoi,
        gioBatDau: draft.gioBatDau,
        thoiGian: draft.thoiGian,
        khoi: draft.khoi,
      }),
    );
    setDraft(emptyExamDraft());
  };
  const saveEdit = (id: string) => {
    if (!editDraft.name.trim() || !editDraft.date) {
      toast.error("Cần tên môn thi và ngày thi (dd/mm/yyyy).");
      return;
    }
    update((d) =>
      updateExam(d, id, {
        name: editDraft.name,
        date: editDraft.date,
        mon: editDraft.mon,
        buoi: editDraft.buoi,
        gioBatDau: editDraft.gioBatDau,
        thoiGian: editDraft.thoiGian,
        khoi: editDraft.khoi,
      }),
    );
    setEditingId(null);
    toast.success("Đã sửa kỳ thi ✏️");
  };
  return (
    <section className="glass p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">📝 Kỳ thi sắp tới</h2>
        <span className="text-sm text-muted-foreground">{upcoming.length}</span>
      </div>
      {upcoming.length ? (
        <ul className="mb-3 space-y-2">
          {upcoming.map((e) =>
            editingId === e.id ? (
              <li key={e.id} className="rounded-xl border border-primary/50 bg-muted p-3">
                <ExamForm draft={editDraft} setDraft={setEditDraft} subjects={data.subjects} />
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={() => saveEdit(e.id)}>
                    💾 Lưu
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    Hủy
                  </Button>
                </div>
              </li>
            ) : (
              <li
                key={e.id}
                className={`flex flex-wrap items-center gap-2 rounded-xl border border-border p-3 ${e.daysLeft <= 3 ? "bg-destructive/10" : "bg-muted"}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateVN(e.date)} · {examLabel(e.daysLeft)}
                  </p>
                  <ExamDetail e={e} />
                  {e.daysLeft <= EXAM_PREP_WINDOW && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-1 h-7 text-xs"
                      title="Thêm ca ôn thi hôm nay — ấn thêm để ôn thêm, không giới hạn"
                      onClick={() => {
                        update((d) => addExamPrepTasks(d, e, today).data);
                        toast.success(`Đã thêm ${EXAM_PREP_PER_DAY} ca ôn thi hôm nay 🌙`, {
                          description: "Ấn thêm để ôn thêm — không giới hạn ca/ngày.",
                        });
                      }}
                    >
                      ➕ Thêm {EXAM_PREP_PER_DAY} ca ôn thi
                    </Button>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Sửa ${e.name}`}
                  onClick={() => {
                    setEditingId(e.id);
                    setEditDraft(examDraftOf(e));
                  }}
                >
                  ✏️
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Xóa ${e.name}`}
                  onClick={() => update((d) => removeExam(d, e.id))}
                >
                  ✕
                </Button>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-muted-foreground">
          Chưa có kỳ thi nào. Thêm để thấy đếm ngược nhé!
        </p>
      )}
      {past.length > 0 && (
        <details className="mb-3 rounded-xl border border-border bg-muted/40 p-3">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
            Đã qua / sai ngày ({past.length}) — xóa nếu lỡ nhập nhầm
          </summary>
          <ul className="mt-2 space-y-1">
            {past.map((e) => (
              <li key={e.id} className="flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate">
                  {e.name} · {formatDateVN(e.date)} · {e.buoi ? `${e.buoi} ` : ""}
                  {e.gioBatDau ?? ""}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7"
                  aria-label={`Xóa ${e.name}`}
                  onClick={() => update((d) => removeExam(d, e.id))}
                >
                  ✕
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="space-y-2">
        <ExamForm draft={draft} setDraft={setDraft} subjects={data.subjects} />
        <Button onClick={add}>+ Thêm kỳ thi</Button>
      </div>
    </section>
  );
}

function TemplatesCard() {
  const { data, update } = useTracker();
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ title: "", minutes: 0, emoji: "" });
  if (!data.templates.length) return null;
  const startEdit = (id: string) => {
    const tpl = data.templates.find((t) => t.id === id);
    if (!tpl) return;
    setDraft({ title: tpl.title, minutes: tpl.minutes, emoji: tpl.emoji ?? "" });
    setEditId(id);
  };
  const saveEdit = () => {
    if (!editId) return;
    update((d) => updateTemplate(d, editId, { ...draft, emoji: draft.emoji || null }));
    setEditId(null);
    toast.success("Đã lưu mẫu ⭐");
  };
  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground">⭐ Mẫu có sẵn:</span>
        {data.templates.map((tpl) =>
          editId === tpl.id ? (
            <span
              key={tpl.id}
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-primary/40 bg-muted p-2 text-sm"
            >
              <Input
                className="h-8 w-16 text-center"
                value={draft.emoji}
                onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
                aria-label="Biểu tượng của mẫu"
                placeholder="📚"
                maxLength={8}
              />
              <Input
                className="h-8 w-36"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                aria-label="Tên mẫu"
              />
              <Input
                type="number"
                min={0}
                className="h-8 w-20"
                value={draft.minutes}
                onChange={(e) => setDraft({ ...draft, minutes: Math.max(0, +e.target.value) })}
                aria-label="Số phút"
              />
              <Button size="sm" className="h-8" onClick={saveEdit}>
                💾
              </Button>
              <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditId(null)}>
                Hủy
              </Button>
            </span>
          ) : (
            <span
              key={tpl.id}
              className="flex items-center gap-1 rounded-full border border-border bg-muted py-1 pl-3 pr-1 text-sm"
            >
              <span className="max-w-[160px] truncate">
                {tpl.emoji ?? KIND_META[tpl.kind].emoji} {tpl.title}
                {tpl.minutes > 0 ? ` · ${tpl.minutes}p` : ""}
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Thêm "${tpl.title}"`}
                title="Thêm nhiệm vụ từ mẫu này"
                className="h-6 px-2"
                onClick={() => {
                  update((d) => taskFromTemplate(d, tpl.id, dateStr())?.data ?? d);
                  toast.success(`Đã thêm "${tpl.title}" ✅`);
                }}
              >
                +
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Sửa mẫu ${tpl.title}`}
                title="Sửa biểu tượng, tên, số phút của mẫu"
                className="h-6 px-1 opacity-60 hover:opacity-100"
                onClick={() => startEdit(tpl.id)}
              >
                ✎
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Xóa mẫu ${tpl.title}`}
                title="Xóa mẫu này"
                className="h-6 px-1 opacity-60 hover:opacity-100"
                onClick={() => update((d) => removeTemplate(d, tpl.id))}
              >
                ✕
              </Button>
            </span>
          ),
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Mẫu cũng xuất hiện trong mục chọn "loại nhiệm vụ" khi thêm việc — bấm ✎ để đổi biểu tượng,
        tên hoặc số phút.
      </p>
    </div>
  );
}

function PrepSuggestionBar() {
  const { data, update, startTimer } = useTracker();
  const pick = nextPrepSuggestion(data, new Date());
  if (!pick) return null;
  const start = () => {
    const today = dateStr();
    const tomorrow = shiftDate(today, 1);
    const subject = slotSubject(data, pick.slot);
    const t = makeTask(
      `Ôn: ${pick.slot.title} (mai ${pick.slot.start})`,
      "pomodoro",
      pick.minutes,
      today,
      {
        prepSlotId: pick.slot.id,
        prepForDate: tomorrow,
        ...(subject ? { subject } : {}),
      },
    );
    update((d) => ({ ...d, tasks: [...d.tasks, t] }));
    startTimer(t.id);
    toast(`🍅 Bắt đầu ôn ${pick.slot.title} cho mai`);
  };
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
      <span className="text-lg">💡</span>
      <span className="min-w-0 flex-1 truncate">
        Mai có tiết <b>{pick.slot.title}</b> ({pick.slot.start}) — {pick.minutes} phút ôn ngay?
      </span>
      <Button size="sm" onClick={start}>
        ▶ Ôn luôn
      </Button>
    </div>
  );
}

function AddTask() {
  const { data, update } = useTracker();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<TaskKind>("pomodoro");
  const [minutes, setMinutes] = useState(25);
  const [examId, setExamId] = useState<string>("");
  const [subjectSel, setSubjectSel] = useState<string>("");
  const [remind, setRemind] = useState("");
  const [eisenhower, setEisenhower] = useState<EisenhowerQuadrant | "">("");
  const today = dateStr();
  const upcoming = upcomingExams(data.exams, today);
  // Emoji picked from a saved template; cleared whenever the user switches back to a plain kind.
  const [tplEmoji, setTplEmoji] = useState<string | null>(null);
  // What the select itself shows (a kind or "tpl:<id>") so a template choice doesn't snap back.
  const [sel, setSel] = useState<string>("pomodoro");
  const pickValue = (value: string) => {
    setSel(value);
    if (value.startsWith("tpl:")) {
      const tpl = data.templates.find((t) => t.id === value.slice(4));
      if (!tpl) return;
      setKind(tpl.kind);
      setMinutes(tpl.minutes);
      setTitle(tpl.title);
      setTplEmoji(tpl.emoji ?? null);
      return;
    }
    const k = value as TaskKind;
    setKind(k);
    setMinutes(KIND_META[k].minutes || minutes);
    setTplEmoji(null);
  };
  const add = () => {
    const name = title.trim() || KIND_META[kind].label;
    update((d) => {
      const cleanName = name || KIND_META[kind].label;
      // Study tasks (📚) can pick a subject from the dropdown; other kinds
      // (and an empty pick) fall back to matching the subject by title.
      const auto =
        d.subjects.find((x) => cleanName.toLowerCase().includes(x.toLowerCase())) ?? null;
      const subject = kind === "pomodoro" ? subjectSel || auto : auto;
      return {
        ...d,
        tasks: [
          ...d.tasks,
          makeTask(cleanName, kind, minutes, dateStr(), {
            ...(examId ? { examId } : {}),
            ...(subject ? { subject } : {}),
            ...(remind ? { remindAt: remind } : {}),
            ...(tplEmoji ? { emoji: tplEmoji } : {}),
            ...(eisenhower
              ? {
                  eisenhower,
                  priority:
                    eisenhower === "do_first"
                      ? "p1"
                      : eisenhower === "schedule"
                        ? "p2"
                        : eisenhower === "delegate"
                          ? "p3"
                          : "p4",
                }
              : {}),
          }),
        ],
      };
    });
    setTitle("");
    setRemind("");
    setTplEmoji(null);
    setExamId("");
    setEisenhower("");
    setSubjectSel("");
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Input
        className="min-w-[180px] flex-1"
        data-task-input="true"
        placeholder="Tên nhiệm vụ…"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && add()}
      />
      <select
        className="h-9 min-w-[170px] rounded-md border border-input bg-popover px-2 text-sm"
        value={sel}
        onChange={(e) => pickValue(e.target.value)}
        aria-label="Loại nhiệm vụ"
        title="Loại có sẵn hoặc mẫu bạn đã lưu"
      >
        <optgroup label="Loại có sẵn">
          {PICKABLE_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_META[k].emoji} {KIND_META[k].label}
            </option>
          ))}
        </optgroup>
        {data.templates.length > 0 && (
          <optgroup label="⭐ Mẫu của bạn">
            {data.templates.map((tpl) => (
              <option key={tpl.id} value={`tpl:${tpl.id}`}>
                {tpl.emoji ?? KIND_META[tpl.kind].emoji} {tpl.title}
                {tpl.minutes > 0 ? ` · ${tpl.minutes}p` : ""}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <Input
        type="number"
        min={0}
        className="w-20"
        value={minutes}
        onChange={(e) => setMinutes(Math.max(0, +e.target.value))}
        aria-label="Số phút"
      />
      {kind === "pomodoro" && data.subjects.length > 0 && (
        <select
          className="h-9 min-w-[150px] rounded-md border border-input bg-popover px-2 text-sm"
          value={subjectSel}
          onChange={(e) => setSubjectSel(e.target.value)}
          aria-label="Gắn môn học"
          title="Gắn nhiệm vụ với một môn (tuỳ chọn)"
        >
          <option value="">Môn: tự ghép theo tên</option>
          <SubjectOptions subjects={data.subjects} prefix="📘 " />
        </select>
      )}
      {upcoming.length > 0 && (
        <select
          className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
          value={examId}
          onChange={(e) => setExamId(e.target.value)}
          aria-label="Gắn kỳ thi"
          title="Gắn nhiệm vụ vào kỳ thi sắp tới (tuỳ chọn)"
        >
          <option value="">Không gắn thi</option>
          {upcoming.map((e) => (
            <option key={e.id} value={e.id}>
              📝 {e.name} ({examLabel(e.daysLeft)})
            </option>
          ))}
        </select>
      )}
      <select
        className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
        value={eisenhower}
        onChange={(e) => setEisenhower(e.target.value as EisenhowerQuadrant | "")}
        aria-label="Ô Eisenhower"
        title="Phân loại vào ô ma trận Eisenhower (tuỳ chọn)"
      >
        <option value="">🧭 Ô: Tự động xếp</option>
        <option value="do_first">🔴 Q1: Làm ngay</option>
        <option value="schedule">🟡 Q2: Lên lịch</option>
        <option value="delegate">🔵 Q3: Giao việc</option>
        <option value="dont_do">⚪ Q4: Cắt giảm</option>
      </select>
      <Input
        type="time"
        className="w-28"
        value={remind}
        onChange={(e) => setRemind(e.target.value)}
        aria-label="Giờ nhắc (tuỳ chọn)"
        title="Tới giờ này hôm nay web sẽ nhắc (tuỳ chọn)"
      />
      <Button onClick={add}>+ Thêm</Button>
      <Button
        variant="ghost"
        aria-label="Lưu làm mẫu"
        title="Lưu cấu hình này làm mẫu để thêm nhanh lần sau"
        onClick={() => {
          const name = title.trim() || KIND_META[kind].label;
          update((d) => saveTaskAsTemplate(d, { title: name, kind, minutes }));
          toast.success(`Đã lưu mẫu "${name}" ⭐`);
        }}
      >
        ⭐
      </Button>
    </div>
  );
}

export function WeekGoalsCard() {
  const { data, update } = useTracker();
  const goals = currentWeekGoals(data);
  const done = goals.filter((g) => g.doneAt).length;
  const [draft, setDraft] = useState("");
  const add = () => {
    let success = false;
    update((prev) => {
      const r = addWeekGoal(prev, draft);
      if (!r) return prev;
      success = true;
      return r;
    });
    if (success) {
      setDraft("");
      toast.success("Đã thêm mục tiêu tuần 🎯");
    } else {
      toast.error("Trùng mục tiêu hoặc đã đủ 6 mục tiêu cho tuần này 🎯");
    }
  };
  return (
    <section className="glass p-5" aria-label="Mục tiêu tuần (từ việc cần làm)">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">🎯 Mục tiêu ghim cả tuần</h2>
        <span className="text-xs text-muted-foreground">
          {done}/{goals.length}
        </span>
      </div>
      <p className="mb-2 text-xs text-muted-foreground">
        Ghim từ nút 🎯 trên mỗi việc, hoặc thêm trực tiếp ở đây. Đánh dấu khi hoàn thành trong tuần.
      </p>
      {goals.length > 0 && (
        <ul className="mb-2 space-y-1">
          {goals.map((g) => (
            <li key={g.id} className="flex items-center gap-2 rounded-lg bg-muted px-2 py-1.5">
              <button
                type="button"
                aria-label={g.doneAt ? "Bỏ đánh dấu" : "Đánh dấu hoàn thành"}
                aria-pressed={!!g.doneAt}
                onClick={() => update((d) => toggleWeekGoalDone(d, g.id))}
                className={`text-sm ${g.doneAt ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                {g.doneAt ? "☑" : "☐"}
              </button>
              <span
                className={`min-w-0 flex-1 truncate text-xs ${g.doneAt ? "line-through opacity-60" : ""}`}
              >
                {g.title}
              </span>
              <button
                type="button"
                aria-label={`Xoá mục tiêu ${g.title}`}
                className="text-muted-foreground transition hover:text-destructive"
                onClick={() => update((d) => removeWeekGoal(d, g.id))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          className="h-8"
          placeholder="Mục tiêu cả tuần, vd: Hoàn thành 10 đề Toán"
          value={draft}
          maxLength={120}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          aria-label="Mục tiêu tuần mới"
        />
        <Button size="sm" variant="outline" className="h-8" onClick={add}>
          +
        </Button>
      </div>
    </section>
  );
}

export function WeekReviewCard() {
  const { data } = useTracker();
  const goals = currentWeekGoals(data);
  const goalsDone = goals.filter((g) => g.doneAt).length;
  const start = mondayOf(new Date());
  const shift = (date: string, n: number) => {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    const dt = new Date(y, m - 1, d + n);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  };
  const weekDates = new Set(Array.from({ length: 7 }, (_, i) => shift(start, i)));
  const tasksThisWeek = data.tasks.filter((t) => weekDates.has(t.date));
  let statsTasks = 0;
  weekDates.forEach((d) => {
    statsTasks += data.dailyStats[d]?.tasks ?? 0;
  });
  const tasksDone = Math.max(tasksThisWeek.filter((t) => t.completed).length, statsTasks);
  const tasksTotal = Math.max(tasksThisWeek.length, tasksDone);
  const focus = weeklyGoalProgress(data);
  const weak = weakTopics(data);
  const notes = data.subjectNotes;
  return (
    <section className="glass p-5" aria-label="Bảng đánh giá tuần">
      <h2 className="mb-2 text-sm font-semibold">📋 Bảng đánh giá tuần</h2>
      <ul className="space-y-1.5 text-xs">
        <li className="flex justify-between gap-2">
          <span className="text-muted-foreground">Mục tiêu tuần</span>
          <span className="font-medium">
            {goalsDone}/{goals.length} đạt{" "}
            {goals.length > 0 && goalsDone === goals.length ? "🎉" : ""}
          </span>
        </li>
        <li className="flex justify-between gap-2">
          <span className="text-muted-foreground">Việc cần làm trong tuần</span>
          <span className="font-medium">
            {tasksDone}/{tasksTotal} hoàn thành
          </span>
        </li>
        <li className="flex justify-between gap-2">
          <span className="text-muted-foreground">Phút tập trung</span>
          <span className="font-medium">
            {focus.done}
            {focus.target > 0 ? `/${focus.target}` : ""} phút
          </span>
        </li>
        <li className="flex justify-between gap-2">
          <span className="text-muted-foreground">Chủ điểm cần ôn</span>
          <span className="font-medium">{weak.length} chủ điểm</span>
        </li>
      </ul>
      {weak.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Nên ưu tiên:{" "}
          {weak
            .slice(0, 3)
            .map((w) => `${w.subject} · ${w.topic}`)
            .join(", ")}
        </p>
      )}
      {Object.keys(notes).length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Đánh dấu chủ điểm yếu/tốt trong card 📚 Môn học để bảng này có dữ liệu.
        </p>
      )}
    </section>
  );
}

function goTo(tab: string) {
  window.dispatchEvent(new CustomEvent("ppr:goto-tab", { detail: tab }));
}

/**
 * "Hôm nay" is now an overview only. Tasks are managed in their own hubs
 * (Học tập › Nhiệm vụ, Việc vặt, Tập, Thiền) which share the same data, so
 * nothing is listed or edited twice.
 */
export function TodayPanel() {
  const { data, update } = useTracker();
  const today = dateStr();
  const mode = normalizeStudyMode(data.settings.studyMode);
  const todayTasks = data.tasks.filter((t) => t.date === today);
  const study = sortDayTasks(todayTasks.filter(isStudyTask));
  const chores = sortDayTasks(todayTasks.filter(isChoreTask));
  // Tập/Thiền lấy thẳng từ nhật ký tập & thiền (nguồn gốc), không phụ thuộc sessionLog.
  const exerciseMin = (data.workouts ?? [])
    .filter((w) => w.date === today)
    .reduce((a, w) => a + (w.minutes || 0), 0);
  const meditationMin = (data.meditations ?? [])
    .filter((m) => m.date === today)
    .reduce((a, m) => a + (m.minutes || 0), 0);
  const studyMin = study.filter((t) => t.completed).reduce((a, t) => a + (t.minutes || 0), 0);

  const areas = [
    {
      tab: "study_hub",
      icon: "📚",
      title: "Học tập",
      stat: `${study.filter((t) => t.completed).length}/${study.length} bài · ${studyMin} phút`,
      next: study.filter((t) => !t.completed).slice(0, 3),
    },
    {
      tab: "chores",
      icon: "🧹",
      title: "Việc vặt",
      stat: `${chores.filter((t) => t.completed).length}/${chores.length} việc`,
      next: chores.filter((t) => !t.completed).slice(0, 3),
    },
    {
      tab: "fitness",
      icon: "💪",
      title: "Tập thể dục",
      stat: `${exerciseMin} phút hôm nay`,
      next: [],
    },
    {
      tab: "meditation",
      icon: "🧘",
      title: "Thiền",
      stat: `${meditationMin} phút hôm nay`,
      next: [],
    },
  ];

  return (
    <div className="space-y-4">
      <StudyModeBar
        mode={mode}
        onChange={(m) => update((d) => ({ ...d, settings: { ...d.settings, studyMode: m } }))}
      />

      <MorningBriefingCard />

      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {areas.map((a) => (
          <button
            key={a.tab}
            type="button"
            onClick={() => goTo(a.tab)}
            className="glass group flex flex-col gap-2 p-4 text-left transition hover:ring-2 hover:ring-primary/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-base font-bold">
                {a.icon} {a.title}
              </span>
              <span className="text-xs text-muted-foreground group-hover:text-primary">Mở →</span>
            </div>
            <span className="text-sm font-semibold text-primary">{a.stat}</span>
            {a.next.length > 0 && (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {a.next.map((t) => (
                  <li key={t.id} className="truncate">
                    ○ {t.remindAt ? `${t.remindAt} · ` : ""}
                    {t.title}
                  </li>
                ))}
              </ul>
            )}
          </button>
        ))}
      </div>

      <WeekGoalsPanel />

      <WaterCard />

      {!gamifyHidden(mode) && (
        <div className="grid gap-4 xl:grid-cols-3">
          <section className="space-y-3 xl:col-span-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              🎯 Nhiệm vụ & thử thách hôm nay
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <DailyQuestsCard />
              <DailyChallengeCard />
            </div>
          </section>
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">⚔️ Boss tuần</h2>
            <RaidBossCard />
          </section>
        </div>
      )}
    </div>
  );
}

/** Mẫu nhiệm vụ học + mảnh ghi chú trong phiên — đặt ở Học tập › Nhiệm vụ (chỗ thêm việc học). */
export function QuickTemplatesCard() {
  const { data } = useTracker();
  if (!data.templates.length && !data.scratch.length) return null;
  return (
    <section className="glass space-y-1 p-4">
      <h3 className="text-sm font-semibold">⭐ Mẫu nhiệm vụ & ghi chú nhanh</h3>
      <p className="text-xs text-muted-foreground">
        Bấm + để thêm ngay việc học vào hôm nay. Lưu mẫu mới bằng nút ⭐ khi tạo việc.
      </p>
      <TemplatesCard />
      <ScratchCard />
    </section>
  );
}

/** Gộp 2 loại mục tiêu tuần (phút focus + mục tiêu ghim) về một chỗ ở Tổng quan. */
function WeekGoalsPanel() {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">🎯 Mục tiêu tuần</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <WeeklyGoalCard />
        <WeekGoalsCard />
      </div>
    </section>
  );
}

/** Uống nước (chuyển từ cột phải sang Tổng quan). */
function WaterCard() {
  const { data, drinkWater } = useTracker();
  const cups = data.game.water.cups;
  return (
    <section className="glass space-y-2 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">💧 Uống nước hôm nay</h2>
        <span className="font-mono text-xs font-semibold text-muted-foreground">
          {cups}/{WATER_GOAL} ly
        </span>
      </div>
      <div className="grid grid-cols-8 gap-1.5">
        {Array.from({ length: WATER_GOAL }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={drinkWater}
            title={`Uống ly nước thứ ${i + 1}`}
            className={`flex h-9 items-center justify-center rounded-lg border text-base transition ${
              i < cups
                ? "border-blue-500/40 bg-blue-500/20 text-blue-500 shadow-sm"
                : "border-border/60 bg-muted/20 opacity-40 hover:opacity-100"
            }`}
          >
            💧
          </button>
        ))}
      </div>
    </section>
  );
}
