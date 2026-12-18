import { CompleteTaskDialog } from "./CompleteTaskDialog";
import { useState, useEffect } from "react";
import { useTracker } from "@/lib/tracker/store";
import { toast } from "sonner";
import {
  addSubtask,
  deduceEisenhower,
  editTask,
  EISENHOWER_META,
  isChoreTask,
  KIND_META,
  PICKABLE_KINDS,
  PRIORITY_META,
  removeSubtask,
  setTaskEisenhower,
  setTaskMood,
  setTaskNotes,
  setTaskSubject,
  syncedPriority,
  QUADRANT_PRIORITY,
  toggleSubtask,
  type EisenhowerQuadrant,
  type TaskKind,
} from "@/lib/tracker/model";
import { pinTaskAsWeekGoal } from "@/lib/tracker/goals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateInputVN } from "./DateInputVN";
import { SubjectOptions } from "./SubjectOptions";
import { MidBreakButton } from "./MidBreakButton";
import { requestTimerFullscreen } from "./TimerFullscreen";

const MOODS = [
  { v: 1, emoji: "😄", label: "Đã hăng!" },
  { v: 2, emoji: "🙂", label: "Ổn áp" },
  { v: 3, emoji: "😐", label: "Hơi mệt" },
  { v: 4, emoji: "😪", label: "Kiệt sức" },
] as const;

interface Props {
  taskId: string;
  onClose: () => void;
}

const QUADRANTS: EisenhowerQuadrant[] = ["do_first", "schedule", "delegate", "dont_do"];

export function TaskDetailInspector({ taskId, onClose }: Props) {
  const { data, update, timer, startTimer, pauseTimer, finish, adjustCompletedTaskMinutes } =
    useTracker();
  const activeTaskId = timer?.taskId ?? null;
  const task = data.tasks.find((t) => t.id === taskId);
  const [subtaskInput, setSubtaskInput] = useState("");
  const [notesInput, setNotesInput] = useState(task?.notes ?? "");
  const [editMinutes, setEditMinutes] = useState(task?.minutes ?? 25);
  const [finishModalOpen, setFinishModalOpen] = useState(false);

  useEffect(() => {
    if (task) {
      setEditMinutes(task.minutes);
      setNotesInput(task.notes ?? "");
    }
  }, [task?.id, task?.minutes, task?.notes]);

  if (!task) {
    return (
      <aside className="flex h-full flex-col items-center justify-center p-6 text-center text-muted-foreground">
        <p>Nhiệm vụ không tồn tại hoặc đã bị xóa.</p>
        <Button variant="ghost" size="sm" onClick={onClose} className="mt-3">
          Đóng
        </Button>
      </aside>
    );
  }

  const isRunning = activeTaskId === task.id;
  const locked = task.completed;
  const editable = !locked && !task.rewardClaimed;
  const remainingSecs = isRunning
    ? (timer?.remaining ?? task.remainingSeconds) || task.minutes * 60
    : task.remainingSeconds || task.minutes * 60;
  const quadrant = deduceEisenhower(task, data.exams);
  const explicitQuadrant = syncedPriority(task.priority, task.eisenhower).eisenhower;
  const subtasks = task.subtasks ?? [];
  const completedSubs = subtasks.filter((s) => s.completed).length;
  const subPercent = subtasks.length > 0 ? Math.round((completedSubs / subtasks.length) * 100) : 0;

  const handleAddSubtask = () => {
    const text = subtaskInput.trim();
    if (!text) return;
    update((d) => addSubtask(d, task.id, text));
    setSubtaskInput("");
  };

  const handleSaveNotes = () => {
    update((d) => setTaskNotes(d, task.id, notesInput));
    toast.success("Đã lưu ghi chú nhiệm vụ");
  };

  const handleDelete = () => {
    update((d) => ({
      ...d,
      tasks: d.tasks.filter(
        (t) => t.id !== task.id && !(t.pinned && t.title === task.title && t.kind === task.kind),
      ),
    }));
    toast.success("Đã xóa nhiệm vụ");
    onClose();
  };

  return (
    <aside className="flex h-full flex-col overflow-hidden bg-transparent">
      {/* Top Header - aligned with middle pane header */}
      <div className="flex min-h-[61px] items-center justify-between border-b border-border/60 bg-card/40 px-4 py-3.5 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Chi tiết nhiệm vụ
          </span>
          {task.priority && (
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${PRIORITY_META[task.priority].badgeClass}`}
            >
              {PRIORITY_META[task.priority].short}
            </span>
          )}
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={onClose}
          aria-label="Đóng chi tiết"
          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
        >
          ✕
        </Button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Title & Status */}
        <div className="space-y-1.5">
          <Input
            value={task.title}
            disabled={locked}
            onChange={(e) => {
              const val = e.target.value;
              update((d) => editTask(d, task.id, { title: val }) ?? d);
            }}
            className="text-base font-semibold"
            placeholder="Tên nhiệm vụ…"
          />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{task.date}</span>
            {task.subject && (
              <span className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">
                📚 {task.subject}
              </span>
            )}
            {task.timeRange && (
              <span className="rounded bg-secondary px-1.5 py-0.5 text-foreground">
                🕒 {task.timeRange}
              </span>
            )}
          </div>
        </div>

        {/* Quick edit: kind / minutes / date / subject — same fields as the main task row editor */}
        {editable && (
          <div className="grid grid-cols-2 gap-2">
            <select
              className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
              value={task.kind}
              onChange={(e) => {
                if (isRunning) pauseTimer();
                update(
                  (d) => editTask(d, task.id, { kind: e.target.value as TaskKind }) ?? d,
                );
              }}
              aria-label="Loại nhiệm vụ"
            >
              {(Object.keys(KIND_META) as TaskKind[])
                .filter((k) => PICKABLE_KINDS.includes(k) || k === task.kind)
                .map((k) => (
                  <option key={k} value={k}>
                    {KIND_META[k].emoji} {KIND_META[k].label}
                  </option>
                ))}
            </select>
            <Input
              type="number"
              min={0}
              className="h-9"
              value={editMinutes}
              onChange={(e) => setEditMinutes(Math.max(0, +e.target.value))}
              onBlur={() => {
                if (editMinutes !== task.minutes && editMinutes >= 0) {
                  if (isRunning) pauseTimer();
                  update((d) => editTask(d, task.id, { minutes: editMinutes }) ?? d);
                }
              }}
              aria-label="Số phút"
              title="Số phút — Enter hoặc rời ô để lưu"
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
            />
            <DateInputVN
              className="h-9"
              value={task.date}
              onChange={(iso) => {
                if (isRunning) pauseTimer();
                update((d) => editTask(d, task.id, { date: iso }) ?? d);
              }}
              ariaLabel="Ngày"
            />
            <select
              className="h-9 rounded-md border border-input bg-popover px-2 text-sm"
              value={task.subject ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                update((d) => {
                  const edited = editTask(d, task.id, {}) ?? d;
                  return setTaskSubject(edited, task.id, v || null) ?? edited;
                });
              }}
              aria-label="Môn học"
            >
              <option value="">— môn? —</option>
              <SubjectOptions subjects={data.subjects} current={task.subject} />
            </select>
          </div>
        )}

        {/* Priority = Eisenhower quadrant (one choice) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">
              Mức độ ưu tiên · Ma trận Eisenhower
            </label>
            {!explicitQuadrant && (
              <span className="text-[10px] text-muted-foreground">
                Đang tự đoán: {EISENHOWER_META[quadrant].badge}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {QUADRANTS.map((q) => {
              const active = explicitQuadrant === q;
              const guessed = !explicitQuadrant && quadrant === q;
              const meta = EISENHOWER_META[q];
              const prio = QUADRANT_PRIORITY[q];
              return (
                <button
                  key={q}
                  type="button"
                  disabled={locked}
                  onClick={() =>
                    update((d) => setTaskEisenhower(d, task.id, active ? undefined : q))
                  }
                  title={active ? "Bấm lần nữa để bỏ chọn (app tự đoán)" : meta.label}
                  className={`flex flex-col rounded-lg border p-2 text-left text-xs transition disabled:opacity-50 ${
                    active
                      ? `${meta.colorClass} ${meta.borderClass} font-semibold ring-1 ring-primary/30`
                      : guessed
                        ? `${meta.borderClass} border-dashed hover:bg-muted/40`
                        : "border-border/60 hover:bg-muted/40"
                  }`}
                >
                  <span className="flex items-center justify-between gap-1 font-bold">
                    <span>{meta.badge}</span>
                    <span className="text-[10px] font-semibold opacity-70">
                      {PRIORITY_META[prio].short}
                    </span>
                  </span>
                  <span className="text-[10px] opacity-80">{meta.sub}</span>
                  <span className="text-[9px] leading-tight opacity-60">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reminder Time */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <span>⏰ Giờ thông báo nhắc nhở</span>
            </label>
            {task.remindAt && (
              <button
                type="button"
                onClick={() => update((d) => editTask(d, task.id, { remindAt: null }) ?? d)}
                className="text-[10px] text-destructive hover:underline"
              >
                Xóa giờ nhắc
              </button>
            )}
          </div>
          <input
            type="time"
            value={task.remindAt ?? ""}
            onChange={(e) => {
              const val = e.target.value.trim();
              update((d) => editTask(d, task.id, { remindAt: val || null }) ?? d);
            }}
            disabled={locked}
            className="w-full rounded-lg border border-border/80 bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-50"
          />
        </div>

        {/* Subtasks Checklist */}
        <div className="space-y-2 rounded-xl border border-border/60 bg-muted/20 p-3">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Việc con (Subtasks)</span>
            <span className="text-muted-foreground">
              {completedSubs}/{subtasks.length} ({subPercent}%)
            </span>
          </div>

          {/* Progress bar */}
          {subtasks.length > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${subPercent}%` }}
              />
            </div>
          )}

          {/* Subtasks list */}
          <div className="space-y-1">
            {subtasks.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-muted/40 text-xs"
              >
                <input
                  type="checkbox"
                  checked={s.completed}
                  onChange={() => update((d) => toggleSubtask(d, task.id, s.id))}
                  className="h-3.5 w-3.5 rounded border-border text-primary"
                />
                <span className={`flex-1 truncate ${s.completed ? "line-through opacity-50" : ""}`}>
                  {s.title}
                </span>
                <button
                  type="button"
                  onClick={() => update((d) => removeSubtask(d, task.id, s.id))}
                  className="text-muted-foreground hover:text-destructive text-xs px-1"
                  aria-label="Xoá việc con"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          {/* Add subtask input */}
          <div className="flex gap-1.5 pt-1">
            <Input
              size={1}
              value={subtaskInput}
              onChange={(e) => setSubtaskInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddSubtask();
                }
              }}
              placeholder="+ Thêm việc con… (Enter)"
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={handleAddSubtask}
              className="h-8 px-2.5 text-xs"
            >
              Thêm
            </Button>
          </div>
        </div>

        {/* Notes Textarea */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">Ghi chú chi tiết</label>
            {notesInput !== (task.notes ?? "") && (
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px]"
                onClick={handleSaveNotes}
              >
                Lưu
              </Button>
            )}
          </div>
          <textarea
            rows={3}
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            onBlur={handleSaveNotes}
            placeholder="Nội dung cần lưu ý, dàn ý bài viết, link tài liệu…"
            className="w-full rounded-lg border border-input bg-background/80 p-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Completed Task Duration Adjustment */}
        {task.minutes > 0 && locked && (
          <div className="rounded-xl border border-border/80 bg-secondary/20 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">Thời gian tập trung ghi nhận</span>
              <span className="font-mono text-sm font-bold text-primary">
                {task.minutes} phút{" "}
                {task.plannedMinutes && task.plannedMinutes !== task.minutes
                  ? `(kế hoạch ${task.plannedMinutes}p)`
                  : ""}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Bạn có thể điều chỉnh lại số phút thực tế đã học để thống kê biểu đồ & báo cáo chuẩn
              xác.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <Input
                type="number"
                min={1}
                max={600}
                value={editMinutes}
                onChange={(e) => setEditMinutes(Number(e.target.value))}
                className="h-8 w-24 text-xs font-mono"
              />
              <span className="text-xs text-muted-foreground">phút</span>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs font-medium ml-auto"
                onClick={() => {
                  if (editMinutes > 0) {
                    adjustCompletedTaskMinutes(task.id, editMinutes);
                  }
                }}
              >
                Lưu số phút
              </Button>
            </div>
          </div>
        )}

        {/* Mood after finishing (same as the main task row) */}
        {task.minutes > 0 && locked && (
          <div className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-muted/20 px-3 py-2">
            <span className="text-xs text-muted-foreground">Cảm xúc sau buổi học:</span>
            <span className="flex items-center gap-0.5" role="group" aria-label="Cảm xúc">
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
          </div>
        )}

        {/* Timer Controls */}
        {task.minutes > 0 && !locked && (
          <div className="rounded-xl border border-border/80 bg-secondary/20 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Đồng hồ tập trung</span>
              <span className="font-mono text-sm font-bold">
                {Math.floor(remainingSecs / 60)}:{String(remainingSecs % 60).padStart(2, "0")}
              </span>
            </div>
            <div className="flex gap-2">
              {isRunning ? (
                <>
                  <Button size="sm" variant="secondary" className="flex-1" onClick={pauseTimer}>
                    ⏸ Tạm dừng
                  </Button>
                  {!isChoreTask(task) && (
                    <MidBreakButton task={task} variant="secondary" compact className="gap-1" />
                  )}
                  <Button size="sm" variant="outline" onClick={requestTimerFullscreen}>
                    ⛶ Toàn màn hình
                  </Button>
                </>
              ) : (
                <Button size="sm" className="flex-1" onClick={() => startTimer(task.id)}>
                  ▶ Bắt đầu học ({task.minutes}p)
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border/60 pt-3">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={task.pinned ? "secondary" : "ghost"}
            className="h-8 px-2 text-xs"
            onClick={() => {
              const nextPinned = !task.pinned;
              update((d) => ({
                ...d,
                tasks: d.tasks.map((t) =>
                  t.id === task.id ||
                  (!nextPinned && t.title === task.title && t.kind === task.kind)
                    ? { ...t, pinned: nextPinned }
                    : t,
                ),
              }));
              toast.success(nextPinned ? "Đã ghim lặp lại mỗi ngày 📌" : "Đã bỏ ghim 📌");
            }}
          >
            📌 {task.pinned ? "Đã ghim" : "Ghim"}
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-xs"
            onClick={() => {
              let success = false;
              update((prev) => {
                const res = pinTaskAsWeekGoal(prev, task.id);
                if (!res) return prev;
                success = true;
                return res;
              });
              if (success) {
                toast.success("Đã ghim làm mục tiêu tuần 🎯");
              } else {
                toast.error("Mục tiêu tuần đã đầy hoặc đã có 🎯");
              }
            }}
          >
            🎯 Mục tiêu tuần
          </Button>
        </div>

        <div className="flex items-center gap-1">
          {!locked && (
            <Button
              size="sm"
              variant="default"
              className="h-8 px-2.5 text-xs"
              onClick={() => {
                if (task.minutes > 0) {
                  setFinishModalOpen(true);
                } else {
                  finish(task.id);
                }
              }}
            >
              ✓ Xong
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-8 px-2 text-xs text-destructive hover:bg-destructive/10"
            onClick={handleDelete}
          >
            🗑️
          </Button>
        </div>
      </div>

      <CompleteTaskDialog
        open={finishModalOpen}
        onOpenChange={setFinishModalOpen}
        task={task}
        timerElapsedSeconds={
          isRunning
            ? Math.max(0, task.minutes * 60 - remainingSecs)
            : task.remainingSeconds && task.remainingSeconds < task.minutes * 60
              ? Math.max(0, task.minutes * 60 - task.remainingSeconds)
              : undefined
        }
        onConfirm={(actualMin) => finish(task.id, true, actualMin)}
      />
    </aside>
  );
}
