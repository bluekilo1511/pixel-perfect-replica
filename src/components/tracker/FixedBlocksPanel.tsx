import { Plus, Trash2, X } from "lucide-react";
import { useTracker } from "@/lib/tracker/store";
import { uid } from "@/lib/tracker/model";
import {
  ALL_DAYS,
  DAY_LABELS,
  FIXED_BLOCK_PRESETS,
  type FixedBlock,
} from "@/lib/tracker/fixedBlocks";
import { parseHM } from "@/lib/tracker/autoSchedule";

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // T2 → CN

export function FixedBlocksPanel({ today, onClose }: { today: string; onClose: () => void }) {
  const { data, update } = useTracker();
  const blocks = data.fixedBlocks ?? [];

  const save = (next: FixedBlock[]) => update((d) => ({ ...d, fixedBlocks: next }));
  const patch = (id: string, p: Partial<FixedBlock>) =>
    save(
      blocks.map((b) => {
        if (b.id !== id) return b;
        const n = { ...b, ...p };
        const a = parseHM(n.start);
        const e = parseHM(n.end);
        return a !== null && e !== null && e > a ? n : b; // bỏ qua giờ không hợp lệ
      }),
    );
  const add = (p: Omit<FixedBlock, "id" | "days">) =>
    save([...blocks, { ...p, id: uid("fb"), days: [...ALL_DAYS] }]);
  const remove = (id: string) => save(blocks.filter((b) => b.id !== id));
  const toggleDay = (b: FixedBlock, day: number) => {
    const days = b.days.includes(day) ? b.days.filter((d) => d !== day) : [...b.days, day];
    patch(b.id, { days: days.sort() });
  };

  const missingPresets = FIXED_BLOCK_PRESETS.filter(
    (p) => !blocks.some((b) => b.title.trim().toLowerCase() === p.title.toLowerCase()),
  );

  return (
    <div className="rounded-2xl border border-border/80 bg-card/70 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold">⛔ Khung giờ cố định</h3>
          <p className="text-xs text-muted-foreground">
            Ăn, tắm, ngủ trưa… đặt một lần, ngày nào cũng tự hiện trên timeline. Tự xếp lịch và kéo
            thả sẽ né ra. Không cần thêm thành việc.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Đóng"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {blocks.length === 0 && (
        <p className="rounded-lg bg-background/70 p-3 text-xs text-muted-foreground">
          Chưa có khung nào. Bấm một mục “Thêm nhanh” bên dưới để bắt đầu.
        </p>
      )}

      <div className="space-y-2">
        {blocks.map((b) => {
          const skipped = b.skipDate === today;
          return (
            <div
              key={b.id}
              className={`flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-background/80 px-2.5 py-2 text-xs ${
                skipped ? "opacity-60" : ""
              }`}
            >
              <input
                value={b.emoji}
                onChange={(e) => patch(b.id, { emoji: e.target.value.slice(0, 4) || "⛔" })}
                className="h-7 w-9 rounded border border-border bg-background text-center"
                aria-label="Biểu tượng"
              />
              <input
                value={b.title}
                onChange={(e) => patch(b.id, { title: e.target.value.slice(0, 30) })}
                className="h-7 min-w-0 flex-1 basis-28 rounded border border-border bg-background px-2 font-semibold"
                aria-label="Tên khung"
              />
              <input
                type="time"
                value={b.start}
                onChange={(e) => patch(b.id, { start: e.target.value })}
                className="h-7 rounded border border-border bg-background px-1 font-mono"
                aria-label="Bắt đầu"
              />
              <span className="text-muted-foreground">–</span>
              <input
                type="time"
                value={b.end}
                onChange={(e) => patch(b.id, { end: e.target.value })}
                className="h-7 rounded border border-border bg-background px-1 font-mono"
                aria-label="Kết thúc"
              />
              <div className="flex gap-0.5">
                {DAY_ORDER.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDay(b, d)}
                    className={`h-6 w-7 rounded text-[10px] font-semibold ${
                      b.days.includes(d)
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {DAY_LABELS[d]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => patch(b.id, { skipDate: skipped ? undefined : today })}
                className="rounded px-1.5 py-1 text-[11px] text-primary hover:bg-muted"
                title="Chỉ tắt riêng hôm nay"
              >
                {skipped ? "Bật lại hôm nay" : "Tắt hôm nay"}
              </button>
              <button
                type="button"
                onClick={() => remove(b.id)}
                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive"
                aria-label="Xóa khung"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold text-muted-foreground">Thêm nhanh:</span>
        {missingPresets.map((p) => (
          <button
            key={p.title}
            type="button"
            onClick={() => add(p)}
            className="rounded-full border border-border bg-background px-2 py-0.5 hover:border-primary"
          >
            {p.emoji} {p.title} <span className="text-muted-foreground">{p.start}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => add({ emoji: "⛔", title: "Bận", start: "17:00", end: "17:30" })}
          className="flex items-center gap-1 rounded-full border border-dashed border-primary px-2 py-0.5 font-semibold text-primary"
        >
          <Plus className="h-3 w-3" /> Tự thêm
        </button>
      </div>
    </div>
  );
}
