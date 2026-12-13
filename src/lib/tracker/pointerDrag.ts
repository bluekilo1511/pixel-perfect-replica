// Kéo thả bằng Pointer Events: chạy cả chuột lẫn cảm ứng (HTML5 drag&drop không chạy trên điện thoại).

export interface PointerDragHandlers {
  /** Gọi khi đã kéo quá ngưỡng (thật sự là kéo, không phải bấm). */
  onStart?: () => void;
  onMove: (x: number, y: number) => void;
  /** moved = false nghĩa là chỉ bấm, không kéo. */
  onEnd: (x: number, y: number, moved: boolean) => void;
  threshold?: number;
}

function scrollParent(el: Element | null): Element | null {
  let cur = el?.parentElement ?? null;
  while (cur && cur !== document.body) {
    const oy = getComputedStyle(cur).overflowY;
    if ((oy === "auto" || oy === "scroll") && cur.scrollHeight > cur.clientHeight) return cur;
    cur = cur.parentElement;
  }
  return null;
}

export function startPointerDrag(
  e: { clientX: number; clientY: number; currentTarget: EventTarget; button?: number },
  h: PointerDragHandlers,
) {
  if (e.button !== undefined && e.button !== 0) return;
  const sx = e.clientX;
  const sy = e.clientY;
  let x = sx;
  let y = sy;
  let moved = false;
  const threshold = h.threshold ?? 6;
  const scroller = scrollParent(e.currentTarget as Element);
  let timer: ReturnType<typeof setInterval> | null = null;

  const autoScroll = () => {
    if (!moved) return;
    const top = scroller ? scroller.getBoundingClientRect().top : 0;
    const bottom = scroller ? scroller.getBoundingClientRect().bottom : window.innerHeight;
    const edge = 70;
    let dy = 0;
    if (y < top + edge) dy = -Math.ceil((top + edge - y) / 5);
    else if (y > bottom - edge) dy = Math.ceil((y - (bottom - edge)) / 5);
    if (!dy) return;
    if (scroller) scroller.scrollTop += dy;
    else window.scrollBy(0, dy);
    h.onMove(x, y);
  };

  const move = (ev: PointerEvent) => {
    x = ev.clientX;
    y = ev.clientY;
    if (!moved) {
      if (Math.hypot(x - sx, y - sy) < threshold) return;
      moved = true;
      h.onStart?.();
      timer = setInterval(autoScroll, 30);
    }
    ev.preventDefault();
    h.onMove(x, y);
  };
  const cleanup = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", cancel);
    if (timer) clearInterval(timer);
  };
  const up = (ev: PointerEvent) => {
    cleanup();
    h.onEnd(ev.clientX, ev.clientY, moved);
  };
  const cancel = () => {
    cleanup();
    h.onEnd(Number.NaN, Number.NaN, moved);
  };
  window.addEventListener("pointermove", move, { passive: false });
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
}
