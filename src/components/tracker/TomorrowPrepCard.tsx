import { useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import { toast } from "sonner";
import { dateStr } from "@/lib/tracker/model";
import { formatDateVN, upcomingExams } from "@/lib/tracker/exams";
import {
  addExamPrepTasks,
  addPrepTasks,
  EXAM_PREP_PER_DAY,
  tomorrowSlots,
  type PrepPick,
} from "@/lib/tracker/tkb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Tonight's study plan for tomorrow's timetable subjects + upcoming exams. */
export function TomorrowPrepCard() {
  const { data, update } = useTracker();
  const slots = tomorrowSlots(data, new Date());
  const today = dateStr();
  const exams = upcomingExams(data.exams, today);
  const [minutes, setMinutes] = useState<Record<string, number>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [examSkipped, setExamSkipped] = useState<Record<string, boolean>>({});
  const tomorrowLabel = data.timetable.days[(new Date().getDay() + 1) % 7]?.label ?? "mai";
  const picks: PrepPick[] = slots
    .filter((s) => !skipped[s.id])
    .map((s) => ({ slot: s, minutes: minutes[s.id] ?? data.settings.pomodoroMinutes }));
  const pickedExams = exams.filter((e) => !examSkipped[e.id]);
  const slotCount = picks.length;
  const totalCount = slotCount + pickedExams.length * 2;

  const selectAll = () => {
    setSkipped({});
    setExamSkipped({});
  };
  const clearAll = () => {
    setSkipped(Object.fromEntries(slots.map((s) => [s.id, true])));
    setExamSkipped(Object.fromEntries(exams.map((e) => [e.id, true])));
  };

  const apply = () => {
    const prep = addPrepTasks(data, new Date(), picks);
    let examAdded = 0;
    let cursor = prep.data;
    for (const e of pickedExams) {
      const r = addExamPrepTasks(cursor, e, today);
      cursor = r.data;
      examAdded += r.added;
    }
    const added = prep.added + examAdded;
    if (!added) {
      toast("Môn mai đã có trong kế hoạch tối nay rồi 👍");
      return;
    }
    update((d) => {
      let next = addPrepTasks(d, new Date(), picks).data;
      for (const e of pickedExams) next = addExamPrepTasks(next, e, today).data;
      return next;
    });
    toast.success(`Đã thêm ${added} việc ôn cho tối nay 🌙`, {
      description: "Hoàn thành để tính vào streak như thường.",
    });
    setExamSkipped({});
  };

  return (
    <section className="glass p-5">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">🌙 Học trước cho {tomorrowLabel.toLowerCase()}</h2>
          <p className="text-sm text-muted-foreground">
            Tick môn ngày mai muốn ôn + kỳ thi sắp tới — nạp thành việc tối nay.
          </p>
        </div>
        <div className="flex shrink-0 gap-2 text-xs">
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={selectAll}
          >
            Chọn hết
          </button>
          <span className="text-muted-foreground">·</span>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground hover:underline"
            onClick={clearAll}
          >
            Bỏ chọn
          </button>
        </div>
      </div>
      {slots.length === 0 && exams.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          Chưa có tiết nào cho {tomorrowLabel.toLowerCase()} và chưa có kỳ thi sắp tới. Nhập TKB
          nhanh ở tab Thời khóa biểu ⚡ nhé.
        </p>
      ) : (
        <>
          {slots.length > 0 && (
            <ul className="space-y-2">
              {slots.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center gap-2 rounded-lg border border-border bg-card p-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={!skipped[s.id]}
                    onChange={(e) => setSkipped((m) => ({ ...m, [s.id]: !e.target.checked }))}
                    aria-label={`Ôn ${s.title}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      📚 {s.title}
                      {s.teacher && <span className="text-muted-foreground"> · {s.teacher}</span>}
                    </p>
                    <p className="font-display text-xs tabular-nums text-muted-foreground">
                      {s.start}–{s.end}
                    </p>
                  </div>
                  <Input
                    type="number"
                    min={5}
                    max={240}
                    className="w-20"
                    value={minutes[s.id] ?? data.settings.pomodoroMinutes}
                    onChange={(e) =>
                      setMinutes((m) => ({
                        ...m,
                        [s.id]: Math.min(240, Math.max(5, +e.target.value || 25)),
                      }))
                    }
                    aria-label={`Phút ôn ${s.title}`}
                  />
                </li>
              ))}
            </ul>
          )}

          {exams.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                📝 Ôn thi sắp tới
              </p>
              <ul className="space-y-2">
                {exams.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-center gap-2 rounded-lg border border-border bg-card p-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={!examSkipped[e.id]}
                      onChange={(ev) =>
                        setExamSkipped((m) => ({ ...m, [e.id]: !ev.target.checked }))
                      }
                      aria-label={`Ôn thi ${e.name}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">📝 {e.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateVN(e.date)} · thêm {EXAM_PREP_PER_DAY} ca ôn
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Button className="mt-3 w-full" disabled={!totalCount} onClick={apply}>
            ⚡ Nạp {totalCount} việc ôn vào tối nay
          </Button>
        </>
      )}
    </section>
  );
}
