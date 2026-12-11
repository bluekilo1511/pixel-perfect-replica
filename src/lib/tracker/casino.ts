// Sòng Bạc Hư Không: pure game logic (no browser APIs). Each round costs 1 spin ticket to enter,
// plus a 😺 bet. Every game keeps a small house edge so coins drain slowly over time.

export type CasinoGame = "taixiu" | "crash" | "mines" | "blackjack";

export const CASINO_GAME_LABEL: Record<CasinoGame, string> = {
  taixiu: "🎲 Tài Xỉu",
  crash: "🚀 Tên Lửa",
  mines: "💣 Dò Mìn",
  blackjack: "🃏 Xì Dách",
};

/** Entry fee per round, in spin tickets. */
export const CASINO_TICKET_COST = 1;
export const CASINO_MIN_BET = 1;
export const HOUSE_EDGE = 0.03;

export interface CasinoRound {
  at: string;
  game: CasinoGame;
  bet: number;
  payout: number; // coins returned (0 = lost, bet = refund)
  note: string;
}

export interface CasinoStats {
  rounds: number;
  wagered: number;
  paidOut: number;
  biggestWin: number; // biggest net profit in one round
  history: CasinoRound[];
  freeTicketDate: string | null;
  dailyLossLimit: number; // 0 = off
  lossByDay: Record<string, number>;
}

export function defaultCasino(): CasinoStats {
  return {
    rounds: 0,
    wagered: 0,
    paidOut: 0,
    biggestWin: 0,
    history: [],
    freeTicketDate: null,
    dailyLossLimit: 0,
    lossByDay: {},
  };
}

const n0 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : 0);

export function normalizeCasino(raw: unknown): CasinoStats {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const games = Object.keys(CASINO_GAME_LABEL);
  const history = Array.isArray(r.history)
    ? (r.history as CasinoRound[])
        .filter((h) => h && typeof h === "object" && games.includes(h.game))
        .slice(0, 30)
    : [];
  const lossRaw = (r.lossByDay && typeof r.lossByDay === "object" ? r.lossByDay : {}) as Record<
    string,
    unknown
  >;
  const lossByDay: Record<string, number> = {};
  Object.keys(lossRaw)
    .sort()
    .slice(-14)
    .forEach((k) => (lossByDay[k] = n0(lossRaw[k])));
  return {
    rounds: n0(r.rounds),
    wagered: n0(r.wagered),
    paidOut: n0(r.paidOut),
    biggestWin: n0(r.biggestWin),
    history,
    freeTicketDate: typeof r.freeTicketDate === "string" ? r.freeTicketDate : null,
    dailyLossLimit: n0(r.dailyLossLimit),
    lossByDay,
  };
}

/** Net coins lost today (never negative). */
export function lossToday(c: CasinoStats, today: string): number {
  return c.lossByDay[today] ?? 0;
}

/** Why a round can't start, or null when it can. */
export function cannotPlay(
  w: { spinTickets: number; catCoins: number },
  c: CasinoStats,
  bet: number,
  today: string,
): string | null {
  if (w.spinTickets < CASINO_TICKET_COST) return "Hết vé quay — cần 1 vé để vào ván";
  if (!Number.isInteger(bet) || bet < CASINO_MIN_BET) return "Cược ít nhất 1 😺";
  if (bet > w.catCoins) return "Không đủ 😺 để cược";
  if (c.dailyLossLimit > 0 && lossToday(c, today) + bet > c.dailyLossLimit)
    return `Đã chạm giới hạn thua hôm nay (${c.dailyLossLimit} 😺)`;
  return null;
}

/** Records a finished round's stats (coins themselves are moved by the caller). */
export function recordRound(c: CasinoStats, round: CasinoRound, today: string): CasinoStats {
  const net = round.payout - round.bet;
  const prevLoss = c.lossByDay[today] ?? 0;
  return {
    ...c,
    rounds: c.rounds + 1,
    wagered: c.wagered + round.bet,
    paidOut: c.paidOut + round.payout,
    biggestWin: Math.max(c.biggestWin, net),
    history: [round, ...c.history].slice(0, 30),
    lossByDay: { ...c.lossByDay, [today]: Math.max(0, prevLoss - net) },
  };
}

// ---- 🎲 Tài Xỉu ----
export type TaiXiuPick = "tai" | "xiu" | "triple";
export const TRIPLE_PAYOUT = 30;

export function rollDice(rng: () => number = Math.random): [number, number, number] {
  const d = () => 1 + Math.floor(rng() * 6);
  return [d(), d(), d()];
}

/** Coins paid back for a Tài Xỉu bet. Any triple makes Tài/Xỉu lose (house edge). */
export function taiXiuPayout(dice: [number, number, number], pick: TaiXiuPick, bet: number) {
  const triple = dice[0] === dice[1] && dice[1] === dice[2];
  const sum = dice[0] + dice[1] + dice[2];
  if (pick === "triple") return triple ? bet * TRIPLE_PAYOUT : 0;
  if (triple) return 0;
  const tai = sum >= 11;
  return (pick === "tai") === tai ? bet * 2 : 0;
}

// ---- 🚀 Tên Lửa (crash) ----
export const CRASH_MAX = 100;
/** Pre-rolled bust point: P(bust ≥ x) = (1 − edge) / x, capped at 100×. */
export function rollCrashPoint(rng: () => number = Math.random): number {
  const u = rng();
  const raw = (1 - HOUSE_EDGE) / Math.max(1e-9, 1 - u);
  return Math.min(CRASH_MAX, Math.max(1, Math.floor(raw * 100) / 100));
}
/** Multiplier after `ms` of flight (≈2× at 10 s, ≈10× at 33 s). */
export function crashMultiplierAt(ms: number): number {
  return Math.floor(Math.exp(0.00007 * Math.max(0, ms)) * 100) / 100;
}
export function crashPayout(bet: number, cashedAt: number | null, crashPoint: number) {
  if (cashedAt === null || cashedAt > crashPoint) return 0;
  return Math.floor(bet * cashedAt);
}

// ---- 💣 Dò Mìn ----
export const MINES_CELLS = 25;
export function placeMines(count: number, rng: () => number = Math.random): number[] {
  const k = Math.min(MINES_CELLS - 1, Math.max(1, Math.floor(count)));
  const cells = Array.from({ length: MINES_CELLS }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cells[i], cells[j]] = [cells[j]!, cells[i]!];
  }
  return cells.slice(0, k).sort((a, b) => a - b);
}
/** Fair odds of `safe` clean picks with `mines` mines, minus the house edge. */
export function minesMultiplier(mines: number, safe: number): number {
  if (safe <= 0) return 1;
  let m = 1;
  for (let i = 0; i < safe; i++) m *= (MINES_CELLS - i) / (MINES_CELLS - mines - i);
  return Math.floor(m * (1 - HOUSE_EDGE) * 100) / 100;
}

// ---- 🃏 Xì Dách ----
export interface Card {
  rank: number; // 1 = A, 11-13 = J Q K
  suit: "♠" | "♥" | "♦" | "♣";
}
const SUITS: Card["suit"][] = ["♠", "♥", "♦", "♣"];
export function drawCard(rng: () => number = Math.random): Card {
  return { rank: 1 + Math.floor(rng() * 13), suit: SUITS[Math.floor(rng() * 4)]! };
}
export function cardLabel(c: Card): string {
  const r =
    c.rank === 1
      ? "A"
      : c.rank === 11
        ? "J"
        : c.rank === 12
          ? "Q"
          : c.rank === 13
            ? "K"
            : String(c.rank);
  return r + c.suit;
}
export function handValue(cards: Card[]): number {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 1) {
      aces++;
      total += 11;
    } else total += Math.min(10, c.rank);
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}
export const isBlackjack = (cards: Card[]) => cards.length === 2 && handValue(cards) === 21;

/** Dealer draws to 17 (stands on all 17s). */
export function dealerPlay(dealer: Card[], rng: () => number = Math.random): Card[] {
  const out = [...dealer];
  while (handValue(out) < 17) out.push(drawCard(rng));
  return out;
}

export type BlackjackOutcome = "blackjack" | "win" | "push" | "lose";
export function blackjackOutcome(player: Card[], dealer: Card[]): BlackjackOutcome {
  const p = handValue(player);
  const d = handValue(dealer);
  if (p > 21) return "lose";
  if (isBlackjack(player) && !isBlackjack(dealer)) return "blackjack";
  if (isBlackjack(dealer) && !isBlackjack(player)) return "lose";
  if (d > 21 || p > d) return "win";
  if (p === d) return "push";
  return "lose";
}
export function blackjackPayout(outcome: BlackjackOutcome, bet: number): number {
  if (outcome === "blackjack") return Math.floor(bet * 2.5);
  if (outcome === "win") return bet * 2;
  if (outcome === "push") return bet;
  return 0;
}
