import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useTracker } from "@/lib/tracker/store";
import {
  SPIN_SELL_COINS,
  claimCasinoFreeTicket,
  dateStr,
  sellSpinTickets,
  settleCasinoRound,
  startCasinoRound,
} from "@/lib/tracker/model";
import { casinoFreeTickets } from "@/lib/tracker/kingdom";
import {
  CASINO_GAME_LABEL,
  CRASH_MAX,
  MINES_CELLS,
  TRIPLE_PAYOUT,
  blackjackOutcome,
  blackjackPayout,
  cannotPlay,
  cardLabel,
  crashMultiplierAt,
  dealerPlay,
  drawCard,
  handValue,
  isBlackjack,
  lossToday,
  minesMultiplier,
  placeMines,
  rollCrashPoint,
  rollDice,
  taiXiuPayout,
  type Card,
  type CasinoGame,
  type TaiXiuPick,
} from "@/lib/tracker/casino";
import { celebrate, ting, wheelWinFx } from "@/lib/tracker/effects";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const GAMES: CasinoGame[] = ["taixiu", "crash", "mines", "blackjack"];
const DICE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

/** Shared round plumbing: pay entry, settle, toast/FX. */
function useRound() {
  const { update } = useTracker();
  const today = dateStr();

  // Checked against the latest data inside the update, so a fast double click
  // can never start a second round without paying for it.
  const begin = (bet: number): boolean => {
    let why: string | null = null;
    let ok = false;
    update((d) => {
      why = cannotPlay(d.game, d.game.casino, bet, today);
      if (why) return d;
      const next = startCasinoRound(d, bet);
      ok = next !== d;
      return next;
    });
    if (!ok) toast.error(why ?? "Không đủ vé hoặc xu để vào bàn", { id: "casino-err" });
    return ok;
  };

  const settle = (game: CasinoGame, bet: number, payout: number, note: string) => {
    update((d) =>
      settleCasinoRound(d, { at: new Date().toISOString(), game, bet, payout, note }, today),
    );
    const net = payout - bet;
    if (net > 0) {
      if (net >= bet * 5) wheelWinFx(true);
      else celebrate();
      toast.success(`${CASINO_GAME_LABEL[game]}: ${note} · +${net} 😺`, { id: "casino-result" });
    } else if (net === 0) {
      ting();
      toast(`${CASINO_GAME_LABEL[game]}: ${note} · hoà, hoàn ${bet} 😺`, { id: "casino-result" });
    } else {
      toast(`${CASINO_GAME_LABEL[game]}: ${note} · −${bet - payout} 😺`, { id: "casino-result" });
    }
  };

  return { begin, settle };
}

function BetPicker({
  bet,
  setBet,
  disabled,
}: {
  bet: number;
  setBet: (n: number) => void;
  disabled?: boolean;
}) {
  const { data } = useTracker();
  const coins = data.game.catCoins;
  const chips: [string, number][] = [
    ["10", 10],
    ["50", 50],
    ["100", 100],
    ["½", Math.floor(coins / 2)],
    ["ALL IN", coins],
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">Cược</span>
      <Input
        type="number"
        min={1}
        value={bet}
        disabled={disabled}
        onChange={(e) => setBet(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
        className="h-9 w-24"
        aria-label="Số 😺 cược"
      />
      <span className="text-sm">😺</span>
      {chips.map(([label, v]) => (
        <Button
          key={label}
          size="sm"
          variant={label === "ALL IN" ? "destructive" : "outline"}
          className="h-8 rounded-full px-3 text-xs"
          disabled={disabled || v < 1}
          onClick={() => setBet(Math.min(v, coins))}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

// ---------- 🎲 Tài Xỉu ----------
function TaiXiu() {
  const { begin, settle } = useRound();
  const [bet, setBet] = useState(10);
  const [dice, setDice] = useState<[number, number, number] | null>(null);
  const [rolling, setRolling] = useState(false);
  const [trail, setTrail] = useState<string[]>([]);

  const play = (pick: TaiXiuPick) => {
    if (!begin(bet)) return;
    const result = rollDice();
    setRolling(true);
    let n = 0;
    const iv = setInterval(() => {
      setDice(rollDice());
      if (++n >= 10) {
        clearInterval(iv);
        setDice(result);
        setRolling(false);
        const sum = result[0] + result[1] + result[2];
        const triple = result[0] === result[1] && result[1] === result[2];
        const side = triple ? "Bộ ba" : sum >= 11 ? "Tài" : "Xỉu";
        setTrail((t) => [triple ? "B" : sum >= 11 ? "T" : "X", ...t].slice(0, 20));
        settle("taixiu", bet, taiXiuPayout(result, pick, bet), `${sum} điểm — ${side}`);
      }
    }, 80);
  };

  const sum = dice ? dice[0] + dice[1] + dice[2] : null;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-3 py-4 text-6xl" aria-live="polite">
        {(dice ?? [1, 1, 1]).map((d, i) => (
          <span key={i} className={rolling ? "animate-bounce" : ""}>
            {DICE[d]}
          </span>
        ))}
      </div>
      <p className="text-center text-sm text-muted-foreground">
        {sum !== null && !rolling
          ? `Tổng ${sum}`
          : "11–17 là Tài, 4–10 là Xỉu, ra bộ ba thì nhà cái ăn"}
      </p>
      <BetPicker bet={bet} setBet={setBet} disabled={rolling} />
      <div className="grid grid-cols-3 gap-2">
        <Button size="lg" disabled={rolling} onClick={() => play("tai")}>
          TÀI ×2
        </Button>
        <Button size="lg" variant="secondary" disabled={rolling} onClick={() => play("xiu")}>
          XỈU ×2
        </Button>
        <Button size="lg" variant="outline" disabled={rolling} onClick={() => play("triple")}>
          Bộ ba ×{TRIPLE_PAYOUT}
        </Button>
      </div>
      {trail.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Soi cầu (mới nhất bên trái)</p>
          <div className="flex flex-wrap gap-1">
            {trail.map((t, i) => (
              <span
                key={i}
                className={`flex size-6 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                  t === "T" ? "bg-red-500" : t === "X" ? "bg-sky-600" : "bg-amber-500"
                }`}
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- 🚀 Tên Lửa ----------
function Crash() {
  const { begin, settle } = useRound();
  const [bet, setBet] = useState(10);
  const [auto, setAuto] = useState(2);
  const [mult, setMult] = useState(1);
  const [phase, setPhase] = useState<"idle" | "flying" | "busted" | "cashed">("idle");
  const [bust, setBust] = useState<number | null>(null);
  const [recent, setRecent] = useState<number[]>([]);
  const live = useRef<{
    bet: number;
    point: number;
    start: number;
    auto: number;
    raf: number;
  } | null>(null);

  const finish = (cashedAt: number | null) => {
    const r = live.current;
    if (!r) return;
    cancelAnimationFrame(r.raf);
    live.current = null;
    setBust(r.point);
    setRecent((x) => [r.point, ...x].slice(0, 12));
    if (cashedAt !== null) {
      setPhase("cashed");
      setMult(cashedAt);
      settle("crash", r.bet, Math.floor(r.bet * cashedAt), `rút ở ×${cashedAt.toFixed(2)}`);
    } else {
      setPhase("busted");
      setMult(r.point);
      settle("crash", r.bet, 0, `nổ ở ×${r.point.toFixed(2)}`);
    }
  };

  const tick = () => {
    const r = live.current;
    if (!r) return;
    const m = crashMultiplierAt(performance.now() - r.start);
    if (r.auto > 1 && m >= r.auto && r.auto <= r.point) return finish(r.auto);
    if (m >= r.point) return finish(null);
    setMult(m);
    r.raf = requestAnimationFrame(tick);
  };

  const launch = () => {
    if (!begin(bet)) return;
    live.current = { bet, point: rollCrashPoint(), start: performance.now(), auto, raf: 0 };
    setPhase("flying");
    setBust(null);
    setMult(1);
    live.current.raf = requestAnimationFrame(tick);
  };

  // Leaving mid-flight counts as a bust.
  useEffect(
    () => () => {
      if (live.current) finish(null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const flying = phase === "flying";
  const height = Math.min(100, (Math.log(mult) / Math.log(CRASH_MAX)) * 100 * 2.2);
  return (
    <div className="space-y-4">
      <div className="relative h-48 overflow-hidden rounded-2xl bg-gradient-to-t from-indigo-950 via-indigo-900 to-slate-900">
        <span
          className="absolute left-1/2 text-4xl transition-[bottom] duration-100"
          style={{
            bottom: `calc(${height}% * 0.75)`,
            transform: "translateX(-50%) rotate(-45deg)",
          }}
        >
          {phase === "busted" ? "💥" : "🚀"}
        </span>
        <div
          className={`absolute inset-x-0 top-4 text-center text-5xl font-black tabular-nums ${
            phase === "busted"
              ? "text-red-400"
              : phase === "cashed"
                ? "text-emerald-400"
                : "text-white"
          }`}
          aria-live="polite"
        >
          ×{mult.toFixed(2)}
        </div>
        {phase === "cashed" && bust !== null && (
          <p className="absolute inset-x-0 bottom-3 text-center text-xs text-white/80">
            Tên lửa nổ ở ×{bust.toFixed(2)}
          </p>
        )}
      </div>
      <BetPicker bet={bet} setBet={setBet} disabled={flying} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Tự rút ở ×</span>
        <Input
          type="number"
          step="0.1"
          min={0}
          value={auto}
          disabled={flying}
          onChange={(e) => setAuto(Math.max(0, Number(e.target.value) || 0))}
          className="h-9 w-20"
          aria-label="Tự rút ở hệ số"
        />
        <span className="text-xs text-muted-foreground">(0 = tự bấm rút)</span>
      </div>
      {flying ? (
        <Button
          size="lg"
          className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
          onClick={() => finish(mult)}
        >
          💰 RÚT NGAY · {Math.floor(bet * mult)} 😺
        </Button>
      ) : (
        <Button size="lg" className="w-full" onClick={launch}>
          🚀 Phóng (1 vé + {bet} 😺)
        </Button>
      )}
      {recent.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {recent.map((p, i) => (
            <span
              key={i}
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                p >= 2
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-red-500/15 text-red-700 dark:text-red-300"
              }`}
            >
              ×{p.toFixed(2)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- 💣 Dò Mìn ----------
function Mines() {
  const { begin, settle } = useRound();
  const [bet, setBet] = useState(10);
  const [count, setCount] = useState(3);
  const [mines, setMines] = useState<number[] | null>(null);
  const [opened, setOpened] = useState<number[]>([]);
  const [over, setOver] = useState<null | "boom" | "cashed">(null);
  const [lockedBet, setLockedBet] = useState(0);
  const active = useRef(false);
  const stakeRef = useRef(0);

  const start = () => {
    if (!begin(bet)) return;
    setMines(placeMines(count));
    setOpened([]);
    setOver(null);
    setLockedBet(bet);
    stakeRef.current = bet;
    active.current = true;
  };

  const pick = (i: number) => {
    if (!active.current || !mines || over || opened.includes(i)) return;
    if (mines.includes(i)) {
      setOpened((o) => [...o, i]);
      setOver("boom");
      active.current = false;
      settle("mines", lockedBet, 0, `đạp mìn sau ${opened.length} ô`);
      return;
    }
    const next = [...opened, i];
    setOpened(next);
    ting();
    if (next.length === MINES_CELLS - mines.length) cashOut(next.length);
  };

  const cashOut = (safe = opened.length) => {
    if (!active.current || !mines || over || safe === 0) return;
    const m = minesMultiplier(mines.length, safe);
    setOver("cashed");
    active.current = false;
    settle("mines", lockedBet, Math.floor(lockedBet * m), `${safe} ô sạch, ×${m.toFixed(2)}`);
  };

  useEffect(
    () => () => {
      if (active.current) settle("mines", stakeRef.current, 0, "rời bàn giữa ván");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const playing = mines !== null && over === null;
  const safe = opened.filter((i) => !mines?.includes(i)).length;
  const curMult = mines ? minesMultiplier(mines.length, safe) : 1;
  const nextMult = mines ? minesMultiplier(mines.length, safe + 1) : minesMultiplier(count, 1);
  return (
    <div className="space-y-4">
      <div className="mx-auto grid max-w-xs grid-cols-5 gap-1.5">
        {Array.from({ length: MINES_CELLS }, (_, i) => {
          const isOpen = opened.includes(i);
          const isMine = mines?.includes(i);
          const reveal = over !== null && isMine;
          return (
            <button
              key={i}
              type="button"
              disabled={!playing || isOpen}
              onClick={() => pick(i)}
              aria-label={`Ô ${i + 1}`}
              className={`flex aspect-square items-center justify-center rounded-lg border text-xl transition-all ${
                isOpen && isMine
                  ? "border-red-500 bg-red-500/25"
                  : isOpen
                    ? "border-emerald-500 bg-emerald-500/20"
                    : reveal
                      ? "border-red-400/40 bg-red-500/10 opacity-70"
                      : playing
                        ? "border-border bg-secondary hover:scale-105 hover:bg-primary/20"
                        : "border-border bg-secondary/50"
              }`}
            >
              {isOpen ? (isMine ? "💥" : "💎") : reveal ? "💣" : ""}
            </button>
          );
        })}
      </div>
      {playing ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            size="lg"
            className="bg-emerald-600 text-white hover:bg-emerald-700"
            disabled={safe === 0}
            onClick={() => cashOut()}
          >
            💰 Rút ×{curMult.toFixed(2)} · {Math.floor(lockedBet * curMult)} 😺
          </Button>
          <div className="flex items-center justify-center rounded-lg bg-secondary/60 text-sm">
            Ô tiếp theo: ×{nextMult.toFixed(2)}
          </div>
        </div>
      ) : (
        <>
          <BetPicker bet={bet} setBet={setBet} />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Số mìn</span>
            {[1, 3, 5, 10, 20].map((k) => (
              <Button
                key={k}
                size="sm"
                variant={count === k ? "default" : "outline"}
                className="h-8 rounded-full px-3 text-xs"
                onClick={() => setCount(k)}
              >
                {k} 💣
              </Button>
            ))}
            <span className="text-xs text-muted-foreground">
              ô đầu ×{minesMultiplier(count, 1).toFixed(2)}
            </span>
          </div>
          <Button size="lg" className="w-full" onClick={start}>
            💣 Vào ván (1 vé + {bet} 😺)
          </Button>
        </>
      )}
    </div>
  );
}

// ---------- 🃏 Xì Dách ----------
function Blackjack() {
  const { data, update } = useTracker();
  const { begin, settle } = useRound();
  const stakeRef = useRef(0);
  const [bet, setBet] = useState(10);
  const [player, setPlayer] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [result, setResult] = useState("");
  const [lockedBet, setLockedBet] = useState(0);
  const active = useRef(false);

  const end = (p: Card[], d: Card[], stake: number) => {
    const out = blackjackOutcome(p, d);
    const label = {
      blackjack: "Xì dách! Ăn ×2.5",
      win: "Thắng rồi",
      push: "Hoà",
      lose: handValue(p) > 21 ? "Quắc rồi" : "Pet nhà cái thắng 😼",
    }[out];
    setDealer(d);
    setPhase("done");
    setResult(label);
    active.current = false;
    settle(
      "blackjack",
      stake,
      blackjackPayout(out, stake),
      `${handValue(p)} vs ${handValue(d)} — ${label}`,
    );
  };

  const deal = () => {
    if (!begin(bet)) return;
    const p = [drawCard(), drawCard()];
    const d = [drawCard(), drawCard()];
    setPlayer(p);
    setDealer(d);
    setLockedBet(bet);
    stakeRef.current = bet;
    setResult("");
    setPhase("playing");
    active.current = true;
    if (isBlackjack(p) || isBlackjack(d)) end(p, d, bet);
  };

  // Every action checks the round is still live, so a double click can't settle it twice.
  const hit = () => {
    if (!active.current) return;
    const p = [...player, drawCard()];
    setPlayer(p);
    if (handValue(p) > 21) end(p, dealer, lockedBet);
  };
  const stand = () => {
    if (!active.current) return;
    end(player, dealerPlay(dealer), lockedBet);
  };
  const double = () => {
    // Doubling is part of the same round: no extra ticket, just the extra stake.
    if (!active.current) return;
    if (data.game.catCoins < lockedBet) {
      toast.error("Không đủ 😺 để gấp đôi", { id: "casino-err" });
      return;
    }
    update((d) => ({ ...d, game: { ...d.game, catCoins: d.game.catCoins - lockedBet } }));
    const stake = lockedBet * 2;
    stakeRef.current = stake;
    setLockedBet(stake);
    const p = [...player, drawCard()];
    setPlayer(p);
    if (handValue(p) > 21) end(p, dealer, stake);
    else end(p, dealerPlay(dealer), stake);
  };

  useEffect(
    () => () => {
      if (active.current) settle("blackjack", stakeRef.current, 0, "rời bàn giữa ván");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const hide = phase === "playing";
  const Hand = ({ cards, hideSecond }: { cards: Card[]; hideSecond?: boolean }) => (
    <div className="flex flex-wrap justify-center gap-2">
      {cards.map((c, i) => {
        const hidden = hideSecond && i === 1;
        const red = c.suit === "♥" || c.suit === "♦";
        return (
          <span
            key={i}
            className={`flex h-20 w-14 items-center justify-center rounded-lg border-2 text-lg font-bold shadow ${
              hidden
                ? "border-indigo-400 bg-gradient-to-br from-indigo-600 to-purple-700 text-white"
                : `border-border bg-white ${red ? "text-red-600" : "text-slate-900"}`
            }`}
          >
            {hidden ? "🐾" : cardLabel(c)}
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {phase === "idle" ? (
        <p className="rounded-xl bg-secondary/60 p-4 text-center text-sm text-muted-foreground">
          Pet làm nhà cái, rút tới 17 thì dừng. Xì dách ăn ×2.5, thắng ×2, hoà hoàn cược.
        </p>
      ) : (
        <div className="space-y-3 rounded-2xl bg-emerald-900/90 p-4 text-white">
          <div className="text-center text-xs uppercase tracking-wide text-white/70">
            Nhà cái 😼 {hide ? "" : `· ${handValue(dealer)}`}
          </div>
          <Hand cards={dealer} hideSecond={hide} />
          <div className="text-center text-xs uppercase tracking-wide text-white/70">
            Bạn · {handValue(player)}
          </div>
          <Hand cards={player} />
          {result && <p className="text-center text-lg font-bold">{result}</p>}
        </div>
      )}
      {phase === "playing" ? (
        <div className="grid grid-cols-3 gap-2">
          <Button size="lg" onClick={hit}>
            Rút
          </Button>
          <Button size="lg" variant="secondary" onClick={stand}>
            Dằn
          </Button>
          <Button size="lg" variant="outline" onClick={double} disabled={player.length !== 2}>
            Gấp đôi
          </Button>
        </div>
      ) : (
        <>
          <BetPicker bet={bet} setBet={setBet} />
          <Button size="lg" className="w-full" onClick={deal}>
            🃏 Chia bài (1 vé + {bet} 😺)
          </Button>
        </>
      )}
    </div>
  );
}

// ---------- Sòng bài ----------
export function Casino() {
  const { data, update } = useTracker();
  const [game, setGame] = useState<CasinoGame>("taixiu");
  const g = data.game;
  const c = g.casino;
  const today = dateStr();
  const net = c.paidOut - c.wagered;
  const freeTaken = c.freeTicketDate === today;

  const sellAll = () => {
    let msg = "";
    update((d) => {
      const r = sellSpinTickets(d.game);
      if (!r.sold) return d;
      msg = `💱 Đã bán ${r.sold} vé, +${r.coins} 😺`;
      return { ...d, game: r.game };
    });
    if (msg) toast.success(msg);
  };

  return (
    <section className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="glass p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">🎰 Sòng Bạc Hư Không</h2>
            <p className="text-xs text-muted-foreground">Mỗi ván tốn 1 vé quay 🎟️, cược bằng 😺.</p>
          </div>
          <div className="flex gap-2 text-sm font-semibold">
            <span className="rounded-full bg-secondary px-3 py-1">🎟️ {g.spinTickets}</span>
            <span className="rounded-full bg-secondary px-3 py-1">😺 {g.catCoins}</span>
          </div>
        </div>

        <div
          className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-secondary/60 p-1 sm:grid-cols-4"
          role="tablist"
        >
          {GAMES.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={game === id}
              onClick={() => setGame(id)}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                game === id ? "bg-background shadow" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {CASINO_GAME_LABEL[id]}
            </button>
          ))}
        </div>

        <div className="mt-5">
          {game === "taixiu" && <TaiXiu />}
          {game === "crash" && <Crash />}
          {game === "mines" && <Mines />}
          {game === "blackjack" && <Blackjack />}
        </div>
        <p className="mt-4 text-[11px] text-muted-foreground">
          Rời bàn giữa ván là mất cược. Chỉ là 😺 trong app, không dính tiền thật.
        </p>
      </div>

      <div className="grid content-start gap-4">
        <div className="glass grid gap-2 p-4">
          <Button
            variant="secondary"
            disabled={freeTaken}
            onClick={() => {
              const n = casinoFreeTickets(data);
              update((d) => claimCasinoFreeTicket(d, today, casinoFreeTickets(d)));
              toast.success(
                n > 1
                  ? `🎁 +${n} vé miễn phí hôm nay (thưởng cấp Sòng)!`
                  : "🎁 +1 vé miễn phí hôm nay",
              );
            }}
          >
            {freeTaken
              ? "✓ Đã nhận vé miễn phí hôm nay"
              : `🎁 Nhận ${casinoFreeTickets(data)} vé miễn phí`}
          </Button>
          <Button variant="outline" onClick={sellAll} disabled={g.spinTickets === 0}>
            💱 Bán {g.spinTickets} vé (+{g.spinTickets * SPIN_SELL_COINS} 😺)
          </Button>
        </div>

        <div className="glass p-4">
          <h3 className="mb-2 text-sm font-semibold">📊 Sổ lời lỗ</h3>
          <div className="grid grid-cols-2 gap-2 text-center text-sm">
            <div className="rounded-lg bg-secondary/60 p-2">
              <div
                className={`text-lg font-bold ${net >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
              >
                {net >= 0 ? "+" : ""}
                {net}
              </div>
              <div className="text-xs text-muted-foreground">lời/lỗ 😺</div>
            </div>
            <div className="rounded-lg bg-secondary/60 p-2">
              <div className="text-lg font-bold">{c.rounds}</div>
              <div className="text-xs text-muted-foreground">ván đã chơi</div>
            </div>
            <div className="rounded-lg bg-secondary/60 p-2">
              <div className="text-lg font-bold">{c.wagered}</div>
              <div className="text-xs text-muted-foreground">tổng cược</div>
            </div>
            <div className="rounded-lg bg-secondary/60 p-2">
              <div className="text-lg font-bold">+{c.biggestWin}</div>
              <div className="text-xs text-muted-foreground">thắng đậm nhất</div>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-xs">
            <span>
              Giới hạn thua/ngày
              {c.dailyLossLimit > 0 && ` · đã thua ${lossToday(c, today)}`}
            </span>
            <Input
              type="number"
              min={0}
              value={c.dailyLossLimit}
              onChange={(e) => {
                const v = Math.max(0, Math.floor(Number(e.target.value) || 0));
                update((d) => ({
                  ...d,
                  game: { ...d.game, casino: { ...d.game.casino, dailyLossLimit: v } },
                }));
              }}
              className="h-8 w-20"
              aria-label="Giới hạn thua mỗi ngày (0 = tắt)"
            />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">0 = không giới hạn</p>
        </div>

        <div className="glass p-4">
          <h3 className="mb-2 text-sm font-semibold">📜 Ván gần đây</h3>
          {c.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa chơi ván nào.</p>
          ) : (
            <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {c.history.slice(0, 15).map((h) => {
                const d = h.payout - h.bet;
                return (
                  <li key={h.at} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {CASINO_GAME_LABEL[h.game].split(" ")[0]} {h.note}
                    </span>
                    <span
                      className={`shrink-0 font-semibold ${d > 0 ? "text-emerald-600 dark:text-emerald-400" : d < 0 ? "text-red-600 dark:text-red-400" : ""}`}
                    >
                      {d > 0 ? "+" : ""}
                      {d}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="glass p-4">
          <h3 className="mb-2 text-sm font-semibold">🎟️ Kiếm vé</h3>
          <ul className="space-y-1 text-xs text-muted-foreground">
            <li>✅ Xong một nhiệm vụ: +1 vé</li>
            <li>💧 Đủ 8 ly nước: +1 vé</li>
            <li>🎁 Mỗi ngày 1 vé miễn phí</li>
            <li>🛒 Chợ Hư Không: Vé Quay 10 😺</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
