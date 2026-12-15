import React, { useState } from "react";
import { SubjectOptions } from "./SubjectOptions";
import { isCap2Subdiscipline } from "@/lib/tracker/combos";
import { useTracker } from "@/lib/tracker/store";
import {
  addSubject,
  dateStr,
  isStudyTask,
  makeTask,
  sortDayTasks,
  syncTodaySlots,
} from "@/lib/tracker/model";
import { upcomingExams, examLabel, formatDateVN } from "@/lib/tracker/exams";
import { shiftDate } from "@/lib/tracker/gamify";
import { GradeBookCard } from "./GradeBookCard";
import { SubjectChartCard } from "./SubjectChartCard";
import { Timetable } from "./Timetable";
import { ExamCard, TaskRow, QuickTemplatesCard } from "./TodayPanel";
import { SpecialDaysCard } from "./SpecialDaysCard";
import { ExtraScheduleCard } from "./ExtraScheduleCard";
import { PersonalScheduleCard } from "./PersonalScheduleCard";
import { TomorrowPrepCard } from "./TomorrowPrepCard";
import { StudyTab } from "./StudyTab";
import { requestTimerFullscreen } from "./TimerFullscreen";
import { DateInputVN } from "./DateInputVN";
import { MidBreakButton } from "./MidBreakButton";
import { mergeStudyTasks, mergeSuggestions } from "@/lib/tracker/studySessions";
import { Flame, Link2, Maximize2, Pause, Pin, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export type StudySubTab = "tasks" | "grades" | "schedule" | "library" | "games" | "maps";

interface StudyHubProps {
  /** Driven by the left sidebar — the single source of navigation. */
  initialSubTab?: StudySubTab;
}

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

// Fallback when the user has not created their own subject list yet.
const COMMON_SUBJECTS = [
  "Toán học",
  "Ngữ văn",
  "Tiếng Anh",
  "Vật lí",
  "Hóa học",
  "Sinh học",
  "Lịch sử",
  "Địa lí",
  "Tin học",
  "GDCD",
  "Công nghệ",
];

const NEW_SUBJECT = "__new__";

function StudyTasks() {
  const { data, update, timer, pauseTimer } = useTracker();
  const today = dateStr();
  const tomorrow = shiftDate(today, 1);

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [minutes, setMinutes] = useState(data.settings.pomodoroMinutes || 25);
  const [remindAt, setRemindAt] = useState("");
  const [pinned, setPinned] = useState(false);
  const [examId, setExamId] = useState("");
  const [targetDate, setTargetDate] = useState(today);
  const [viewDate, setViewDate] = useState(today);
  const [mergeMode, setMergeMode] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);

  const subjectOptions = data.subjects.length ? data.subjects : COMMON_SUBJECTS;
  const upcoming = upcomingExams(data.exams, today);

  const studyOf = (d: string) =>
    sortDayTasks(data.tasks.filter((t) => t.date === d && isStudyTask(t)));
  const todayTasks = studyOf(today);
  const tomorrowTasks = studyOf(tomorrow);
  const shown = studyOf(viewDate);
  const open = shown.filter((t) => !t.completed);
  const done = shown.filter((t) => t.completed);

  const runningTask = timer ? data.tasks.find((t) => t.id === timer.taskId) : null;

  const mergeable = shown.filter((t) => t.minutes > 0);
  const suggestions = mergeSuggestions(mergeable);
  const pickedTasks = picked
    .map((id) => mergeable.find((t) => t.id === id))
    .filter((t): t is (typeof shown)[number] => !!t);
  const firstPicked = pickedTasks[0];

  const closeMerge = () => {
    setMergeMode(false);
    setPicked([]);
  };

  const togglePick = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const doMerge = (ids: string[]) => {
    const r = mergeStudyTasks(data, ids, timer?.taskId ?? null);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    const merged = r.data.tasks.find((t) => t.id === r.mergedId);
    update((d) => {
      const again = mergeStudyTasks(d, ids, timer?.taskId ?? null);
      return again.ok ? again.data : d;
    });
    toast.success(`🔗 Đã gộp ${ids.length} ca thành một`, {
      description: merged ? `${merged.title} · ${merged.minutes} phút` : undefined,
    });
    closeMerge();
  };

  const dayLabel = (d: string) =>
    d === today ? "Hôm nay" : d === tomorrow ? "Ngày mai" : formatDateVN(d);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name) {
      toast.error("Nhập tên bài cần học đã nhé!");
      return;
    }
    const subj = subject === NEW_SUBJECT ? newSubject.trim() : subject;
    update((d) => {
      let next = d;
      // Môn lẻ của KHTN / LS&ĐL không tạo môn mới trong sổ điểm (điểm nằm ở bảng tổ hợp).
      if (subj && !next.subjects.includes(subj) && !isCap2Subdiscipline(subj))
        next = addSubject(next, subj) ?? next;
      const task = makeTask(name, "pomodoro", Math.max(5, minutes), targetDate, {
        ...(subj ? { subject: subj } : {}),
        ...(pinned ? { pinned: true } : {}),
        ...(remindAt ? { remindAt } : {}),
        ...(examId ? { examId } : {}),
      });
      return { ...next, tasks: [...next.tasks, task] };
    });
    toast.success(`Đã thêm "${name}" vào ${dayLabel(targetDate).toLowerCase()}`);
    setViewDate(targetDate);
    setTitle("");
    setRemindAt("");
    setPinned(false);
    setExamId("");
    if (subject === NEW_SUBJECT) {
      setSubject(subj);
      setNewSubject("");
    }
  };

  const loadPersonal = () => {
    const r = syncTodaySlots(data);
    if (!r.added) {
      toast("Lịch riêng hôm nay đã có đủ trong danh sách 👍");
      return;
    }
    update((d) => syncTodaySlots(d).data);
    toast.success(`Đã nạp ${r.added} mục lịch riêng hôm nay 🗓️`, {
      description: "Mục học vào đây, mục sinh hoạt tự vào Việc vặt.",
    });
  };

  return (
    <div className="space-y-5">
      {runningTask && timer && (
        <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border-2 border-primary/60 bg-gradient-to-r from-primary/15 via-card to-card p-4 shadow-lg sm:flex-row">
          <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Flame className="h-5 w-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Đang tập trung{runningTask.subject ? ` · ${runningTask.subject}` : ""}
              </p>
              <h3 className="truncate text-base font-bold">{runningTask.title}</h3>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-xl border border-primary/30 bg-background/80 px-3 py-1 font-mono text-2xl font-black text-primary">
              {fmt(timer.remaining)}
            </span>
            <Button size="sm" variant="outline" onClick={pauseTimer} className="gap-1.5">
              <Pause className="h-4 w-4" /> Tạm dừng
            </Button>
            <MidBreakButton task={runningTask} className="gap-1.5" />
            <Button
              size="sm"
              variant="outline"
              onClick={requestTimerFullscreen}
              title="Toàn màn hình"
            >
              <Maximize2 className="h-4 w-4 text-primary" />
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Add form */}
        <div className="space-y-4 xl:col-span-5">
          <form onSubmit={add} className="glass space-y-3.5 p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold">
                <Plus className="h-4 w-4 text-primary" /> Thêm bài cần học
              </h3>
              <span className="text-[11px] text-muted-foreground">Ctrl+Q để thêm nhanh</span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Học vào ngày</label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { d: today, l: "Hôm nay" },
                  { d: tomorrow, l: "Ngày mai" },
                ].map((o) => (
                  <button
                    key={o.d}
                    type="button"
                    onClick={() => setTargetDate(o.d)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      targetDate === o.d
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {o.l}
                  </button>
                ))}
                <DateInputVN
                  className="w-36"
                  value={targetDate}
                  onChange={(iso) => iso && setTargetDate(iso)}
                  ariaLabel="Chọn ngày khác"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">
                Tên bài / nội dung *
              </label>
              <Input
                data-task-input="true"
                placeholder="VD: Ôn chương 3 Hóa, làm bài Toán trang 45…"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Môn học</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-popover px-2 text-sm"
                  aria-label="Môn học"
                >
                  <option value="">Chung / Tự học</option>
                  <SubjectOptions subjects={subjectOptions} prefix="📘 " />
                  <option value={NEW_SUBJECT}>➕ Môn mới…</option>
                </select>
                {subject === NEW_SUBJECT && (
                  <Input
                    autoFocus
                    placeholder="Tên môn mới"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Số phút</label>
                <Input
                  type="number"
                  min={5}
                  max={600}
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(5, Number(e.target.value) || 25))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">⏰ Giờ nhắc</label>
                <Input type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
              </div>
              {upcoming.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">Gắn kỳ thi</label>
                  <select
                    value={examId}
                    onChange={(e) => setExamId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-popover px-2 text-sm"
                  >
                    <option value="">Không gắn</option>
                    {upcoming.map((x) => (
                      <option key={x.id} value={x.id}>
                        📝 {x.name} ({examLabel(x.daysLeft)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[15, 25, 45, 60, 90].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setMinutes(v)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    minutes === v
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {v}p
                </button>
              ))}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              <Pin className="h-3.5 w-3.5 text-amber-500" />
              Ghim lặp lại mỗi ngày
            </label>

            <Button type="submit" className="w-full gap-2">
              <Plus className="h-4 w-4" /> Thêm vào {dayLabel(targetDate).toLowerCase()}
            </Button>
          </form>

          <QuickTemplatesCard />
          <TomorrowPrepCard />

          <div className="flex items-start gap-3 rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 text-xs leading-relaxed">
            <Sparkles className="h-5 w-5 shrink-0 text-blue-500" />
            <div>
              <span className="block font-bold text-blue-600 dark:text-blue-400">
                Môn lẻ & tổ hợp
              </span>
              Học Lí/Hóa/Sinh/Sử/Địa thì chọn đúng môn lẻ. Giờ học tính riêng từng môn và tự cộng
              vào KHTN / LS&ĐL ở Sổ điểm & Thống kê.
            </div>
          </div>
        </div>

        {/* Task list */}
        <section className="glass space-y-3 p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-border/80 bg-muted/30 p-1">
              {[
                {
                  d: today,
                  l: `Hôm nay (${todayTasks.filter((t) => t.completed).length}/${todayTasks.length})`,
                },
                { d: tomorrow, l: `Ngày mai (${tomorrowTasks.length})` },
              ].map((o) => (
                <button
                  key={o.d}
                  type="button"
                  onClick={() => setViewDate(o.d)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    viewDate === o.d
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {o.l}
                </button>
              ))}
              {viewDate !== today && viewDate !== tomorrow && (
                <span className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                  {formatDateVN(viewDate)} ({shown.length})
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {mergeable.length >= 2 && (
                <Button
                  size="sm"
                  variant={mergeMode ? "default" : "outline"}
                  className="gap-1 text-xs"
                  onClick={() => (mergeMode ? closeMerge() : setMergeMode(true))}
                  title="Gộp các ca học lỡ tạo riêng (VD: 2 bài Hóa) thành một ca"
                >
                  <Link2 className="h-3.5 w-3.5" /> {mergeMode ? "Xong gộp" : "Gộp ca"}
                </Button>
              )}
              {viewDate === today && !mergeMode && (
                <Button size="sm" variant="outline" className="text-xs" onClick={loadPersonal}>
                  ⚡ Nạp lịch riêng hôm nay
                </Button>
              )}
            </div>
          </div>

          {mergeMode && (
            <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Tick các ca muốn gộp. Ca tick đầu tiên được giữ lại; số phút, thời gian đã học, bước
                nhỏ và ghi chú được cộng dồn. Chỉ gộp được các ca cùng là chưa xong hoặc cùng đã
                xong.
              </p>
              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((g) => (
                    <button
                      key={g.ids.join()}
                      type="button"
                      onClick={() => setPicked(g.ids)}
                      className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/25"
                    >
                      ✨ {g.ids.length} ca {g.subject}
                    </button>
                  ))}
                </div>
              )}
              <ul className="space-y-1.5">
                {mergeable.map((t) => {
                  const on = picked.includes(t.id);
                  const isRunning = timer?.taskId === t.id;
                  const blocked =
                    !on && (isRunning || (!!firstPicked && firstPicked.completed !== t.completed));
                  const order = picked.indexOf(t.id);
                  return (
                    <li key={t.id}>
                      <label
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${
                          on ? "border-primary bg-primary/10" : "border-border bg-card"
                        } ${blocked ? "cursor-not-allowed opacity-45" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={blocked}
                          onChange={() => togglePick(t.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {t.completed ? "✓ " : ""}
                            {t.title}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {t.subject ?? "Chung"} · {t.minutes}p
                            {isRunning ? " · đang chạy, tạm dừng để gộp" : ""}
                          </span>
                        </span>
                        {order === 0 && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                            Giữ
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {pickedTasks.length >= 2
                    ? `→ 1 ca ${pickedTasks.reduce((n, t) => n + t.minutes, 0)} phút`
                    : "Chọn ít nhất 2 ca"}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={closeMerge}>
                    Hủy
                  </Button>
                  <Button
                    size="sm"
                    disabled={pickedTasks.length < 2}
                    onClick={() => doMerge(pickedTasks.map((t) => t.id))}
                    className="gap-1"
                  >
                    <Link2 className="h-3.5 w-3.5" /> Gộp {pickedTasks.length || ""} ca
                  </Button>
                </div>
              </div>
            </div>
          )}

          <ul className={`space-y-2 ${mergeMode ? "hidden" : ""}`}>
            {open.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
            {!shown.length && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {dayLabel(viewDate)} chưa có bài học nào. Thêm ở khung bên cạnh nhé.
              </p>
            )}
          </ul>
          {done.length > 0 && !mergeMode && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                ✓ Đã xong ({done.length})
              </p>
              <ul className="space-y-2">
                {done.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export const StudyHub: React.FC<StudyHubProps> = ({ initialSubTab = "tasks" }) => {
  const activeSubTab = initialSubTab;
  return (
    <div className="space-y-6">
      {activeSubTab === "tasks" && <StudyTasks />}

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
          <PersonalScheduleCard />
          <div className="grid gap-5 grid-cols-1 xl:grid-cols-2">
            <div className="space-y-5">
              <ExamCard />
              <SpecialDaysCard />
            </div>
            <div className="space-y-5">
              <ExtraScheduleCard />
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 4: Library, Flashcards & Mindmaps */}
      {activeSubTab === "library" && <StudyTab section="learn" />}
      {activeSubTab === "games" && <StudyTab section="games" />}
      {activeSubTab === "maps" && <StudyTab section="maps" />}
    </div>
  );
};
