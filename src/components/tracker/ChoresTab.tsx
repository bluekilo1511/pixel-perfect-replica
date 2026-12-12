import React, { useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import {
  makeTask,
  dateStr,
  isChoreTask,
  sortDayTasks,
  type PriorityLevel,
} from "@/lib/tracker/model";
import { shiftDate } from "@/lib/tracker/gamify";
import { formatDateVN } from "@/lib/tracker/exams";
import { TaskRow } from "./TodayPanel";
import { DateInputVN } from "./DateInputVN";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sparkles, Plus, Pin, Coffee } from "lucide-react";
import { toast } from "sonner";

// minutes = 0 → chỉ cần tick xong, không bấm giờ.
const CHORE_PRESETS = [
  { title: "Uống 1 cốc nước", minutes: 0 },
  { title: "Đổ rác", minutes: 0 },
  { title: "Tưới cây", minutes: 0 },
  { title: "Soạn sách vở cho ngày mai", minutes: 0 },
  { title: "Dọn dẹp bàn học", minutes: 5 },
  { title: "Gấp chăn & quét phòng", minutes: 10 },
  { title: "Rửa chén", minutes: 15 },
  { title: "Tắm & vệ sinh cá nhân", minutes: 20 },
];

/**
 * Việc vặt = every task that is not a study task (see isChoreTask). It reads the
 * same `data.tasks` as Học tập, Ctrl+Q and the overview, and renders rows with
 * the shared TaskRow, so timer / complete / edit / pin behave identically.
 */
export const ChoresTab: React.FC = () => {
  const { data, update } = useTracker();
  const today = dateStr();
  const tomorrow = shiftDate(today, 1);

  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(10);
  // Phần lớn việc vặt chỉ cần tick xong → mặc định không bấm giờ.
  const [timed, setTimed] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [priority, setPriority] = useState<PriorityLevel>("p2");
  const [remindAt, setRemindAt] = useState("");
  const [targetDate, setTargetDate] = useState(today);
  const [viewDate, setViewDate] = useState(today);

  const choresOf = (d: string) =>
    sortDayTasks(data.tasks.filter((t) => t.date === d && isChoreTask(t)));
  const todayChores = choresOf(today);
  const tomorrowChores = choresOf(tomorrow);
  const shown = choresOf(viewDate);
  const open = shown.filter((t) => !t.completed);
  const done = shown.filter((t) => t.completed);
  const dayLabel = (d: string) =>
    d === today ? "Hôm nay" : d === tomorrow ? "Ngày mai" : formatDateVN(d);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name) {
      toast.error("Nhập tên việc cần làm đã nhé!");
      return;
    }
    const task = makeTask(name, "custom", timed ? Math.max(1, minutes) : 0, targetDate, {
      ...(pinned ? { pinned: true } : {}),
      ...(remindAt ? { remindAt } : {}),
      priority,
      chore: true,
      emoji: "🧹",
    });
    update((d) => ({ ...d, tasks: [...d.tasks, task] }));
    toast.success(`Đã thêm "${name}" vào ${dayLabel(targetDate).toLowerCase()}`);
    setViewDate(targetDate);
    setTitle("");
    setRemindAt("");
    setPinned(false);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-5">
          <form onSubmit={add} className="glass space-y-3.5 p-5">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <Plus className="h-4 w-4 text-primary" /> Thêm việc vặt
            </h3>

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

            <Input
              placeholder="VD: Rửa bát, tưới cây, mua đồ…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <div className="flex items-center gap-1 rounded-xl border border-border/80 bg-muted/30 p-1 w-fit">
              {[
                { v: false, l: "✓ Chỉ tick xong" },
                { v: true, l: "⏱ Có bấm giờ" },
              ].map((o) => (
                <button
                  key={o.l}
                  type="button"
                  aria-pressed={timed === o.v}
                  onClick={() => setTimed(o.v)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    timed === o.v
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {o.l}
                </button>
              ))}
            </div>

            <div className={`grid gap-2 ${timed ? "grid-cols-3" : "grid-cols-2"}`}>
              {timed && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Phút</label>
                  <Input
                    type="number"
                    min={1}
                    max={600}
                    value={minutes}
                    onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))}
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">⏰ Nhắc</label>
                <Input type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Ưu tiên</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                  className="h-9 w-full rounded-md border border-input bg-popover px-2 text-sm"
                >
                  <option value="p1">🔴 P1</option>
                  <option value="p2">🟡 P2</option>
                  <option value="p3">🔵 P3</option>
                  <option value="p4">🟢 P4</option>
                </select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              <Pin className="h-3.5 w-3.5 text-amber-500" /> Ghim lặp lại mỗi ngày
            </label>
            <p className="text-[11px] text-muted-foreground">
              🪙 Việc vặt chỉ thưởng 1 xu (2 xu nếu bấm giờ ≥ 15 phút), không cộng XP hay đánh Boss.
            </p>

            <Button type="submit" className="w-full gap-2">
              <Plus className="h-4 w-4" /> Thêm vào {dayLabel(targetDate).toLowerCase()}
            </Button>
          </form>

          <div className="glass space-y-3 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-amber-500" /> Thói quen hay dùng
            </h3>
            <div className="flex flex-wrap gap-2">
              {CHORE_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  onClick={() => {
                    setTitle(p.title);
                    setTimed(p.minutes > 0);
                    if (p.minutes > 0) setMinutes(p.minutes);
                  }}
                  className="rounded-lg border border-border/60 bg-background px-3 py-1.5 text-xs font-medium transition hover:bg-accent"
                >
                  {p.title}
                  {p.minutes > 0 ? ` (${p.minutes}p)` : ""}
                </button>
              ))}
            </div>
          </div>
        </div>

        <section className="glass space-y-3 p-5 xl:col-span-7">
          <div className="flex items-center gap-1 self-start rounded-xl border border-border/80 bg-muted/30 p-1 w-fit">
            {[
              {
                d: today,
                l: `Hôm nay (${todayChores.filter((t) => t.completed).length}/${todayChores.length})`,
              },
              { d: tomorrow, l: `Ngày mai (${tomorrowChores.length})` },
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

          <ul className="space-y-2">
            {open.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </ul>
          {!shown.length && (
            <div className="rounded-2xl border border-dashed border-border py-10 text-center">
              <Coffee className="mx-auto mb-2 h-9 w-9 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                {dayLabel(viewDate)} chưa có việc vặt nào.
              </p>
            </div>
          )}
          {done.length > 0 && (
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
};
