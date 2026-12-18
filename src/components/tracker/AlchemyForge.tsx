import { useState } from "react";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { useTracker } from "@/lib/tracker/store";
import {
  canCraft,
  payRecipe,
  pickMaterial,
  RECIPES,
  type Recipe,
  type MaterialId,
  MATERIALS,
  MATERIAL_IDS,
} from "@/lib/tracker/extras";
import { forgeBonusYield } from "@/lib/tracker/kingdom";
import { ACCESSORY_SLOT } from "@/lib/tracker/gamify";
import {
  canEnchant,
  effectiveRodStats,
  enchantRod,
  ENCHANT_COIN_COST,
  ENCHANT_COST,
  rodTier,
  ROD_AFFIXES,
  type RodAffixId,
} from "@/lib/tracker/fishing";
import { celebrate } from "@/lib/tracker/effects";
import { Button } from "@/components/ui/button";
import { Sparkles, Hammer, Check, Lock, Flame } from "lucide-react";

// 3x3 layout patterns for each recipe (indices 0..8)
const RECIPE_GRIDS: Record<string, Record<number, MaterialId>> = {
  freeze: {
    1: "mysticHerb",
    4: "starShard",
    7: "mysticHerb",
  },
  wings: {
    0: "magicFeather",
    2: "magicFeather",
    4: "starShard",
  },
  elixir: {
    1: "magicFeather",
    4: "starShard",
    7: "mysticHerb",
  },
};

export function AlchemyForge() {
  const { data, update } = useTracker();
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>("freeze");
  const [isBlasting, setIsBlasting] = useState(false);

  const materials = data.inventory.materials;
  const pet = data.petState;

  const selectedRecipe = RECIPES.find((r) => r.id === selectedRecipeId) ?? RECIPES[0]!;

  const hasMaterials = canCraft(materials, selectedRecipe);
  const alreadyOwned =
    "accessory" in selectedRecipe.result &&
    pet.ownedAccessories.includes(selectedRecipe.result.accessory);

  const activePattern = RECIPE_GRIDS[selectedRecipeId] || {};

  const handleTransmute = () => {
    if (!hasMaterials) {
      toast.error("Chưa đủ nguyên liệu luyện kim trong túi đồ!");
      return;
    }
    if (alreadyOwned) {
      toast("Bạn đã sở hữu bảo vật này rồi ✨");
      return;
    }

    setIsBlasting(true);

    // Golden blast effect
    try {
      void confetti({
        particleCount: 90,
        spread: 80,
        origin: { y: 0.6 },
        colors: ["#fbbf24", "#f59e0b", "#d97706", "#fef08a", "#ffffff"],
      });
    } catch {
      /* ignore */
    }
    celebrate();

    const yieldBonus = forgeBonusYield(data);
    update((d) => {
      const invMaterials = payRecipe(d.inventory.materials, selectedRecipe);
      for (let i = 0; i < yieldBonus; i++) {
        const id = pickMaterial();
        invMaterials[id] = (invMaterials[id] ?? 0) + 1;
      }
      const inventory = { ...d.inventory, materials: invMaterials };

      if ("freezes" in selectedRecipe.result) {
        return {
          ...d,
          inventory: {
            ...inventory,
            freezes: inventory.freezes + selectedRecipe.result.freezes,
          },
        };
      }

      if ("accessory" in selectedRecipe.result) {
        const ac = selectedRecipe.result.accessory;
        return {
          ...d,
          inventory,
          petState: {
            ...d.petState,
            ownedAccessories: [...d.petState.ownedAccessories, ac],
            accessories: { ...d.petState.accessories, [ACCESSORY_SLOT[ac]]: ac },
          },
        };
      }

      if ("petXp" in selectedRecipe.result) {
        return {
          ...d,
          inventory,
          petState: {
            ...d.petState,
            petXp: d.petState.petXp + selectedRecipe.result.petXp,
          },
        };
      }

      return { ...d, inventory };
    });

    toast.success(
      `✨ Luyện kim thành công: ${selectedRecipe.emoji} ${selectedRecipe.name}!` +
        (yieldBonus > 0 ? ` (+${yieldBonus} nguyên liệu thưởng cấp Lò Rèn)` : ""),
    );
    setTimeout(() => setIsBlasting(false), 800);
  };

  return (
    <section className="relative overflow-hidden alchemy-forge-shell rounded-3xl border border-amber-500/30 bg-gradient-to-b from-amber-50/90 via-orange-50/50 to-amber-100/30 dark:from-[#1c1305] dark:via-[#120b02] dark:to-[#0a0601] p-6 text-foreground dark:text-white shadow-2xl transition-colors">
      {/* Golden Blast Ambient Glow */}
      <div
        aria-hidden
        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-all duration-700 ${
          isBlasting
            ? "h-96 w-96 bg-amber-400/40 animate-pulse scale-125"
            : "h-64 w-64 bg-amber-500/10 dark:bg-amber-600/10"
        }`}
      />

      <div className="relative z-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-500/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-100/80 dark:bg-amber-950/60 shadow-[0_0_20px_rgba(245,158,11,0.25)]">
              <Hammer
                className={`h-6 w-6 text-amber-700 dark:text-amber-300 ${isBlasting ? "animate-bounce" : ""}`}
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-foreground dark:text-white">
                  Lò Luyện Kim 3x3 (Alchemy Forge)
                </h2>
                <span className="rounded-full border border-amber-400/30 bg-amber-500/15 dark:bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  Golden Blast
                </span>
              </div>
              <p className="text-xs text-amber-950/75 dark:text-amber-200/60">
                Sắp xếp nguyên liệu vào ma trận 3×3 để rèn giáp bảo vệ và trang bị thần thoại cho
                thú cưng.
              </p>
            </div>
          </div>

          {/* Current Materials Wallet */}
          <div className="flex items-center gap-2 rounded-2xl border border-amber-900/10 dark:border-white/10 bg-white/80 dark:bg-white/5 px-4 py-2 text-xs shadow-sm">
            {MATERIAL_IDS.map((m) => (
              <div key={m} className="flex items-center gap-1">
                <span>{MATERIALS[m].emoji}</span>
                <span className="font-bold text-foreground dark:text-white/90">
                  {materials[m] || 0}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Main Forge Interface */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12 items-center">
          {/* Left Column: Recipe Selection */}
          <div className="lg:col-span-5 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300/80">
              Công thức rèn ({RECIPES.length})
            </span>

            <div className="space-y-2">
              {RECIPES.map((r) => {
                const active = selectedRecipeId === r.id;
                const can = canCraft(materials, r);
                const owned =
                  "accessory" in r.result && pet.ownedAccessories.includes(r.result.accessory);

                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRecipeId(r.id)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-all flex items-center justify-between gap-3 ${
                      active
                        ? "border-amber-500 bg-amber-100/90 dark:border-amber-400 dark:bg-amber-500/20 shadow-md"
                        : "border-amber-900/10 dark:border-white/10 bg-white/70 dark:bg-white/5 hover:border-amber-300 dark:hover:border-white/20 hover:bg-white dark:hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{r.emoji}</span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-foreground dark:text-white">
                            {r.name}
                          </span>
                          {owned && (
                            <span className="rounded bg-emerald-500/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 px-1.5 py-0.2 text-[10px] font-bold">
                              Đã có
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs">
                          {Object.entries(r.cost).map(([k, count]) => {
                            if (!count) return null;
                            const have = materials[k as MaterialId] || 0;
                            const enough = have >= count;
                            return (
                              <span
                                key={k}
                                className={
                                  enough
                                    ? "text-amber-900 dark:text-amber-200 font-medium"
                                    : "text-destructive font-medium"
                                }
                              >
                                {MATERIALS[k as MaterialId].emoji} {have}/{count}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center">
                      {owned ? (
                        <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : can ? (
                        <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400 animate-pulse" />
                      ) : (
                        <Lock className="h-4 w-4 text-muted-foreground dark:text-white/30" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: 3x3 Alchemy Matrix & Transmute Action */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center p-4 rounded-3xl border border-amber-500/20 bg-amber-50/60 dark:bg-amber-950/20 backdrop-blur-sm">
            <div className="relative mb-6">
              {/* Central Alchemical Runes Ring */}
              <div
                aria-hidden
                className={`absolute inset-0 -m-6 rounded-full border border-dashed border-amber-400/40 dark:border-amber-400/30 transition-transform duration-1000 ${
                  isBlasting ? "animate-spin scale-110 border-amber-500" : ""
                }`}
              />

              {/* 3x3 Grid */}
              <div className="relative grid grid-cols-3 gap-3 p-2">
                {Array.from({ length: 9 }, (_, index) => {
                  const mat = activePattern[index];
                  const hasSlotMat = mat ? (materials[mat] || 0) > 0 : false;

                  return (
                    <div
                      key={index}
                      className={`relative flex h-20 w-20 sm:h-24 sm:w-24 flex-col items-center justify-center rounded-2xl border transition-all duration-300 ${
                        mat
                          ? hasSlotMat
                            ? "border-amber-400/80 bg-amber-100/90 dark:bg-amber-500/20 shadow-[0_0_15px_rgba(245,158,11,0.2)] scale-100"
                            : "border-destructive/40 bg-destructive/10"
                          : "border-amber-900/10 dark:border-white/5 bg-amber-900/5 dark:bg-black/30"
                      } ${isBlasting && mat ? "animate-pulse border-amber-400 scale-105" : ""}`}
                    >
                      {mat ? (
                        <>
                          <span className="text-3xl sm:text-4xl drop-shadow">
                            {MATERIALS[mat].emoji}
                          </span>
                          <span className="mt-1 text-[10px] font-bold text-amber-950 dark:text-amber-200/90">
                            {MATERIALS[mat].name}
                          </span>
                        </>
                      ) : (
                        <div className="h-2 w-2 rounded-full bg-amber-950/20 dark:bg-white/10" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action Transmute Button */}
            <div className="flex flex-col items-center gap-2">
              <Button
                size="lg"
                disabled={!hasMaterials || alreadyOwned || isBlasting}
                onClick={handleTransmute}
                className={`h-12 rounded-full px-8 text-sm font-bold shadow-xl transition-all duration-300 ${
                  hasMaterials && !alreadyOwned
                    ? "border border-amber-400 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-amber-950 hover:from-amber-400 hover:to-yellow-400 shadow-amber-500/30 hover:scale-105"
                    : "border-amber-900/10 dark:border-white/10 bg-amber-900/5 dark:bg-white/10 text-muted-foreground dark:text-white/40 cursor-not-allowed"
                }`}
              >
                <Flame className="mr-2 h-4 w-4 fill-current" />
                {alreadyOwned
                  ? "Đã sở hữu bảo vật này"
                  : hasMaterials
                    ? `Kích hoạt Luyện Kim: ${selectedRecipe.name}`
                    : "Thiếu nguyên liệu"}
              </Button>
              <p className="text-[11px] text-amber-950/70 dark:text-amber-200/50">
                Hiệu ứng ánh vàng (Golden Blast) sẽ kích hoạt khi hoàn thành công thức.
              </p>
            </div>
          </div>
        </div>

        {/* ======== Phù phép Cần câu ======== */}
        <RodEnchantCard />
      </div>
    </section>
  );
}

/** Card phù phép cần câu câu cá — tốn nguyên liệu lò rèn + 😺, affix ngẫu nhiên. */
function RodEnchantCard() {
  const { data, update } = useTracker();
  const rod = rodTier(data);
  const stats = effectiveRodStats(data);
  const affixes = data.rodEnchant?.affixes ?? [];
  const afford = canEnchant(data);
  const m = data.inventory.materials;

  const doEnchant = () => {
    let result: RodAffixId[] = [];
    update((d) => {
      const next = enchantRod(d);
      if (next !== d) result = next.rodEnchant?.affixes ?? [];
      return next;
    });
    if (result.length) {
      celebrate();
      toast.success(
        `✨ Phù phép thành công! ${result.map((id) => `${ROD_AFFIXES[id]!.icon} ${ROD_AFFIXES[id]!.name}`).join(" · ")}`,
      );
    } else {
      toast.error("Thiếu nguyên liệu hoặc 😺 để phù phép!");
    }
  };

  return (
    <div className="relative z-10 mt-6 rounded-2xl border border-sky-400/25 bg-sky-50/60 dark:bg-sky-950/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground dark:text-white">🎣 Phù phép Cần câu</h3>
          <p className="text-[11px] text-sky-950/70 dark:text-sky-200/60">
            {rod.emoji} {rod.name} — affix ngẫu nhiên cộng dồn vào chỉ số cần. Phù phép lại sẽ
            <span className="font-semibold"> thay thế</span> affix cũ.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span className="rounded-full bg-white/70 dark:bg-white/10 px-2 py-1">
            ⭐ {m.starShard ?? 0}/{ENCHANT_COST.starShard}
          </span>
          <span className="rounded-full bg-white/70 dark:bg-white/10 px-2 py-1">
            🌿 {m.mysticHerb ?? 0}/{ENCHANT_COST.mysticHerb}
          </span>
          <span className="rounded-full bg-white/70 dark:bg-white/10 px-2 py-1">
            😺 {data.game.catCoins}/{ENCHANT_COIN_COST}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {affixes.length === 0 ? (
          <span className="text-xs text-muted-foreground dark:text-sky-200/50">
            Cần chưa có affix nào — phù phép để nhận 1-3 nội tại ngẫu nhiên!
          </span>
        ) : (
          affixes.map((id) => {
            const a = ROD_AFFIXES[id]!;
            return (
              <span
                key={id}
                className="flex items-center gap-1.5 rounded-full border border-fuchsia-400/40 bg-fuchsia-500/15 px-2.5 py-1 text-[11px] font-bold text-fuchsia-800 dark:text-fuchsia-200"
                title={a.desc}
              >
                {a.icon} {a.name}
                <span className="font-normal opacity-70">{a.desc}</span>
              </span>
            );
          })
        )}
        <Button
          size="sm"
          onClick={doEnchant}
          disabled={!afford}
          className="ml-auto rounded-full border border-amber-400/50 bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-xs font-bold text-white shadow-lg shadow-amber-900/20 hover:from-amber-400 hover:to-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Sparkles className="mr-1 h-3.5 w-3.5" />
          {affixes.length ? "⚗️ Phù phép lại" : "✨ Phù phép cần"}
        </Button>
      </div>

      {/* Chỉ số hiện tại */}
      <p className="mt-2 text-[10px] text-sky-950/60 dark:text-sky-200/50">
        Chỉ số hiệu lực: ⏱ {stats.cooldownSec}s chờ · 🍀 may mắn ×{stats.luck.toFixed(2)} · 🎣 cắn{" "}
        {Math.round(stats.biteMult * 100)}% · 🐋 size ×{stats.sizeMult.toFixed(2)} · 💰 giá ×
        {stats.coinMult.toFixed(2)} · 🧬 đột biến ×{stats.mutMult.toFixed(2)}
      </p>
    </div>
  );
}
