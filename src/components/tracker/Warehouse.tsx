import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTracker } from "@/lib/tracker/store";
import { dateStr } from "@/lib/tracker/model";
import {
  claimFishQuests,
  effectiveRodStats,
  EVENT_META,
  feedCatch,
  fishingDayFor,
  FISH_MUTATIONS,
  fishPrice,
  RARITY_META,
  releaseFish,
  removeFishInv,
  sellCatch,
  sellValue,
  type CaughtFish,
} from "@/lib/tracker/fishing";
import { CONSUMABLES } from "@/lib/tracker/gamify";
import { MATERIALS, MATERIAL_IDS } from "@/lib/tracker/extras";
import { fishInvCapacity } from "@/lib/tracker/kingdom";
import { bumpReleaseStreak } from "@/lib/useStickyState";
import { Boxes, Coins, Drumstick, Package, Trash2 } from "lucide-react";

type SortMode = "value" | "size" | "newest";

const SORTS: Array<{ id: SortMode; label: string }> = [
  { id: "value", label: "💰 Giá trị" },
  { id: "size", label: "🐋 To nhất" },
  { id: "newest", label: "🆕 Mới câu" },
];

/**
 * Kho Vật Tư — node riêng trong Vương quốc. Chứa toàn bộ đồ chơi sắm được:
 * kho cá (bán/cho pet ăn/thả từng con), nguyên liệu chế tạo, đồ pet.
 * Thiết kế section-based để sau này thêm "tab đồ mới" chỉ cần thêm 1 section.
 */
export function Warehouse() {
  const { data, update } = useTracker();
  const [sort, setSort] = useState<SortMode>("value");
  const inv = useMemo(() => data.fishInv ?? [], [data.fishInv]);
  const invMax = fishInvCapacity(data);

  const day = fishingDayFor(dateStr());
  const totalCoinMult =
    (day.event ? EVENT_META[day.event].coinMult : 1) * effectiveRodStats(data).coinMult;

  const sorted = useMemo(() => {
    const arr = [...inv];
    if (sort === "value")
      arr.sort((a, b) => sellValue([b], totalCoinMult) - sellValue([a], totalCoinMult));
    else if (sort === "size") arr.sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
    else arr.reverse(); // newest first — kho append cuối mảng
    return arr;
  }, [inv, sort, totalCoinMult]);

  const materials = data.inventory.materials;
  const petItems = Object.entries(data.inventory.items).filter(([, n]) => n > 0);
  const totalValue = sellValue(inv, totalCoinMult);

  const sellOne = (fish: CaughtFish) => {
    const coins = sellValue([fish], totalCoinMult);
    update((d) => removeFishInv(sellCatch(d, [fish], { coinMult: totalCoinMult }), fish));
    toast.success(`💰 Bán ${fish.emoji} ${fish.name} +${coins} 😺`);
  };

  const feedOne = (fish: CaughtFish) => {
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

  const releaseOne = (fish: CaughtFish) => {
    let coins = 0;
    let milestone: number | null = null;
    update((d) => {
      const r = releaseFish(d, fish);
      coins = r.coins;
      milestone = r.conservationMilestone;
      return removeFishInv(r.data, fish);
    });
    const streak = bumpReleaseStreak();
    toast.success(
      `🌊 Thả ${fish.emoji} ${fish.name} về biển` +
        (coins > 0 ? ` +${coins} 😺` : "") +
        (milestone ? ` · 🏆 Mốc bảo tồn ${milestone} cá!` : "") +
        (streak > 0 ? ` · 🔥 xả cá ×${streak} — câu nhanh hơn` : ""),
      { duration: 3500 },
    );
  };

  const sellAll = () => {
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

  return (
    <section className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-b from-amber-50/90 via-orange-50/50 to-amber-100/40 dark:from-[#1c1305] dark:via-[#171006] dark:to-[#0d0803] p-5 text-foreground dark:text-white shadow-2xl">
      <div className="space-y-5">
        {/* ======== Header + tổng quan ======== */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-100 dark:bg-amber-950/50">
              <Boxes className="h-5 w-5 text-amber-600 dark:text-amber-300" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Kho Vật Tư</h2>
              <p className="text-[11px] text-muted-foreground">
                {inv.length}/{invMax} cá · tổng giá trị kho ~{totalValue} 😺
                {totalCoinMult > 1 ? " (đang có hệ số bán ×" + totalCoinMult.toFixed(2) + ")" : ""}
              </p>
            </div>
          </div>
          {inv.length > 0 && (
            <Button
              onClick={sellAll}
              className="rounded-full border border-amber-400/40 bg-gradient-to-r from-amber-500 to-orange-500 px-5 text-xs font-semibold text-white shadow-lg shadow-amber-900/30 hover:from-amber-400 hover:to-orange-400"
            >
              <Coins className="mr-1.5 h-3.5 w-3.5" />
              Bán tất cả ({inv.length}) +{totalValue} 😺
            </Button>
          )}
        </div>

        {/* ======== Kho cá ======== */}
        <section className="rounded-2xl border border-sky-400/20 bg-sky-500/5 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              🐟 Kho Cá{" "}
              <span className="text-xs font-medium text-muted-foreground">
                ({inv.length}/{invMax})
              </span>
            </h3>
            {inv.length > 1 && (
              <div className="flex gap-1">
                {SORTS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSort(s.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      sort === s.id
                        ? "border-sky-400 bg-sky-500/20 text-sky-800 dark:text-sky-200"
                        : "border-white/15 bg-white/5 text-slate-500 hover:bg-white/10"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {inv.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sky-300/60 dark:border-sky-500/30 py-10 text-center">
              <Package className="mb-2 h-8 w-8 text-sky-400/60" />
              <p className="text-sm text-muted-foreground">
                Kho cá đang trống — sang <b>Bến Cá</b> 🎣 câu rồi bấm "Vào kho" nhé!
              </p>
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {sorted.map((f, i) => (
                <div
                  key={f.id ?? `${f.name}-${i}`}
                  className={`flex items-center gap-3 rounded-xl border ${RARITY_META[f.rarity].ring} bg-white/70 dark:bg-white/[0.04] p-3`}
                >
                  <span className="text-3xl leading-none">{f.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">
                      {f.name}
                      {f.size ? ` · ${f.size}cm` : ""}
                      {f.mutation ? ` ${FISH_MUTATIONS[f.mutation].emoji}` : ""}
                    </p>
                    <p className={`text-[11px] font-semibold ${RARITY_META[f.rarity].text}`}>
                      {RARITY_META[f.rarity].label} · bán{" "}
                      {Math.round(sellValue([f], totalCoinMult))} 😺 · pet +
                      {f.petXp + Math.floor((f.size ?? 0) / 25)} XP
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <Button
                      size="sm"
                      className="h-7 px-2 text-[11px] font-bold"
                      onClick={() => sellOne(f)}
                      title={`Bán ${Math.round(sellValue([f], totalCoinMult))} 😺`}
                    >
                      💰 Bán
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => feedOne(f)}
                      title="Cho pet ăn con này"
                    >
                      <Drumstick className="mr-1 h-3 w-3" /> Pet
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-slate-400 hover:text-red-500"
                      onClick={() => releaseOne(f)}
                      title="Thả cá này về biển"
                    >
                      <Trash2 className="h-3 w-3" /> Thả
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ======== Nguyên liệu chế tạo ======== */}
        <section className="rounded-2xl border border-purple-400/20 bg-purple-500/5 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">🧪 Nguyên liệu chế tạo</h3>
          <div className="grid grid-cols-3 gap-2.5">
            {MATERIAL_IDS.map((id) => {
              const m = MATERIALS[id];
              const n = materials[id] ?? 0;
              return (
                <div
                  key={id}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 ${
                    n > 0
                      ? "border-purple-400/30 bg-white/60 dark:bg-white/[0.05]"
                      : "border-white/10 bg-white/40 dark:bg-white/[0.02] opacity-60"
                  }`}
                >
                  <span className="text-2xl">{m.emoji}</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">{m.name}</p>
                    <p className="text-sm font-extrabold text-purple-700 dark:text-purple-300">
                      ×{n}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Nguyên liệu rơi ra từ boss, expedition và một số loài cá đặc biệt — dùng chế tạo ở{" "}
            <b>Lò Rèn</b> ⚒️
          </p>
        </section>

        {/* ======== Đồ pet & tiêu hao ======== */}
        <section className="rounded-2xl border border-emerald-400/20 bg-emerald-500/5 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">🎒 Đồ pet & tiêu hao</h3>
          {petItems.length === 0 && data.inventory.freezes <= 0 ? (
            <p className="text-xs text-muted-foreground">
              Chưa có đồ nào — mua ở <b>Chợ</b> 🛒 hoặc <b>PetShop</b>.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {petItems.map(([id, n]) => {
                const c = CONSUMABLES[id];
                return (
                  <div
                    key={id}
                    className="flex items-center gap-2.5 rounded-xl border border-emerald-400/25 bg-white/60 p-2.5 dark:bg-white/[0.05]"
                  >
                    <span className="text-2xl">{c?.emoji ?? "🎁"}</span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{c?.name ?? id}</p>
                      <p className="text-[11px] text-muted-foreground">
                        ×{n}
                        {c && c.hunger + c.happiness > 0
                          ? ` · no +${c.hunger} vui +${c.happiness}`
                          : ""}
                      </p>
                    </div>
                  </div>
                );
              })}
              {data.inventory.freezes > 0 && (
                <div className="flex items-center gap-2.5 rounded-xl border border-sky-400/25 bg-white/60 p-2.5 dark:bg-white/[0.05]">
                  <span className="text-2xl">🧊</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">Bảo vệ streak</p>
                    <p className="text-[11px] text-muted-foreground">×{data.inventory.freezes}</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
