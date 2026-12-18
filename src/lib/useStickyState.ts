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
