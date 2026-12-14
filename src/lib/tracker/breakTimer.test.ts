import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetBreakForTests,
  endBreak,
  extendBreak,
  getBreakEndAt,
  isOnBreak,
  startBreak,
} from "./breakTimer";

describe("breakTimer", () => {
  beforeEach(() => {
    localStorage.clear();
    __resetBreakForTests();
  });

  it("starts, persists across reloads and ends", () => {
    const now = Date.now();
    startBreak(5, now);
    expect(getBreakEndAt()).toBe(now + 5 * 60_000);
    expect(isOnBreak(now + 60_000)).toBe(true);
    __resetBreakForTests(); // simulate a reload
    expect(getBreakEndAt()).toBe(now + 5 * 60_000);
    endBreak();
    expect(isOnBreak()).toBe(false);
    __resetBreakForTests();
    expect(getBreakEndAt()).toBeNull();
  });

  it("extends and never shortens below one minute", () => {
    const now = Date.now();
    startBreak(2, now);
    extendBreak(3, now);
    expect(getBreakEndAt()).toBe(now + 5 * 60_000);
    extendBreak(-10, now);
    expect(getBreakEndAt()).toBe(now + 60_000);
  });

  it("drops an expired saved break on load", () => {
    localStorage.setItem("pp:break", JSON.stringify({ endAt: Date.now() - 1000 }));
    expect(getBreakEndAt()).toBeNull();
  });
});
