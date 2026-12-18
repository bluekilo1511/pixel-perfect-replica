import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { useTracker } from "@/lib/tracker/store";
import { useStickyState } from "@/lib/useStickyState";
import { dateStr } from "@/lib/tracker/model";
import {
  addFishInv,
  biteDelay,
  buyRod,
  canCast,
  claimFishQuests,
  dailyFishQuests,
  effectiveRodStats,
  EVENT_META,
  feedCatch,
  fishingDayFor,
  fishDayState,
  fishPrice,
  fishQuestProgress,
  FISHING_ZONES,
  FISH_INV_MAX,
  FISH_MUTATIONS,
  FISH_TABLE,
  landedCatch,
  pickCatch,
  RARITY_META,
  removeFishInv,
  rodTier,
  ROD_AFFIXES,
  ROD_TIERS,
  rollCatchVariant,
  sellCatch,
  sellValue,
  WEATHER_META,
  zoneById,
  zoneUnlocked,
  type CaughtFish,
  type FishingZoneId,
  type RodStats,
} from "@/lib/tracker/fishing";
import { MATERIALS } from "@/lib/tracker/extras";
import { Button } from "@/components/ui/button";
import { Fish, Waves, Coins, Drumstick, Trophy, Lock, ScrollText } from "lucide-react";

// ---- Radar chart chỉ số cần câu (6 trục → hình lục giác) ----
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const RADAR_AXES: Array<{ label: string; icon: string; get: (s: RodStats) => number }> = [
  { label: "Tốc câu", icon: "⚡", get: (s) => clamp01((8 - s.cooldownSec) / 5) },
  { label: "May mắn", icon: "🍀", get: (s) => clamp01((s.luck - 1) / 0.9) },
  { label: "Cắn nhanh", icon: "🎣", get: (s) => clamp01((1 - s.biteMult) / 0.6) },
  { label: "Kích cỡ", icon: "🐋", get: (s) => clamp01((s.sizeMult - 1) / 0.56) },
  { label: "Giá bán", icon: "💰", get: (s) => clamp01((s.coinMult - 1) / 0.38) },
  { label: "Đột biến", icon: "🧬", get: (s) => clamp01((s.mutMult - 1) / 1.25) },
];

function RodRadar({ stats }: { stats: RodStats }) {
  const cx = 70;
  const cy = 70;
  const R = 48;
  const n = RADAR_AXES.length;
  const angle = (i: number) => (-90 + (i * 360) / n) * (Math.PI / 180);
  const ring = (f: number) =>
    RADAR_AXES.map(
      (_, i) => `${cx + Math.cos(angle(i)) * R * f},${cy + Math.sin(angle(i)) * R * f}`,
    ).join(" ");
  const poly = RADAR_AXES.map((a, i) => {
    const v = Math.max(0.06, a.get(stats));
    return `${cx + Math.cos(angle(i)) * R * v},${cy + Math.sin(angle(i)) * R * v}`;
  }).join(" ");
  return (
    <svg
      viewBox="0 0 140 140"
      className="h-24 w-24 shrink-0"
      role="img"
      aria-label="Biểu đồ chỉ số cần câu"
    >
      {[0.33, 0.66, 1].map((f) => (
        <polygon
          key={f}
          points={ring(f)}
          fill="none"
          stroke="rgba(148,163,184,0.25)"
          strokeWidth="0.8"
        />
      ))}
      {RADAR_AXES.map((a, i) => (
        <line
          key={a.label}
          x1={cx}
          y1={cy}
          x2={cx + Math.cos(angle(i)) * R}
          y2={cy + Math.sin(angle(i)) * R}
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="0.8"
        />
      ))}
      <polygon
        points={poly}
        fill="rgba(56,189,248,0.25)"
        stroke="#38bdf8"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {RADAR_AXES.map((a, i) => {
        const v = Math.max(0.06, a.get(stats));
        const x = cx + Math.cos(angle(i)) * (R * v + 13);
        const y = cy + Math.sin(angle(i)) * (R * v + 13);
        return (
          <text
            key={a.label}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="9"
            fill="currentColor"
            className="fill-slate-500 dark:fill-slate-300"
          >
            {a.icon}
          </text>
        );
      })}
    </svg>
  );
}

/**
 * "Đầm Câu Cá" — a cozy pond where the pet fishes alongside you. Cast → wait
 * for the bobber to dip → sell the catch for 😺 or feed it to the pet.
 * Always mounted (hidden off-tab) so the bucket and bite timers survive
 * navigation. All game rules live in lib/tracker/fishing.ts (pure + tested).
 */
export function FishingSpot({ hidden = false }: { hidden?: boolean } = {}) {
  const { data, update } = useTracker();
  const [phase, setPhase] = useState<"idle" | "waiting" | "caught">("idle");
  const [catchFish, setCatchFish] = useState<CaughtFish | null>(null);
  // Kho cá persist trong AppData.fishInv — migrate bucket sessionStorage cũ 1 lần.
  const inv = data.fishInv ?? [];
  const [casts, setCasts] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [zone, setZone] = useStickyState<FishingZoneId>("ppr:fish-zone", "pond");
  const [showDex, setShowDex] = useState(false);
  const day = fishingDayFor(dateStr());
  const zoneDef = zoneById(zone);
  const locked = !zoneUnlocked(data, zone);
  const coinMult = day.event ? EVENT_META[day.event].coinMult : 1;
  const quests = dailyFishQuests(dateStr());
  const dayState = fishDayState(data);
  const rod = rodTier(data);
  const rodStats = effectiveRodStats(data);
  const cooldownMs = rodStats.cooldownSec * 1000;
  const totalCoinMult = coinMult * rodStats.coinMult;

  // Migrate bucket sessionStorage cũ → kho persist (chạy 1 lần).
  const migratedRef = useRef(false);
  useEffect(() => {
    if (migratedRef.current) return;
    migratedRef.current = true;
    try {
      const raw = sessionStorage.getItem("ppr-fishing-bucket");
      if (!raw) return;
      sessionStorage.removeItem("ppr-fishing-bucket");
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.length) return;
      update((d) => {
        let next = d;
        for (const f of parsed as CaughtFish[]) {
          if (f && typeof f === "object" && typeof f.name === "string") {
            const r = addFishInv(next, f);
            next = r.data;
          }
        }
        return next;
      });
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const biteTimer = useRef<number | null>(null);
  const lastCastAt = useRef(0);

  // Countdown ticker — only runs while a cast is on cooldown (max 8s per cast).
  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const i = window.setInterval(() => setCooldownLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(i);
  }, [cooldownLeft > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (biteTimer.current) window.clearTimeout(biteTimer.current);
    },
    [],
  );

  const cast = () => {
    const now = Date.now();
    if (!canCast(lastCastAt.current, now, cooldownMs) || phase === "waiting" || locked) return;
    lastCastAt.current = now;
    setCasts((c) => c + 1);
    setPhase("waiting");
    setCatchFish(null);
    setCooldownLeft(Math.ceil(cooldownMs / 1000));
    biteTimer.current = window.setTimeout(
      () => {
        const fish = rollCatchVariant(
          pickCatch(Math.random, { zone, day, rodLuck: rodStats.luck }),
          {
            event: !!day.event,
            rodLuck: rodStats.luck,
            mutMult: rodStats.mutMult,
            sizeMult: rodStats.sizeMult,
            weatherMutMult: WEATHER_META[day.weather].mutMult,
          },
        );
        setCatchFish(fish);
        setPhase("caught");
        if (fish.mutation) {
          toast.success(
            `${FISH_MUTATIONS[fish.mutation].emoji} ĐỘT BIẾN ${FISH_MUTATIONS[fish.mutation].name.toUpperCase()}! ${fish.name} ×${FISH_MUTATIONS[fish.mutation].mult} giá bán`,
            { duration: 6000 },
          );
        }
        // Ghi nhận cá vào tiến trình ngày + bộ sưu tập + nhận thưởng quest nếu vừa đủ
        update((d) => {
          const landed = landedCatch(d, fish);
          const c = claimFishQuests(landed);
          if (c.claimed.length) {
            toast.success(
              `📋 Nhiệm vụ xong: ${c.claimed.map((q) => q.desc).join(" · ")} (+${c.claimed.reduce((a, q) => a + q.reward, 0)} 😺)`,
            );
          }
          return c.data;
        });
        if (fish.rarity === "legendary" || fish.rarity === "epic") {
          try {
            void confetti({
              particleCount: fish.rarity === "legendary" ? 90 : 45,
              spread: 75,
              origin: { y: 0.55 },
              colors: ["#fbbf24", "#38bdf8", "#a78bfa", "#f472b6"],
            });
          } catch {
            /* ignore */
          }
        }
      },
      biteDelay(Math.random, rodStats.biteMult),
    );
  };

  const keepCatch = () => {
    if (!catchFish) return;
    let ok = true;
    update((d) => {
      const r = addFishInv(d, catchFish);
      ok = r.ok;
      return r.data;
    });
    if (ok) {
      toast.success(
        `🪣 ${catchFish.name} vào kho (${(data.fishInv?.length ?? 0) + 1}/${FISH_INV_MAX})`,
      );
    } else {
      toast.error(`Kho đầy ${FISH_INV_MAX} con — bán bớt rồi câu tiếp nhé!`);
    }
    setCatchFish(null);
    setPhase("idle");
  };

  const releaseCatch = () => {
    setCatchFish(null);
    setPhase("idle");
  };

  const handleSellAll = () => {
    if (!inv.length) return;
    const coins = sellValue(inv, totalCoinMult);
    let questNote = "";
    update((d) => {
      const sold = sellCatch(d, inv, { coinMult: totalCoinMult });
      const c = claimFishQuests(sold);
      if (c.claimed.length)
        questNote = ` · 📋 +${c.claimed.reduce((a, q) => a + q.reward, 0)} 😺 nhiệm vụ`;
      return { ...c.data, fishInv: [] };
    });
    toast.success(`💰 Bán ${inv.length} con cá được +${coins} 😺${questNote}!`);
  };

  const handleFeed = (fish: CaughtFish) => {
    let evolved = false;
    let questNote = "";
    update((d) => {
      const r = feedCatch(d, fish);
      evolved = r.evolved;
      const c = claimFishQuests(r.data);
      if (c.claimed.length)
        questNote = ` · 📋 +${c.claimed.reduce((a, q) => a + q.reward, 0)} 😺 nhiệm vụ`;
      return removeFishInv(c.data, fish);
    });
    toast.success(
      (evolved
        ? `🐾 Pet ăn ${fish.emoji} ${fish.name} và TIẾN HÓA! ✨`
        : `🐾 Pet ăn ${fish.emoji} ${fish.name} — no và vui hơn!`) + questNote,
    );
  };

  const sellOne = (fish: CaughtFish) => {
    const coins = sellValue([fish], totalCoinMult);
    update((d) => {
      const sold = sellCatch(d, [fish], { coinMult: totalCoinMult });
      return removeFishInv(sold, fish);
    });
    toast.success(`💰 Bán ${fish.emoji} ${fish.name} +${coins} 😺`);
  };

  const releaseOne = (fish: CaughtFish) => {
    update((d) => removeFishInv(d, fish));
    toast(`🌊 Thả ${fish.emoji} ${fish.name} về biển`);
  };

  const biggest = inv.reduce<CaughtFish | null>(
    (best, f) => (!best || f.petXp > best.petXp ? f : best),
    null,
  );

  return (
    <section
      className={`relative overflow-hidden rounded-3xl border border-sky-400/30 bg-gradient-to-b from-sky-50/90 via-cyan-50/50 to-blue-100/40 dark:from-[#081726] dark:via-[#0a1a2e] dark:to-[#050d18] p-6 text-foreground dark:text-white shadow-2xl ${hidden ? " hidden" : ""}`}
      aria-hidden={hidden || undefined}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-sky-400/10 dark:bg-sky-500/15 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-cyan-400/10 dark:bg-cyan-500/15 blur-3xl"
      />

      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-400/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-100/80 dark:bg-sky-950/60 shadow-[0_0_20px_rgba(56,189,248,0.25)]">
              <Fish className="h-6 w-6 text-sky-600 dark:text-sky-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight">Đầm Câu Cá</h2>
                <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:text-sky-200">
                  Kingdom
                </span>
                <span
                  className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-semibold"
                  title={WEATHER_META[day.weather].desc}
                >
                  {WEATHER_META[day.weather].emoji} {WEATHER_META[day.weather].name}
                </span>
                {day.event && (
                  <span
                    className="animate-pulse rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300"
                    title={EVENT_META[day.event].desc}
                  >
                    {EVENT_META[day.event].emoji} EVENT: {EVENT_META[day.event].name}
                  </span>
                )}
              </div>
              <p className="text-xs text-sky-950/70 dark:text-sky-200/60">
                {zoneDef.emoji} {zoneDef.name} — {zoneDef.desc}
                {day.event
                  ? ` · ${EVENT_META[day.event].desc}`
                  : ` · ${WEATHER_META[day.weather].desc}`}
              </p>
            </div>
          </div>
          {inv.length > 0 && (
            <Button
              onClick={handleSellAll}
              className="rounded-full border border-amber-400/40 bg-gradient-to-r from-amber-500 to-orange-500 px-5 text-xs font-semibold text-white shadow-lg shadow-amber-900/30 hover:from-amber-400 hover:to-orange-400"
            >
              <Coins className="mr-1.5 h-3.5 w-3.5" />
              Bán tất cả ({inv.length}) +{sellValue(inv, totalCoinMult)} 😺
              {totalCoinMult > 1 ? " ✨" : ""}
            </Button>
          )}
        </div>

        {/* Zone tabs + nhiệm vụ ngày */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {FISHING_ZONES.map((z) => {
            const isLocked = !zoneUnlocked(data, z.id);
            const active = zone === z.id;
            return (
              <button
                key={z.id}
                type="button"
                disabled={isLocked}
                onClick={() => setZone(z.id)}
                title={
                  isLocked
                    ? `Mở khóa: câu ${z.unlockFish} con (hiện ${data.fishCaught ?? 0})`
                    : z.desc
                }
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-all ${
                  active
                    ? "border-sky-400 bg-sky-500/20 text-sky-800 dark:text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.3)]"
                    : isLocked
                      ? "border-white/10 bg-white/5 text-slate-400 opacity-60 cursor-not-allowed"
                      : "border-white/15 bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-white/20"
                }`}
              >
                <span>{z.emoji}</span>
                {z.name}
                {isLocked && <Lock className="h-3 w-3" />}
              </button>
            );
          })}
          <div className="mx-1 hidden h-5 w-px bg-white/15 sm:block" />
          {quests.map((q) => {
            const prog = Math.min(fishQuestProgress(dayState, q), q.target);
            const done = dayState.claimed.includes(q.id);
            return (
              <div
                key={q.id}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  done
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-400/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                }`}
                title={`${q.desc} — thưởng ${q.reward} 😺`}
              >
                <span>{done ? "✅" : q.icon}</span>
                <span className="max-w-28 truncate">
                  {prog}/{q.target}
                </span>
                {done && (
                  <span className="text-emerald-600 dark:text-emerald-400">+{q.reward}</span>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setShowDex((s) => !s)}
            className="ml-auto flex items-center gap-1.5 rounded-full border border-purple-400/30 bg-purple-500/10 px-3 py-1.5 text-xs font-bold text-purple-700 dark:text-purple-300 hover:bg-purple-500/20"
          >
            <ScrollText className="h-3.5 w-3.5" />
            Bộ sưu tập {Object.keys(data.fishDex ?? {}).length}/{FISH_TABLE.length}
          </button>
        </div>

        {/* Bộ sưu tập cá */}
        {showDex && (
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-purple-400/20 bg-purple-500/5 p-3 sm:grid-cols-3 lg:grid-cols-5">
            {FISH_TABLE.map((f) => {
              const count = data.fishDex?.[f.name] ?? 0;
              const caught = count > 0;
              return (
                <div
                  key={f.name}
                  className={`flex items-center gap-2 rounded-xl border p-2 ${
                    caught
                      ? `${RARITY_META[f.rarity].ring} bg-white/60 dark:bg-white/[0.04]`
                      : "border-white/10 bg-white/5 opacity-60"
                  }`}
                >
                  <span className="text-2xl">{caught ? f.emoji : "❓"}</span>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-bold">{caught ? f.name : "Chưa gặp"}</p>
                    <p
                      className={`text-[10px] font-semibold ${caught ? RARITY_META[f.rarity].text : "text-slate-500"}`}
                    >
                      {caught ? `${RARITY_META[f.rarity].label} · ×${count}` : f.coins + " 😺"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Cần câu — nâng cấp bằng 😺 */}
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/20 bg-amber-500/5 px-3 py-2.5">
          <span className="text-xs font-bold text-amber-800 dark:text-amber-200">🎣 Cần câu:</span>
          {ROD_TIERS.map((t, i) => {
            const owned = i <= Math.round(data.fishRod ?? 0);
            const isNext = i === Math.round(data.fishRod ?? 0) + 1;
            const afford = data.game.catCoins >= t.price;
            return (
              <button
                key={t.name}
                type="button"
                disabled={!isNext || !afford}
                onClick={() => {
                  update((d) => buyRod(d, i));
                  toast.success(`🎣 Nâng cấp ${t.emoji} ${t.name}! ${t.desc}`);
                }}
                title={
                  owned
                    ? `${t.name} — ${t.desc}`
                    : isNext
                      ? `Mua ${t.name} — ${t.price} 😺`
                      : "Nâng tuần tự từng bậc"
                }
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all ${
                  owned
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-800 dark:text-amber-200"
                    : isNext && afford
                      ? "border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20"
                      : "border-white/10 bg-white/5 text-slate-400 opacity-60 cursor-not-allowed"
                }`}
              >
                <span>{t.emoji}</span>
                {t.name}
                {!owned && <span className="text-amber-600 dark:text-amber-400">{t.price}😺</span>}
                {owned && <span className="text-emerald-600 dark:text-emerald-400">✓</span>}
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right text-[10px] leading-tight text-slate-500 dark:text-slate-400">
              <p>
                {rod.emoji} {rod.name} — {rodStats.cooldownSec}s · may mắn ×
                {rodStats.luck.toFixed(2)}
              </p>
              {(data.rodEnchant?.affixes.length ?? 0) > 0 && (
                <p className="mt-0.5 flex flex-wrap justify-end gap-1">
                  {data.rodEnchant!.affixes.map((id) => (
                    <span
                      key={id}
                      className="rounded-full border border-fuchsia-400/40 bg-fuchsia-500/15 px-1.5 py-px font-bold text-fuchsia-700 dark:text-fuchsia-300"
                      title={ROD_AFFIXES[id]!.desc}
                    >
                      {ROD_AFFIXES[id]!.icon} {ROD_AFFIXES[id]!.name}
                    </span>
                  ))}
                </p>
              )}
            </div>
            <RodRadar stats={rodStats} />
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          {/* Pond scene */}
          <div className="relative overflow-hidden rounded-2xl border border-sky-900/10 dark:border-white/5 bg-gradient-to-b from-sky-200 via-cyan-300 to-blue-400 dark:from-[#123a5e] dark:via-[#0f4c81] dark:to-[#082f54] h-64">
            {/* reeds & lilypads */}
            <span className="absolute bottom-3 left-4 text-2xl" aria-hidden>
              🌾
            </span>
            <span className="absolute bottom-4 left-10 text-xl" aria-hidden>
              🌿
            </span>
            <span className="absolute bottom-6 right-16 text-xl" aria-hidden>
              🪷
            </span>
            <span className="absolute bottom-3 right-8 text-lg" aria-hidden>
              🪨
            </span>
            <span className="absolute top-4 left-6 text-sm opacity-70" aria-hidden>
              ☁️
            </span>
            {/* thời tiết trong ngày */}
            <span
              className="absolute top-3 left-1/2 -translate-x-1/2 text-3xl drop-shadow"
              title={WEATHER_META[day.weather].name}
              aria-label={WEATHER_META[day.weather].name}
            >
              {WEATHER_META[day.weather].emoji}
            </span>
            {day.event && (
              <span
                className="absolute top-3 right-10 animate-pulse text-lg"
                title={EVENT_META[day.event].name}
                aria-hidden
              >
                {EVENT_META[day.event].emoji}
              </span>
            )}
            <span className="absolute top-8 right-10 text-sm opacity-60" aria-hidden>
              ☁️
            </span>
            <span className="absolute top-3 right-24 text-xs opacity-50" aria-hidden>
              🐦
            </span>

            {/* bobber */}
            <div
              className={`absolute left-1/2 top-[46%] -translate-x-1/2 transition-all duration-300 ${
                phase === "waiting" ? "animate-bounce" : ""
              }`}
              data-testid="fishing-bobber"
            >
              <span className="block text-4xl leading-none" aria-hidden>
                {phase === "caught" ? "🎣" : "🎣"}
              </span>
              <span className="absolute -bottom-1 left-1/2 h-1.5 w-8 -translate-x-1/2 rounded-full bg-red-500/80" />
            </div>
            {phase === "waiting" && (
              <span className="absolute left-[58%] top-[38%] animate-ping text-lg" aria-hidden>
                💧
              </span>
            )}
            {phase === "caught" && catchFish && (
              <span className="absolute left-[56%] top-[30%] animate-bounce text-5xl" aria-hidden>
                {catchFish.emoji}
              </span>
            )}

            {/* caught fish card */}
            {phase === "caught" && catchFish && (
              <div className="absolute inset-x-3 bottom-3 rounded-xl border border-white/40 bg-white/85 dark:bg-slate-900/85 p-3 text-center backdrop-blur-sm">
                <p className="text-3xl leading-none">{catchFish.emoji}</p>
                <p className="mt-1 text-sm font-bold">
                  {catchFish.name}
                  {catchFish.size ? ` · ${catchFish.size}cm` : ""}
                </p>
                {catchFish.mutation && (
                  <p className="text-[11px] font-extrabold text-amber-600 dark:text-amber-300">
                    {FISH_MUTATIONS[catchFish.mutation].emoji}{" "}
                    {FISH_MUTATIONS[catchFish.mutation].name} ×
                    {FISH_MUTATIONS[catchFish.mutation].mult}
                  </p>
                )}
                <p className={`text-[11px] font-semibold ${RARITY_META[catchFish.rarity].text}`}>
                  {RARITY_META[catchFish.rarity].label} · +{fishPrice(catchFish)} 😺 (×
                  {coinMult}) hoặc cho pet ăn
                </p>
                {catchFish.material && (
                  <p className="text-[11px] text-purple-600 dark:text-purple-300">
                    🎁 Kèm {MATERIALS[catchFish.material].emoji}{" "}
                    {MATERIALS[catchFish.material].name}
                  </p>
                )}
                <div className="mt-2 flex justify-center gap-2">
                  <Button size="sm" className="h-7 text-xs" onClick={keepCatch}>
                    🪣 Vào kho
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => {
                      if (catchFish) {
                        handleFeed(catchFish);
                        setCatchFish(null);
                        setPhase("idle");
                      }
                    }}
                  >
                    <Drumstick className="mr-1 h-3 w-3" /> Cho pet ăn
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={releaseCatch}>
                    Thả
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Controls + bucket */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <Button
                size="lg"
                className="h-12 flex-1 rounded-2xl text-sm font-bold"
                onClick={cast}
                disabled={phase === "waiting" || cooldownLeft > 0 || locked}
              >
                <Waves className="mr-2 h-4 w-4" />
                {phase === "waiting"
                  ? "Đợi cá cắn…"
                  : locked
                    ? `🔒 ${zoneDef.name} — cần ${zoneDef.unlockFish} cá`
                    : cooldownLeft > 0
                      ? `Câu lại sau ${cooldownLeft}s`
                      : `🎣 Câu cá — ${zoneDef.name}`}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              🧪 {casts} lần câu · {inv.length}/{FISH_INV_MAX} cá trong kho
              {biggest ? ` · To nhất: ${biggest.emoji} ${biggest.name}` : ""}
            </p>

            <div className="max-h-64 flex-1 space-y-2 overflow-y-auto pr-1">
              {inv.length === 0 ? (
                <div className="flex h-full min-h-28 flex-col items-center justify-center rounded-2xl border border-dashed border-sky-300/60 dark:border-sky-500/30 py-6 text-center">
                  <Fish className="mb-1 h-6 w-6 text-sky-400/60" />
                  <p className="text-xs text-muted-foreground">
                    Kho đang trống — câu cá rồi bấm "Giữ lại" nhé! (tối đa {FISH_INV_MAX} con)
                  </p>
                </div>
              ) : (
                inv.map((f, i) => (
                  <div
                    key={f.id ?? `${f.name}-${i}`}
                    className={`group flex items-center justify-between gap-2 rounded-xl border ${RARITY_META[f.rarity].ring} bg-white/70 dark:bg-white/[0.03] p-2.5 backdrop-blur-sm`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xl leading-none">{f.emoji}</span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          {f.name}
                          {f.size ? ` · ${f.size}cm` : ""}
                          {f.mutation ? ` ${FISH_MUTATIONS[f.mutation].emoji}` : ""}
                        </p>
                        <p className={`text-[10px] font-medium ${RARITY_META[f.rarity].text}`}>
                          {RARITY_META[f.rarity].label} · {fishPrice(f)} 😺 · pet +
                          {f.petXp + Math.floor((f.size ?? 0) / 25)} XP
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-xs"
                        onClick={() => sellOne(f)}
                        title={`Bán ${(fishPrice(f) * Math.round(totalCoinMult * 100)) / 100} 😺`}
                      >
                        💰
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-xs"
                        onClick={() => handleFeed(f)}
                        title="Cho pet ăn con này"
                      >
                        <Drumstick className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-1.5 text-xs text-slate-400 hover:text-red-500"
                        onClick={() => releaseOne(f)}
                        title="Thả cá này về biển"
                      >
                        ✕
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {FISH_TABLE.some((f) => f.rarity === "legendary") && (
              <p className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400/80">
                <Trophy className="h-3.5 w-3.5" />
                Bí mật: ai biết được con gì đang cắn câu…? 🐉
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
