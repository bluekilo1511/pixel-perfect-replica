import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Wand2, X, FastForward } from "lucide-react";
import {
  autoSchedule,
  busyBlocks,
  clearWindow,
  findClash,
  fmtHM,
  moveTaskTo,
  parseHM,
  schedulableTasks,
  shiftTask,
  taskWindow,
  withWindow,
  type AutoScheduleResult,
} from "@/lib/tracker/autoSchedule";
import type { Task } from "@/lib/tracker/model";
import { useTracker } from "@/lib/tracker/store";
import { dateStr, makeTask, PRIORITY_META } from "@/lib/tracker/model";
import { slotSubject } from "@/lib/tracker/tkb";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface Props {
  onSelectTask: (id: string) => void;
  selectedTaskId: string | null;
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 to 23:00

export function TimelineView({ onSelectTask, selectedTaskId }: Props) {
  const { data, update, finish } = useTracker();
  const today = dateStr();
  const now = new Date();
  const dayIndex = now.getDay(); // 0 = CN, 1 = T2, ...

  const [currentMinutes, setCurrentMinutes] = useState(now.getHours() * 60 + now.getMinutes());

  useEffect(() => {
    const timer = setInterval(() => {
      const n = new Date();
      setCurrentMinutes(n.getHours() * 60 + n.getMinutes());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // 1. School slots today
  const schoolDay = data.timetable.days[dayIndex];
  const schoolSlots = (schoolDay?.slots ?? []).filter((s) => slotSubject(data, s) ?? s.title);

  // 2. Personal schedule slots today
  const personalDay = data.personal.days[dayIndex];
  const personalSlots = personalDay?.slots ?? [];

  // 3. Today's tasks
  const todayTasks = data.tasks.filter((t) => t.date === today);
  const untimed = todayTasks.filter((t) => !t.completed && t.minutes > 0 && !taskWindow(t));

  // ── Auto-schedule panel state ──
  const nextFive = Math.ceil((currentMinutes + 1) / 5) * 5;
  const [planOpen, setPlanOpen] = useState(false);
  const [fromStr, setFromStr] = useState(fmtHM(Math.max(6 * 60, nextFive)));
  const [untilStr, setUntilStr] = useState("22:30");
  const [breakMin, setBreakMin] = useState(5);
  const [reshuffle, setReshuffle] = useState(true);
  const [stepMin, setStepMin] = useState(15);

  const openPlanner = () => {
    setFromStr(fmtHM(Math.max(6 * 60, nextFive)));
    setPlanOpen((o) => !o);
  };

  const plan = useMemo((): { result: AutoScheduleResult; pool: Task[] } | null => {
    if (!planOpen) return null;
    const pool = schedulableTasks(data.tasks, today, reshuffle);
    const busy = busyBlocks(data, today, dayIndex, new Set(pool.map((t) => t.id)));
    const from = parseHM(fromStr) ?? nextFive;
    const until = parseHM(untilStr) ?? 22 * 60 + 30;
    return { result: autoSchedule(pool, busy, { from, until, breakMin }), pool };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planOpen, data, today, dayIndex, reshuffle, fromStr, untilStr, breakMin]);

  const applyPlan = () => {
    if (!plan || plan.result.placed.length === 0) return;
    const byId = new Map(plan.result.placed.map((p) => [p.taskId, p]));
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => {
        const p = byId.get(t.id);
        return p ? withWindow(t, p.start, p.end, true) : t;
      }),
    }));
    setPlanOpen(false);
    toast.success(
      `🪄 Đã xếp ${plan.result.placed.length} việc vào timeline` +
        (plan.result.unplaced.length ? ` · ${plan.result.unplaced.length} việc không đủ chỗ` : ""),
    );
  };

  const titleOf = (id: string) => data.tasks.find((t) => t.id === id)?.title ?? "?";

  // ── Manual adjustments ──
  const warnClash = (t: Task) => {
    const w = taskWindow(t);
    if (!w) return;
    const clash = findClash(busyBlocks(data, today, dayIndex), w.start, w.end, t.id);
    if (clash) toast.warning(`⚠️ ${fmtHM(w.start)} trùng với "${clash.label}"`, { id: "tl-clash" });
  };

  const patchTask = (id: string, fn: (t: Task) => Task | null) => {
    const cur = data.tasks.find((t) => t.id === id);
    if (!cur) return;
    const next = fn(cur);
    if (!next) return;
    update((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? next : t)) }));
    warnClash(next);
  };

  const shift = (id: string, delta: number) => patchTask(id, (t) => shiftTask(t, delta));
  const moveTo = (id: string, hhmm: string) => {
    const m = parseHM(hhmm);
    if (m === null) return;
    patchTask(id, (t) => moveTaskTo(t, m));
  };
  const unschedule = (id: string) => {
    patchTask(id, (t) => clearWindow(t));
    toast("Đã bỏ giờ — việc quay lại danh sách chưa xếp", { id: "tl-clear" });
  };

  // Running late: push every unfinished, not-yet-started timed task forward.
  const pushRemaining = () => {
    const ids = todayTasks
      .filter((t) => !t.completed && !t.fromSlotId)
      .filter((t) => {
        const w = taskWindow(t);
        return w !== null && w.start >= currentMinutes - 5;
      })
      .map((t) => t.id);
    if (ids.length === 0) {
      toast("Không còn việc nào phía sau để dời");
      return;
    }
    const set = new Set(ids);
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (set.has(t.id) ? (shiftTask(t, stepMin) ?? t) : t)),
    }));
    toast.success(`⏩ Đã dời ${ids.length} việc thêm ${stepMin} phút`);
  };

  const handleCreateAtHour = (hour: number) => {
    const timeStr = `${String(hour).padStart(2, "0")}:00`;
    const title = window.prompt(`Thêm nhiệm vụ lúc ${timeStr}:`);
    if (!title || !title.trim()) return;

    update((d) => ({
      ...d,
      tasks: [
        ...d.tasks,
        makeTask(title.trim(), "custom", 30, today, {
          timeRange: `${timeStr} - ${String(hour).padStart(2, "0")}:30`,
          remindAt: timeStr,
        }),
      ],
    }));
    toast.success(`Đã xếp lịch lúc ${timeStr}`);
  };

  return (
    <div className="space-y-4">
      {/* Intro Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card/60 p-3.5 backdrop-blur-sm">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <span>⏳ Timeline 24h & Khung giờ học (Time-blocking)</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Theo dõi dòng chảy thời gian thực từ 06:00 đến 23:00, kết hợp thời khóa biểu trường,
            lịch cá nhân và nhiệm vụ đã xếp giờ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Button size="sm" onClick={openPlanner} className="h-8 gap-1.5">
            <Wand2 className="h-3.5 w-3.5" /> Tự xếp lịch
            {untimed.length > 0 && (
              <span className="rounded-full bg-primary-foreground/20 px-1.5 text-[10px]">
                {untimed.length}
              </span>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={pushRemaining}
            className="h-8 gap-1.5"
            title="Đang trễ? Dời các việc chưa tới giờ ra sau"
          >
            <FastForward className="h-3.5 w-3.5" /> Dời +{stepMin}p
          </Button>
          <select
            value={stepMin}
            onChange={(e) => setStepMin(Number(e.target.value))}
            className="h-8 rounded-md border border-border bg-background px-1.5 text-xs"
            title="Bước chỉnh lên/xuống"
          >
            {[5, 10, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                bước {m}p
              </option>
            ))}
          </select>
          <span className="flex items-center gap-1 font-semibold text-primary">
            <span className="inline-block h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            Hiện tại: {String(Math.floor(currentMinutes / 60)).padStart(2, "0")}:
            {String(currentMinutes % 60).padStart(2, "0")}
          </span>
        </div>
      </div>

      {planOpen && plan && (
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">🪄 Tự xếp lịch hôm nay</h3>
              <p className="text-xs text-muted-foreground">
                Xếp việc chưa có giờ vào chỗ trống, né giờ học trường, lịch riêng và việc đã có giờ.
                Ưu tiên P1 → P4, việc ôn thi lên trước.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPlanOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-3 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Bắt đầu từ</span>
              <input
                type="time"
                value={fromStr}
                onChange={(e) => setFromStr(e.target.value)}
                className="h-8 rounded-md border border-border bg-background px-2"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Xong trước</span>
              <input
                type="time"
                value={untilStr}
                onChange={(e) => setUntilStr(e.target.value)}
                className="h-8 rounded-md border border-border bg-background px-2"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground">Nghỉ giữa các việc</span>
              <select
                value={breakMin}
                onChange={(e) => setBreakMin(Number(e.target.value))}
                className="h-8 rounded-md border border-border bg-background px-2"
              >
                {[0, 5, 10, 15].map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? "Không nghỉ" : `${m} phút`}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 h-8">
              <input
                type="checkbox"
                checked={reshuffle}
                onChange={(e) => setReshuffle(e.target.checked)}
              />
              <span>Xếp lại cả việc đã tự xếp trước đó</span>
            </label>
          </div>

          {plan.pool.length === 0 ? (
            <p className="rounded-lg bg-background/70 p-3 text-xs text-muted-foreground">
              Không có việc nào cần xếp: mọi việc hôm nay đều đã có giờ hoặc không cần bấm giờ. 🎉
            </p>
          ) : (
            <div className="space-y-1.5">
              {plan.result.placed.map((p) => (
                <div
                  key={p.taskId}
                  className="flex items-center gap-2 rounded-lg border border-border/60 bg-background/80 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-mono font-semibold text-primary w-[92px] shrink-0">
                    {fmtHM(p.start)}–{fmtHM(p.end)}
                  </span>
                  <span className="flex-1 truncate">{titleOf(p.taskId)}</span>
                  <span className="text-muted-foreground">{p.end - p.start}p</span>
                </div>
              ))}
              {plan.result.unplaced.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                  Không đủ chỗ trước {untilStr}: {plan.result.unplaced.map(titleOf).join(", ")}. Thử
                  lùi giờ “Xong trước” hoặc bớt nghỉ.
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setPlanOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" onClick={applyPlan} disabled={plan.result.placed.length === 0}>
              Áp dụng {plan.result.placed.length > 0 ? `(${plan.result.placed.length})` : ""}
            </Button>
          </div>
        </div>
      )}

      {!planOpen && untimed.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border bg-card/40 px-3 py-2 text-xs">
          <span className="font-semibold text-muted-foreground">
            Chưa có giờ ({untimed.length}):
          </span>
          {untimed.slice(0, 6).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTask(t.id)}
              className="rounded-full bg-muted px-2 py-0.5 hover:bg-muted/70"
            >
              {t.title} · {t.minutes}p
            </button>
          ))}
          {untimed.length > 6 && (
            <span className="text-muted-foreground">+{untimed.length - 6}</span>
          )}
          <button
            type="button"
            onClick={openPlanner}
            className="ml-auto font-semibold text-primary hover:underline"
          >
            🪄 Xếp giúp
          </button>
        </div>
      )}

      {/* Hourly Timeline Container */}
      <div className="relative rounded-2xl border border-border/80 bg-card/40 p-4 backdrop-blur-sm">
        {/* Hourly Rows */}
        <div className="space-y-4 divide-y divide-border/40">
          {HOURS.map((hour) => {
            const hourLabel = `${String(hour).padStart(2, "0")}:00`;
            const isCurrentHour = Math.floor(currentMinutes / 60) === hour;

            // Find matching school slots whose time starts with this hour
            const matchingSchool = schoolSlots.filter((s) => {
              if (!s.start) return false;
              const h = parseInt(s.start.split(":")[0] ?? "", 10);
              return h === hour;
            });

            // Find matching personal slots
            const matchingPersonal = personalSlots.filter((s) => {
              if (!s.start) return false;
              const h = parseInt(s.start.split(":")[0] ?? "", 10);
              return h === hour;
            });

            // Find matching tasks
            const matchingTasks = todayTasks
              .filter((t) => {
                const w = taskWindow(t);
                return w !== null && Math.floor(w.start / 60) === hour;
              })
              .sort((a, b) => (taskWindow(a)?.start ?? 0) - (taskWindow(b)?.start ?? 0));

            return (
              <div
                key={hour}
                className={`group flex items-start gap-4 pt-3 transition ${
                  isCurrentHour ? "bg-primary/5 rounded-xl px-2.5 py-2 -mx-2" : ""
                }`}
              >
                {/* Time Column */}
                <div className="w-14 shrink-0 text-right">
                  <span
                    className={`font-mono text-xs font-semibold ${
                      isCurrentHour ? "text-primary font-bold" : "text-muted-foreground"
                    }`}
                  >
                    {hourLabel}
                  </span>
                </div>

                {/* Content Column */}
                <div className="flex-1 min-h-[44px] space-y-1.5">
                  {/* School slots */}
                  {matchingSchool.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs text-primary font-medium"
                    >
                      <span>🏫 {s.session === "afternoon" ? "Chiều" : "Sáng"}:</span>
                      <span className="font-bold">{slotSubject(data, s) ?? s.title}</span>
                      {s.teacher && <span className="opacity-75">· {s.teacher}</span>}
                      <span className="ml-auto opacity-75">
                        {s.start}–{s.end}
                      </span>
                    </div>
                  ))}

                  {/* Personal slots */}
                  {matchingPersonal.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-500 font-medium"
                    >
                      <span>📅 Lịch:</span>
                      <span className="font-bold">{s.title}</span>
                      <span className="ml-auto opacity-75">
                        {s.start}–{s.end}
                      </span>
                    </div>
                  ))}

                  {/* Tasks */}
                  {matchingTasks.map((t) => {
                    const isSelected = selectedTaskId === t.id;
                    return (
                      <div
                        key={t.id}
                        onClick={() => onSelectTask(t.id)}
                        className={`flex items-center gap-2 rounded-lg border p-2 text-xs transition cursor-pointer ${
                          isSelected
                            ? "border-primary bg-primary/15 font-semibold"
                            : "border-border/60 bg-background/80 hover:bg-background"
                        } ${t.completed ? "opacity-50" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={t.completed}
                          onChange={(e) => {
                            e.stopPropagation();
                            if (!t.completed) finish(t.id);
                          }}
                          className="h-3.5 w-3.5 rounded border-border text-primary cursor-pointer"
                        />
                        <span className={`flex-1 truncate ${t.completed ? "line-through" : ""}`}>
                          {t.title}
                        </span>
                        {t.priority && (
                          <span className={`font-bold ${PRIORITY_META[t.priority].flagColor}`}>
                            {PRIORITY_META[t.priority].short}
                          </span>
                        )}
                        {t.autoScheduled === true && !t.completed && (
                          <span title="Tự xếp" className="text-[10px]">
                            🪄
                          </span>
                        )}
                        {t.completed || t.fromSlotId ? (
                          t.timeRange && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {t.timeRange}
                            </span>
                          )
                        ) : (
                          <div
                            className="flex items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="time"
                              value={fmtHM(taskWindow(t)?.start ?? hour * 60)}
                              onChange={(e) => moveTo(t.id, e.target.value)}
                              className="h-6 w-[78px] rounded border border-border bg-background px-1 font-mono text-[10px]"
                              title="Đổi giờ bắt đầu"
                            />
                            <span className="hidden sm:inline font-mono text-[10px] text-muted-foreground">
                              –{fmtHM(taskWindow(t)?.end ?? hour * 60)}
                            </span>
                            <button
                              type="button"
                              onClick={() => shift(t.id, -stepMin)}
                              title={`Lên sớm ${stepMin} phút`}
                              className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted"
                            >
                              <ChevronUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => shift(t.id, stepMin)}
                              title={`Xuống muộn ${stepMin} phút`}
                              className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted"
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => unschedule(t.id)}
                              title="Bỏ giờ"
                              className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Empty Slot prompt button */}
                  {matchingSchool.length === 0 &&
                    matchingPersonal.length === 0 &&
                    matchingTasks.length === 0 && (
                      <button
                        type="button"
                        onClick={() => handleCreateAtHour(hour)}
                        className="w-full text-left text-[11px] text-muted-foreground/50 hover:text-primary py-1 transition flex items-center gap-1"
                      >
                        <span className="opacity-0 group-hover:opacity-100 transition">
                          + Xếp lịch lúc {hourLabel}
                        </span>
                      </button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
