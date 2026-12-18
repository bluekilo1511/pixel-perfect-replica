import { useEffect, useState } from "react";

/**
 * useState đồng bộ với localStorage — UI preference (pane, toggle…) sống sót qua reload.
 * Giá trị được JSON-serialize; key nên đặt tên riêng (vd "ppr:fitness-pane").
 */
export function useStickyState<T>(
  key: string,
  initial: T,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore quota */
    }
  }, [key, value]);
  return [value, setValue];
}

// ---- Release streak: thả cá liên tiếp → câu nhanh hơn (dùng chung FishingSpot + Warehouse) ----
const RELEASE_STREAK_KEY = "ppr:release-streak";
export const RELEASE_STREAK_EVENT = "ppr:release-streak-changed";
export const RELEASE_STREAK_MAX = 5; // mỗi con thả -10% cooldown, tối đa -50%

export function getReleaseStreak(): number {
  if (typeof window === "undefined") return 0;
  try {
    const n = Number(window.localStorage.getItem(RELEASE_STREAK_KEY));
    return Number.isFinite(n) ? Math.max(0, Math.min(RELEASE_STREAK_MAX, Math.floor(n))) : 0;
  } catch {
    return 0;
  }
}

export function bumpReleaseStreak(): number {
  const n = Math.min(RELEASE_STREAK_MAX, getReleaseStreak() + 1);
  try {
    window.localStorage.setItem(RELEASE_STREAK_KEY, String(n));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(RELEASE_STREAK_EVENT));
  return n;
}

export function resetReleaseStreak(): void {
  try {
    window.localStorage.setItem(RELEASE_STREAK_KEY, "0");
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(RELEASE_STREAK_EVENT));
}
