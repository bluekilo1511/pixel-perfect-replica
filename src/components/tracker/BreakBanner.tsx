import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Coffee, Minus, Plus, X } from "lucide-react";
import { endBreak, extendBreak, useBreakEndAt } from "@/lib/tracker/breakTimer";
import { ting } from "@/lib/tracker/effects";

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Floating break clock shown on every tab; ends the break with a chime. */
export function BreakBanner() {
  const endAt = useBreakEndAt();
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!endAt) return;
    const tick = () => {
      const r = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setLeft(r);
      if (r <= 0) {
        endBreak();
        ting();
        toast("☕ Hết giờ nghỉ — quay lại thôi!", { duration: 8000 });
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            new Notification("Hết giờ nghỉ", {
              body: "Quay lại học tiếp thôi! 💪",
              tag: "pp-break",
            });
          } catch {
            /* ignore */
          }
        }
      }
    };
    tick();
    const iv = setInterval(tick, 500);
    return () => clearInterval(iv);
  }, [endAt]);

  if (!endAt || left <= 0) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-400/40 bg-background/90 px-3 py-1.5 text-sm shadow-lg backdrop-blur-md"
    >
      <Coffee className="h-4 w-4 text-emerald-500" aria-hidden />
      <span className="font-medium">Đang nghỉ</span>
      <span className="tabular-nums font-semibold">{fmt(left)}</span>
      <button
        type="button"
        className="rounded-full p-1 hover:bg-muted"
        onClick={() => extendBreak(-1)}
        aria-label="Bớt 1 phút nghỉ"
        title="Bớt 1 phút"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className="rounded-full p-1 hover:bg-muted"
        onClick={() => extendBreak(1)}
        aria-label="Thêm 1 phút nghỉ"
        title="Thêm 1 phút"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className="ml-1 flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs hover:bg-muted/70"
        onClick={() => {
          endBreak();
          toast("💪 Bỏ nghỉ — vào việc thôi!");
        }}
      >
        <X className="h-3 w-3" /> Bỏ nghỉ
      </button>
    </div>
  );
}
