/**
 * Global auto-break clock.
 *
 * The break used to live inside the pet widget, which only mounts on the Pet
 * tab — so a study task finished on the Study tab or in the fullscreen timer
 * asked for a break that nobody started. This module owns the deadline,
 * persists it, and lets any component read or change it.
 */
import { useSyncExternalStore } from "react";
import { loadSession } from "./sessionPersist";

const KEY = "pp:break";
const MAX_BREAK_MS = 3 * 60 * 60 * 1000;

function load(now = Date.now()): number | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = Number(JSON.parse(raw)?.endAt);
      return Number.isFinite(v) && v > now && v - now <= MAX_BREAK_MS ? v : null;
    }
    // One-time pickup of a break saved by the old pet-widget session store.
    return loadSession(now).breakEndAt;
  } catch {
    return null;
  }
}

let endAt: number | null = null;
let loaded = false;
const listeners = new Set<() => void>();

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  endAt = load();
}

function save() {
  try {
    if (typeof localStorage === "undefined") return;
    if (endAt === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ endAt }));
  } catch {
    /* storage unavailable — break just won't survive a reload */
  }
}

function emit() {
  save();
  listeners.forEach((fn) => fn());
}

export function getBreakEndAt(): number | null {
  ensureLoaded();
  return endAt;
}

export function isOnBreak(now = Date.now()): boolean {
  const e = getBreakEndAt();
  return e !== null && e > now;
}

/** Starts (or restarts) a break of `minutes` from now. */
export function startBreak(minutes: number, now = Date.now()): void {
  ensureLoaded();
  if (!(minutes > 0)) return;
  endAt = now + Math.round(minutes * 60_000);
  emit();
}

/** Sets an exact deadline (null ends the break). */
export function setBreakEndAt(next: number | null): void {
  ensureLoaded();
  if (next === endAt) return;
  endAt = next;
  emit();
}

export function endBreak(): void {
  setBreakEndAt(null);
}

/** Adds (or removes, if negative) minutes to the running break. */
export function extendBreak(minutes: number, now = Date.now()): void {
  ensureLoaded();
  if (endAt === null) return;
  const next = Math.max(now + 60_000, endAt + minutes * 60_000);
  setBreakEndAt(next);
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useBreakEndAt(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => getBreakEndAt(),
    () => null,
  );
}

/** Test helper: forget in-memory state so the next read reloads storage. */
export function __resetBreakForTests() {
  endAt = null;
  loaded = false;
}
