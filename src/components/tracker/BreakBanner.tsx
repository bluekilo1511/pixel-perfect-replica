import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Coffee, Minus, Plus, X } from "lucide-react";
import {
  endBreak,
  extendBreak,
  getBreakResumeTaskId,
  useBreakEndAt,
  useBreakResumeTaskId,
} from "@/lib/tracker/breakTimer";
import { useTracker } from "@/lib/tracker/store";
import { ting } from "@/lib/tracker/effects";

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Floating break clock shown on every tab; ends the break with a chime. */
export function BreakBanner() {
  const endAt = useBreakEndAt();
  const resumeId = useBreakResumeTaskId();
  const { data, startTimer } = useTracker();
  const startRef = useRef(startTimer);
  startRef.current = startTimer;
  const [left, setLeft] = useState(0);
  const resumeTask = resumeId ? data.tasks.find((t) => t.id === resumeId && !t.completed) : null;

  useEffect(() => {
    if (!endAt) return;
    const tick = () => {
      const r = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setLeft(r);
      if (r <= 0) {
        const rid = getBreakResumeTaskId();
        endBreak();
        ting();
        if (rid) {
          // Mid-session break: the study timer picks up where it stopped.
          startRef.current(rid);
          toast("☕ Hết giờ nghỉ giữa buổi — đồng hồ học chạy tiếp!", { duration: 8000 });
        } else toast("☕ Hết giờ nghỉ — quay lại thôi!", { duration: 8000 });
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
      className="fixed bottom-4 left-1/2 z-[60] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-400/40 bg-background/90 px-3 py-1.5 text-sm shadow-lg backdrop-blur-md"
    >
      <Coffee className="h-4 w-4 text-emerald-500" aria-hidden />
      <span className="truncate font-medium">
        {resumeTask ? `Nghỉ giữa buổi · ${resumeTask.title}` : "Đang nghỉ"}
      </span>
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
          if (resumeTask) {
            startTimer(resumeTask.id); // also ends the break
            toast("💪 Học tiếp nào!");
          } else {
            endBreak();
            toast("💪 Bỏ nghỉ — vào việc thôi!");
          }
        }}
      >
        <X className="h-3 w-3" /> {resumeTask ? "Học tiếp" : "Bỏ nghỉ"}
      </button>
    </div>
  );
}
