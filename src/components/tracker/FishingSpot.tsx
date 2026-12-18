import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { useTracker } from "@/lib/tracker/store";
import {
  biteDelay,
  canCast,
  CAST_COOLDOWN_MS,
  feedCatch,
  FISH_TABLE,
  pickCatch,
  RARITY_META,
  sellCatch,
  sellValue,
  type FishSpec,
} from "@/lib/tracker/fishing";
import { MATERIALS } from "@/lib/tracker/extras";
import { Button } from "@/components/ui/button";
import { Fish, Waves, Coins, Drumstick, Trophy } from "lucide-react";

/**
 * "Đầm Câu Cá" — a cozy pond where the pet fishes alongside you. Cast → wait
 * for the bobber to dip → sell the catch for 😺 or feed it to the pet.
 * Always mounted (hidden off-tab) so the bucket and bite timers survive
 * navigation. All game rules live in lib/tracker/fishing.ts (pure + tested).
 */
export function FishingSpot({ hidden = false }: { hidden?: boolean } = {}) {
  const { data, update } = useTracker();
  const [phase, setPhase] = useState<"idle" | "waiting" | "caught">("idle");
  const [catchFish, setCatchFish] = useState<FishSpec | null>(null);
  // Bucket survives unmounts (map overlays, tab switches) via sessionStorage.
  const [bucket, setBucket] = useState<FishSpec[]>(() => {
    try {
      const raw = sessionStorage.getItem("ppr-fishing-bucket");
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as FishSpec[]) : [];
    } catch {
      return [];
    }
  });
  const [casts, setCasts] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  useEffect(() => {
    try {
      sessionStorage.setItem("ppr-fishing-bucket", JSON.stringify(bucket));
    } catch {
      /* storage full/blocked — bucket stays in memory */
    }
  }, [bucket]);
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
    if (!canCast(lastCastAt.current, now) || phase === "waiting") return;
    lastCastAt.current = now;
    setCasts((c) => c + 1);
    setPhase("waiting");
    setCatchFish(null);
    setCooldownLeft(Math.ceil(CAST_COOLDOWN_MS / 1000));
    biteTimer.current = window.setTimeout(() => {
      const fish = pickCatch();
      setCatchFish(fish);
      setPhase("caught");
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
    }, biteDelay());
  };

  const keepCatch = () => {
    if (!catchFish) return;
    setBucket((b) => [...b, catchFish]);
    setCatchFish(null);
    setPhase("idle");
  };

  const releaseCatch = () => {
    setCatchFish(null);
    setPhase("idle");
  };

  const handleSellAll = () => {
    if (!bucket.length) return;
    const coins = sellValue(bucket);
    update((d) => sellCatch(d, bucket));
    toast.success(`💰 Bán ${bucket.length} con cá được +${coins} 😺!`);
    setBucket([]);
  };

  const handleFeed = (fish: FishSpec) => {
    let evolved = false;
    update((d) => {
      const r = feedCatch(d, fish);
      evolved = r.evolved;
      return r.data;
    });
    setBucket((b) => b.filter((f) => f !== fish));
    toast.success(
      evolved
        ? `🐾 Pet ăn ${fish.emoji} ${fish.name} và TIẾN HÓA! ✨`
        : `🐾 Pet ăn ${fish.emoji} ${fish.name} — no và vui hơn!`,
    );
  };

  const biggest = bucket.reduce<FishSpec | null>(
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
              </div>
              <p className="text-xs text-sky-950/70 dark:text-sky-200/60">
                Câu cá cùng pet — bán lấy 😺 hoặc cho pet ăn no & lên cấp!
              </p>
            </div>
          </div>
          {bucket.length > 0 && (
            <Button
              onClick={handleSellAll}
              className="rounded-full border border-amber-400/40 bg-gradient-to-r from-amber-500 to-orange-500 px-5 text-xs font-semibold text-white shadow-lg shadow-amber-900/30 hover:from-amber-400 hover:to-orange-400"
            >
              <Coins className="mr-1.5 h-3.5 w-3.5" />
              Bán tất cả ({bucket.length}) +{sellValue(bucket)} 😺
            </Button>
          )}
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
                <p className="mt-1 text-sm font-bold">{catchFish.name}</p>
                <p className={`text-[11px] font-semibold ${RARITY_META[catchFish.rarity].text}`}>
                  {RARITY_META[catchFish.rarity].label} · +{catchFish.coins} 😺 hoặc cho pet ăn
                </p>
                {catchFish.material && (
                  <p className="text-[11px] text-purple-600 dark:text-purple-300">
                    🎁 Kèm {MATERIALS[catchFish.material].emoji}{" "}
                    {MATERIALS[catchFish.material].name}
                  </p>
                )}
                <div className="mt-2 flex justify-center gap-2">
                  <Button size="sm" className="h-7 text-xs" onClick={keepCatch}>
                    🪣 Giữ lại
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
                disabled={phase === "waiting" || cooldownLeft > 0}
              >
                <Waves className="mr-2 h-4 w-4" />
                {phase === "waiting"
                  ? "Đợi cá cắn…"
                  : cooldownLeft > 0
                    ? `Câu lại sau ${cooldownLeft}s`
                    : "🎣 Câu cá"}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              🧪 {casts} lần câu · {bucket.length} cá trong xô
              {biggest ? ` · To nhất: ${biggest.emoji} ${biggest.name}` : ""}
            </p>

            <div className="max-h-64 flex-1 space-y-2 overflow-y-auto pr-1">
              {bucket.length === 0 ? (
                <div className="flex h-full min-h-28 flex-col items-center justify-center rounded-2xl border border-dashed border-sky-300/60 dark:border-sky-500/30 py-6 text-center">
                  <Fish className="mb-1 h-6 w-6 text-sky-400/60" />
                  <p className="text-xs text-muted-foreground">
                    Xô đang trống — câu cá rồi bấm "Giữ lại" nhé!
                  </p>
                </div>
              ) : (
                bucket.map((f, i) => (
                  <div
                    key={`${f.name}-${i}`}
                    className={`group flex items-center justify-between gap-2 rounded-xl border ${RARITY_META[f.rarity].ring} bg-white/70 dark:bg-white/[0.03] p-2.5 backdrop-blur-sm`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-xl leading-none">{f.emoji}</span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{f.name}</p>
                        <p className={`text-[10px] font-medium ${RARITY_META[f.rarity].text}`}>
                          {RARITY_META[f.rarity].label} · {f.coins} 😺 · pet +{f.petXp} XP
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 shrink-0 text-xs"
                      onClick={() => handleFeed(f)}
                      title="Cho pet ăn con này"
                    >
                      <Drumstick className="h-3.5 w-3.5" />
                    </Button>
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
