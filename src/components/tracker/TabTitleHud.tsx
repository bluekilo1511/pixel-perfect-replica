import { useEffect, useState } from "react";
import { useTracker } from "@/lib/tracker/store";
import {
  getHud,
  isOriginOpen,
  subscribeHud,
  subscribeOrigin,
  type PomodoroHudState,
} from "@/lib/tracker/hudBus";
import { useBreakEndAt } from "@/lib/tracker/breakTimer";

const BASE = "Task Tracker Pro";
const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const baseTitle = (streak: number) => `🔥 ${streak} · ${BASE}`;

const hudTitle = (hud: PomodoroHudState) => {
  const icon = hud.onBreak ? "☕" : hud.boss ? "⚔️" : "🍅";
  const alarm = hud.strikes > 0 ? ` 🚨${hud.strikes}` : "";
  return `${icon} ${fmt(hud.remaining)}${alarm} · ${BASE}`;
};

/** Tab Title HUD: live Pomodoro clock in the tab title + away reminder blink. */
export function TabTitleHud() {
  const { data, timer } = useTracker();
  const [hud, setHud] = useState<PomodoroHudState>(getHud);
  const [origin, setOrigin] = useState(isOriginOpen);
  useEffect(() => subscribeHud(setHud), []);
  useEffect(() => subscribeOrigin(setOrigin), []);

  const breakEndAt = useBreakEndAt();
  const [, setNow] = useState(0);
  useEffect(() => {
    if (!breakEndAt) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [breakEndAt]);
  const breakLeft = breakEndAt ? Math.max(0, Math.ceil((breakEndAt - Date.now()) / 1000)) : 0;
  const taskTitle = timer
    ? `⏱ ${fmt(timer.remaining)} ${data.tasks.find((t) => t.id === timer.taskId)?.title ?? ""}`.trim()
    : null;
  const streak = data.streak.count;
  const busy = !!taskTitle || breakLeft > 0;
  const pending = data.tasks.filter((t) => !t.completed).length;

  // State-driven title: focus clock, break clock or streak baseline.
  useEffect(() => {
    if (origin) return; // The Origin overlay owns the tab title while open
    if (hud.running) document.title = hudTitle(hud);
    else if (taskTitle) document.title = `${taskTitle} · ${BASE}`;
    else if (breakLeft > 0) document.title = `☕ ${fmt(breakLeft)} · ${BASE}`;
    else document.title = baseTitle(streak);
  }, [hud, origin, streak, taskTitle, breakLeft]);

  // Nhắc nhở tab: blink a reminder while the user is away and tasks are waiting.
  useEffect(() => {
    if (origin || hud.running || busy || pending === 0) return;
    let blink = false;
    const iv = setInterval(() => {
      if (!document.hidden) {
        document.title = baseTitle(streak);
        return;
      }
      blink = !blink;
      document.title = blink ? `⏰ ${pending} việc cần làm · ${BASE}` : baseTitle(streak);
    }, 2000);
    return () => clearInterval(iv);
  }, [origin, hud.running, busy, pending, streak]);

  return null;
}
