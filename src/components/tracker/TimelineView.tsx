import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Wand2, X, FastForward, GripVertical, Ban } from "lucide-react";
import {
  autoSchedule,
  busyBlocks,
  clearWindow,
  dropMinute,
  findClash,
  fmtHM,
  moveTaskTo,
  orderBy,
  parseHM,
  schedulableTasks,
  shiftTask,
  taskWindow,
  withWindow,
  type AutoScheduleResult,
  type OrderMode,
} from "@/lib/tracker/autoSchedule";
import { fixedBlocksFor } from "@/lib/tracker/fixedBlocks";
import { startPointerDrag } from "@/lib/tracker/pointerDrag";
import { FixedBlocksPanel } from "./FixedBlocksPanel";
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
  const fixedToday = fixedBlocksFor(data.fixedBlocks, dayIndex, today);
  const [fixedOpen, setFixedOpen] = useState(false);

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
  const [orderMode, setOrderMode] = useState<OrderMode>("priority");
  const [manualIds, setManualIds] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  const openPlanner = () => {
    setFromStr(fmtHM(Math.max(6 * 60, nextFive)));
    setPlanOpen((o) => !o);
  };

  const plan = useMemo((): {
    result: AutoScheduleResult;
    pool: Task[];
    ordered: Task[];
  } | null => {
    if (!planOpen) return null;
    const pool = schedulableTasks(data.tasks, today, reshuffle);
    const busy = busyBlocks(data, today, dayIndex, new Set(pool.map((t) => t.id)));
    const from = parseHM(fromStr) ?? nextFive;
    const until = parseHM(untilStr) ?? 22 * 60 + 30;
    let ordered: Task[];
    if (orderMode === "manual") {
      const byId = new Map(pool.map((t) => [t.id, t]));
      const kept = manualIds.map((id) => byId.get(id)).filter((t): t is Task => !!t);
      const rest = orderBy(
        pool.filter((t) => !manualIds.includes(t.id)),
        "priority",
      );
      ordered = [...kept, ...rest];
    } else {
      ordered = orderBy(pool, orderMode);
    }
    const included = ordered.filter((t) => !excluded.has(t.id));
    return {
      result: autoSchedule(included, busy, { from, until, breakMin, keepOrder: true }),
      pool,
      ordered,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    planOpen,
    data,
    today,
    dayIndex,
    reshuffle,
    fromStr,
    untilStr,
    breakMin,
    orderMode,
    manualIds,
    excluded,
  ]);

  // Tự sắp thứ tự: mọi thao tác đổi chỗ chuyển sang chế độ "Tự sắp".
  const reorder = (from: number, to: number) => {
    if (!plan || from === to || to < 0 || to >= plan.ordered.length) return;
    const ids = plan.ordered.map((t) => t.id);
    const [moved] = ids.splice(from, 1);
    if (moved === undefined) return;
    ids.splice(to, 0, moved);
    setManualIds(ids);
    setOrderMode("manual");
  };
  const toggleExcluded = (id: string) =>
    setExcluded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const [orderDrag, setOrderDrag] = useState<{ from: number; over: number } | null>(null);
  const beginOrderDrag = (e: React.PointerEvent, idx: number) => {
    e.preventDefault();
    let over = idx;
    startPointerDrag(e, {
      threshold: 3,
      onStart: () => setOrderDrag({ from: idx, over: idx }),
      onMove: (x, y) => {
        const el = document.elementFromPoint(x, y)?.closest("[data-order-idx]");
        if (el) over = Number(el.getAttribute("data-order-idx"));
        setOrderDrag({ from: idx, over });
      },
      onEnd: (_x, _y, moved) => {
        setOrderDrag(null);
        if (moved) reorder(idx, over);
      },
    });
  };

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

  // ── Kéo thả việc giữa các khung giờ ──
  const [drag, setDrag] = useState<{
    taskId: string;
    x: number;
    y: number;
    target: number | "unschedule" | null;
  } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;

  const targetAt = (x: number, y: number): number | "unschedule" | null => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    if (el.closest("[data-drop-unschedule]")) return "unschedule";
    const row = el.closest("[data-hour]");
    if (!row) return null;
    const hour = Number(row.getAttribute("data-hour"));
    const r = row.getBoundingClientRect();
    return dropMinute(hour, (y - r.top) / Math.max(1, r.height), 15);
  };

  const dropWindow = (t: Task, start: number) => {
    const w = taskWindow(t);
    const len = w ? w.end - w.start : Math.max(5, t.minutes || 30);
    return { start, end: start + len };
  };

  const dropTask = (id: string, target: number | "unschedule") => {
    const t = data.tasks.find((x) => x.id === id);
    if (!t) return;
    if (target === "unschedule") {
      if (taskWindow(t)) unschedule(id);
      return;
    }
    const { start, end } = dropWindow(t, target);
    // Thả tay = giờ người dùng chốt → bỏ dấu 🪄 để "xếp lại" không dời nó đi.
    const next = withWindow(t, start, end, false);
    update((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? next : x)) }));
    const busy = busyBlocks(data, today, dayIndex, new Set([id]));
    const clash = findClash(busy, start, end, id);
    if (!clash) {
      toast.success(`Đã dời "${t.title}" sang ${fmtHM(start)}`, { id: "tl-drop" });
      return;
    }
    // Gợi ý chỗ trống gần nhất phía sau.
    const free = autoSchedule([{ ...t, minutes: end - start }], busy, {
      from: start,
      until: 23 * 60 + 59,
      breakMin: 0,
      keepOrder: true,
    }).placed[0];
    toast.warning(`⚠️ ${fmtHM(start)} trùng với "${clash.label}"`, {
      id: "tl-drop",
      ...(free
        ? {
            action: {
              label: `Né sang ${fmtHM(free.start)}`,
              onClick: () =>
                update((d) => ({
                  ...d,
                  tasks: d.tasks.map((x) =>
                    x.id === id ? withWindow(x, free.start, free.end, false) : x,
                  ),
                })),
            },
          }
        : {}),
    });
  };

  const beginTaskDrag = (e: React.PointerEvent, id: string, onClick?: () => void) => {
    if (e.pointerType === "mouse") e.preventDefault();
    startPointerDrag(e, {
      onStart: () => setDrag({ taskId: id, x: e.clientX, y: e.clientY, target: null }),
      onMove: (x, y) => setDrag({ taskId: id, x, y, target: targetAt(x, y) }),
      onEnd: (_x, _y, moved) => {
        const last = dragRef.current;
        setDrag(null);
        if (!moved) {
          onClick?.();
          return;
        }
        if (last && last.target !== null) dropTask(id, last.target);
      },
    });
  };

  const dragTask = drag ? data.tasks.find((t) => t.id === drag.taskId) : undefined;
  const dragPreview = (() => {
    if (!drag || !dragTask || typeof drag.target !== "number") return null;
    const w = dropWindow(dragTask, drag.target);
    const clash = findClash(
      busyBlocks(data, today, dayIndex, new Set([dragTask.id])),
      w.start,
      w.end,
      dragTask.id,
    );
    return { ...w, clash };
  })();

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
            variant={fixedOpen ? "secondary" : "outline"}
            onClick={() => setFixedOpen((o) => !o)}
            className="h-8 gap-1.5"
            title="Khung giờ cố định hằng ngày: ăn, tắm, ngủ trưa…"
          >
            <Ban className="h-3.5 w-3.5" /> Khung cố định
            {(data.fixedBlocks?.length ?? 0) > 0 && (
              <span className="rounded-full bg-muted px-1.5 text-[10px]">
                {data.fixedBlocks?.length}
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

      {fixedOpen && <FixedBlocksPanel today={today} onClose={() => setFixedOpen(false)} />}

      {planOpen && plan && (
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">🪄 Tự xếp lịch hôm nay</h3>
              <p className="text-xs text-muted-foreground">
                Xếp việc chưa có giờ vào chỗ trống, né giờ học trường, lịch riêng, khung cố định và
                việc đã có giờ. Chọn cách sắp, hoặc kéo ⠿ / bấm ▲▼ để tự quyết việc nào trước.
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

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-muted-foreground">Thứ tự:</span>
            {(
              [
                ["priority", "⚑ Theo ưu tiên"],
                ["short", "⚡ Ngắn trước"],
                ["long", "🏔️ Dài trước"],
                ["manual", "✋ Tự sắp"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  if (m === "manual") setManualIds(plan.ordered.map((t) => t.id));
                  setOrderMode(m);
                }}
                className={`rounded-full px-2.5 py-1 font-semibold ${
                  orderMode === m
                    ? "bg-primary text-primary-foreground"
                    : "bg-background border border-border hover:border-primary"
                }`}
              >
                {label}
              </button>
            ))}
            {fixedToday.length === 0 && (
              <button
                type="button"
                onClick={() => setFixedOpen(true)}
                className="ml-auto text-primary hover:underline"
              >
                ⛔ Thêm giờ ăn, tắm để né
              </button>
            )}
          </div>

          {plan.pool.length === 0 ? (
            <p className="rounded-lg bg-background/70 p-3 text-xs text-muted-foreground">
              Không có việc nào cần xếp: mọi việc hôm nay đều đã có giờ hoặc không cần bấm giờ. 🎉
            </p>
          ) : (
            <div className="space-y-1.5">
              {plan.ordered.map((t, idx) => {
                const p = plan.result.placed.find((x) => x.taskId === t.id);
                const off = excluded.has(t.id);
                const isOver = orderDrag && orderDrag.over === idx && orderDrag.from !== idx;
                const isDragging = orderDrag?.from === idx;
                return (
                  <div
                    key={t.id}
                    data-order-idx={idx}
                    className={`flex items-center gap-2 rounded-lg border px-1.5 py-1.5 text-xs transition ${
                      isOver ? "border-primary border-dashed bg-primary/10" : "border-border/60"
                    } ${isDragging ? "opacity-40" : "bg-background/80"} ${off ? "opacity-50" : ""}`}
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => beginOrderDrag(e, idx)}
                      className="flex h-6 w-5 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
                      title="Kéo để đổi thứ tự"
                      aria-label="Kéo để đổi thứ tự"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-4 text-center font-bold text-muted-foreground">
                      {idx + 1}
                    </span>
                    <input
                      type="checkbox"
                      checked={!off}
                      onChange={() => toggleExcluded(t.id)}
                      title="Bỏ chọn để không xếp việc này"
                      className="h-3.5 w-3.5"
                    />
                    <span className="font-mono font-semibold text-primary w-[86px] shrink-0">
                      {off ? "bỏ qua" : p ? `${fmtHM(p.start)}–${fmtHM(p.end)}` : "không đủ chỗ"}
                    </span>
                    <span className={`flex-1 truncate ${off ? "line-through" : ""}`}>
                      {t.title}
                    </span>
                    {t.priority && (
                      <span className={`font-bold ${PRIORITY_META[t.priority].flagColor}`}>
                        {PRIORITY_META[t.priority].short}
                      </span>
                    )}
                    <span className="text-muted-foreground">{Math.max(5, t.minutes)}p</span>
                    <button
                      type="button"
                      onClick={() => reorder(idx, idx - 1)}
                      disabled={idx === 0}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted disabled:opacity-30"
                      aria-label="Lên trước"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => reorder(idx, idx + 1)}
                      disabled={idx === plan.ordered.length - 1}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-muted disabled:opacity-30"
                      aria-label="Xuống sau"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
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

      {((!planOpen && untimed.length > 0) || drag) && (
        <div
          data-drop-unschedule
          className={`sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-dashed px-3 py-2 text-xs transition ${
            drag?.target === "unschedule"
              ? "border-destructive bg-destructive/10"
              : "border-border bg-card/90 backdrop-blur"
          }`}
        >
          <span className="font-semibold text-muted-foreground">
            {drag ? "Thả vào đây để bỏ giờ ·" : "Chưa có giờ — kéo vào khung giờ:"} (
            {untimed.length})
          </span>
          {untimed.slice(0, 6).map((t) => (
            <button
              key={t.id}
              type="button"
              onPointerDown={(e) => beginTaskDrag(e, t.id, () => onSelectTask(t.id))}
              className={`flex touch-none cursor-grab items-center gap-1 rounded-full bg-muted px-2 py-0.5 hover:bg-muted/70 active:cursor-grabbing ${
                drag?.taskId === t.id ? "opacity-40" : ""
              }`}
              title="Kéo vào timeline, hoặc bấm để mở"
            >
              <GripVertical className="h-3 w-3 opacity-50" />
              {t.title} · {t.minutes}p
            </button>
          ))}
          {untimed.length > 6 && (
            <span className="text-muted-foreground">+{untimed.length - 6}</span>
          )}
          {!drag && untimed.length > 0 && (
            <button
              type="button"
              onClick={openPlanner}
              className="ml-auto font-semibold text-primary hover:underline"
            >
              🪄 Xếp giúp
            </button>
          )}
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
            const matchingFixed = fixedToday.filter(
              (f) => parseInt(f.start.split(":")[0] ?? "", 10) === hour,
            );
            const dropHere =
              dragPreview &&
              typeof drag?.target === "number" &&
              Math.floor(drag.target / 60) === hour;

            const matchingTasks = todayTasks
              .filter((t) => {
                const w = taskWindow(t);
                return w !== null && Math.floor(w.start / 60) === hour;
              })
              .sort((a, b) => (taskWindow(a)?.start ?? 0) - (taskWindow(b)?.start ?? 0));

            return (
              <div
                key={hour}
                data-hour={hour}
                className={`group flex items-start gap-4 pt-3 transition ${
                  isCurrentHour ? "bg-primary/5 rounded-xl px-2.5 py-2 -mx-2" : ""
                } ${dropHere ? "rounded-xl bg-primary/10 ring-2 ring-primary/50 px-2.5 -mx-2" : ""}`}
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

                  {/* Drop preview */}
                  {dropHere && dragPreview && (
                    <div
                      className={`rounded-lg border-2 border-dashed px-2.5 py-1 text-xs font-semibold ${
                        dragPreview.clash
                          ? "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-primary bg-primary/10 text-primary"
                      }`}
                    >
                      Thả vào {fmtHM(dragPreview.start)}–{fmtHM(dragPreview.end)}
                      {dragPreview.clash && ` · trùng "${dragPreview.clash.label}"`}
                    </div>
                  )}

                  {/* Fixed daily blocks */}
                  {matchingFixed.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/60 px-2.5 py-1 text-xs text-muted-foreground"
                    >
                      <span>
                        {f.emoji} <span className="font-semibold">{f.title}</span>
                      </span>
                      <span className="ml-auto font-mono opacity-80">
                        {f.start}–{f.end}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          update((d) => ({
                            ...d,
                            fixedBlocks: (d.fixedBlocks ?? []).map((b) =>
                              b.id === f.id ? { ...b, skipDate: today } : b,
                            ),
                          }))
                        }
                        className="rounded px-1 text-[10px] hover:bg-background hover:text-foreground"
                        title="Hôm nay không có khung này"
                      >
                        tắt hôm nay
                      </button>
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
                        } ${t.completed ? "opacity-50" : ""} ${
                          drag?.taskId === t.id ? "opacity-40" : ""
                        }`}
                      >
                        {!t.completed && !t.fromSlotId && (
                          <span
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              beginTaskDrag(e, t.id);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="-ml-1 flex h-6 w-4 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
                            title="Kéo sang khung giờ khác"
                          >
                            <GripVertical className="h-3.5 w-3.5" />
                          </span>
                        )}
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
                    matchingFixed.length === 0 &&
                    matchingTasks.length === 0 &&
                    !dropHere && (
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

      {drag && dragTask && (
        <div
          className="pointer-events-none fixed z-[100] max-w-[240px] -translate-y-1/2 rounded-lg border border-primary bg-background/95 px-2.5 py-1.5 text-xs font-semibold shadow-xl"
          style={{ left: drag.x + 14, top: drag.y }}
        >
          <div className="truncate">{dragTask.title}</div>
          <div className="font-mono text-[10px] text-muted-foreground">
            {drag.target === "unschedule"
              ? "→ bỏ giờ"
              : dragPreview
                ? `→ ${fmtHM(dragPreview.start)}–${fmtHM(dragPreview.end)}`
                : "kéo vào một khung giờ"}
          </div>
        </div>
      )}
    </div>
  );
}
