import { useEffect, useRef } from "react";
import { useTracker } from "@/lib/tracker/store";
import { toast } from "sonner";
import { dateStr } from "@/lib/tracker/model";
import { REMINDER_LEAD_MINUTES, dueReminders, pruneFiredKeys } from "@/lib/tracker/reminders";
import { loadSession } from "@/lib/tracker/sessionPersist";
import { isOnBreak } from "@/lib/tracker/breakTimer";
import { ting } from "@/lib/tracker/effects";

const STORE_KEY = "ttp-reminders-fired";

const loadFired = (): Set<string> => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
};

const saveFired = (keys: string[]) => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(keys));
  } catch {
    /* storage full or blocked — reminders still work for this session */
  }
};

/** Fires each task's reminders once per day — a heads-up 5 minutes before and one at the start time: a toast, chime, plus a browser notification when allowed.
 * Headless: zero layout shift on the main layout.
 */
export function TaskReminders() {
  const { data, timer } = useTracker();
  const firedRef = useRef<Set<string> | null>(null);
  // Đồng hồ ca học tick mỗi 250ms — đọc qua ref để không phải dựng lại interval.
  const timerRef = useRef(timer);
  timerRef.current = timer;

  useEffect(() => {
    const now = new Date();
    const today = dateStr(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();

    if (firedRef.current === null) {
      const loaded = pruneFiredKeys([...loadFired()], today);
      const set = new Set(loaded);

      // Seed any task reminder that expired more than 15 mins ago as already handled
      // to completely prevent notification storms upon initial page load —
      // but tell the user once what was missed instead of dropping it silently.
      const missed: string[] = [];
      for (const t of data.tasks) {
        // Task đã xong hoặc đã nhắc rồi thì không tính là "lỡ"
        if (t.completed || t.date !== today || !t.remindAt) continue;
        const key = `${t.id}@${today}`;
        if (set.has(key)) continue;
        const [h, m] = t.remindAt.split(":").map(Number);
        if (h === undefined || m === undefined) continue;
        const rMin = h * 60 + (m ?? 0);
        if (nowMin - rMin > 15) {
          set.add(key);
          missed.push(t.title);
        }
      }
      firedRef.current = set;
      saveFired([...set]);
      if (missed.length) {
        toast.info(`⏰ Lỡ ${missed.length} lời nhắc`, {
          description: missed.slice(0, 3).join(" · ") + (missed.length > 3 ? "…" : ""),
          duration: 8000,
        });
      }
    }

    const check = () => {
      const fired = firedRef.current;
      if (!fired) return;
      const curNow = new Date();
      const curToday = dateStr(curNow);
      const curMin = curNow.getHours() * 60 + curNow.getMinutes();

      // Look back at most 15 minutes
      const due = dueReminders(data.tasks, curToday, curMin, fired, 15, REMINDER_LEAD_MINUTES);
      if (!due.length) return;

      // Don't interrupt a running session — deferred reminders stay unfired
      // and will still pop right after the session/break ends. Covers all
      // three clocks: pet Pomodoro (sessionPersist), task countdown (store
      // timer) and the global break clock (auto-break + mid-session break).
      const sess = loadSession();
      if (sess.endAt != null || sess.breakEndAt != null) return;
      if (timerRef.current || isOnBreak()) return;

      for (const r of due) {
        fired.add(r.key);
        ting();
        const pre = r.kind === "pre";
        const lead = `còn ${r.minutesLeft} phút nữa (${r.hhmm})`;
        toast.info(pre ? `🔔 Sắp tới: ${r.title}` : `⏰ ${r.title}`, {
          description: pre
            ? `${lead} — chuẩn bị sách vở, nước uống nhé!`
            : `Đã tới giờ ${r.hhmm} — bắt tay vào làm nhé!`,
          duration: pre ? 8_000 : 10_000,
        });
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            new Notification(pre ? "Sắp tới giờ" : "Đã tới giờ", {
              body: pre ? `${r.title} — ${lead}` : `${r.title} — bắt đầu lúc ${r.hhmm}`,
              tag: r.key,
            });
          } catch {
            /* ignore notification error */
          }
        }
      }
      saveFired(pruneFiredKeys([...fired], curToday));
    };

    check();
    const iv = setInterval(check, 15_000);
    return () => clearInterval(iv);
  }, [data.tasks]);

  // Headless component: no DOM rendered so layout never jumps
  return null;
}
