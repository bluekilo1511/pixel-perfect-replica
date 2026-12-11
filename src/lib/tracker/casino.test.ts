import { describe, expect, it } from "vitest";
import {
  blackjackOutcome,
  blackjackPayout,
  cannotPlay,
  crashPayout,
  defaultCasino,
  handValue,
  minesMultiplier,
  normalizeCasino,
  placeMines,
  recordRound,
  rollCrashPoint,
  taiXiuPayout,
  type Card,
} from "./casino";
import {
  defaultData,
  migrate,
  settleCasinoRound,
  startCasinoRound,
  claimCasinoFreeTicket,
} from "./model";

const c = (rank: number): Card => ({ rank, suit: "♠" });

describe("casino rules", () => {
  it("Tài Xỉu pays 2× on the right side and loses on any triple", () => {
    expect(taiXiuPayout([6, 5, 1], "tai", 10)).toBe(20);
    expect(taiXiuPayout([1, 2, 3], "tai", 10)).toBe(0);
    expect(taiXiuPayout([1, 2, 3], "xiu", 10)).toBe(20);
    expect(taiXiuPayout([4, 4, 4], "tai", 10)).toBe(0);
    expect(taiXiuPayout([4, 4, 4], "triple", 10)).toBe(300);
  });

  it("crash point stays in range and pays only before the bust", () => {
    for (let i = 0; i < 200; i++) {
      const p = rollCrashPoint();
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(100);
    }
    expect(crashPayout(10, 2, 3)).toBe(20);
    expect(crashPayout(10, 4, 3)).toBe(0);
    expect(crashPayout(10, null, 3)).toBe(0);
  });

  it("mines places unique mines and the multiplier grows with risk", () => {
    const m = placeMines(5);
    expect(new Set(m).size).toBe(5);
    expect(minesMultiplier(3, 0)).toBe(1);
    expect(minesMultiplier(3, 2)).toBeGreaterThan(minesMultiplier(3, 1));
    expect(minesMultiplier(20, 1)).toBeGreaterThan(minesMultiplier(1, 1));
    expect(minesMultiplier(1, 1)).toBeLessThan(25 / 24); // house edge
  });

  it("blackjack counts aces and pays the right amounts", () => {
    expect(handValue([c(1), c(13)])).toBe(21);
    expect(handValue([c(1), c(1), c(9)])).toBe(21);
    expect(handValue([c(10), c(9), c(5)])).toBe(24);
    expect(blackjackOutcome([c(1), c(12)], [c(10), c(9)])).toBe("blackjack");
    expect(blackjackOutcome([c(10), c(8)], [c(10), c(8)])).toBe("push");
    expect(blackjackOutcome([c(10), c(9), c(5)], [c(10), c(6), c(9)])).toBe("lose");
    expect(blackjackPayout("blackjack", 10)).toBe(25);
    expect(blackjackPayout("win", 10)).toBe(20);
    expect(blackjackPayout("push", 10)).toBe(10);
  });

  it("needs a ticket, enough coins and respects the daily loss limit", () => {
    const cs = defaultCasino();
    expect(cannotPlay({ spinTickets: 0, catCoins: 100 }, cs, 10, "d")).toMatch(/vé/);
    expect(cannotPlay({ spinTickets: 1, catCoins: 5 }, cs, 10, "d")).toMatch(/đủ/);
    expect(cannotPlay({ spinTickets: 1, catCoins: 100 }, cs, 10, "d")).toBeNull();
    const limited = recordRound(
      { ...cs, dailyLossLimit: 15 },
      { at: "a", game: "crash", bet: 10, payout: 0, note: "" },
      "d",
    );
    expect(cannotPlay({ spinTickets: 1, catCoins: 100 }, limited, 10, "d")).toMatch(/giới hạn/);
  });
});

describe("casino economy", () => {
  it("a round costs 1 ticket + bet and pays out on settle", () => {
    const d0 = defaultData();
    d0.game.spinTickets = 3;
    d0.game.catCoins = 100;
    const d1 = startCasinoRound(d0, 40);
    expect(d1.game.spinTickets).toBe(2);
    expect(d1.game.catCoins).toBe(60);
    const d2 = settleCasinoRound(
      d1,
      { at: "x", game: "taixiu", bet: 40, payout: 80, note: "" },
      "d",
    );
    expect(d2.game.catCoins).toBe(140);
    expect(d2.game.casino.rounds).toBe(1);
    expect(d2.game.casino.biggestWin).toBe(40);
  });

  it("free ticket once per day; old saves get an empty casino", () => {
    const d = claimCasinoFreeTicket(defaultData(), "2026-12-11");
    expect(d.game.spinTickets).toBe(1);
    expect(claimCasinoFreeTicket(d, "2026-12-11").game.spinTickets).toBe(1);
    expect(migrate({ game: { spinTickets: 7 } }).game.casino.rounds).toBe(0);
    expect(normalizeCasino({ history: [{ game: "bogus" }] }).history).toEqual([]);
  });
});
