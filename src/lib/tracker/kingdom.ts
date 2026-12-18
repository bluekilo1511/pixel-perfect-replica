// Vương quốc: level công trình derive từ hoạt động thật + level mua thêm bằng 😺.
// Pure rules — không browser API, test bằng vitest như các module tracker khác.
import type { AppData } from "./model";
import { dateStr } from "./model";
import { canCraft, RECIPES } from "./extras";
import { weekStart } from "./market";

export type KingdomBuildingId =
  "castle" | "shop" | "fish" | "forge" | "casino" | "observatory" | "warehouse";

export const KINGDOM_BUILDING_IDS: KingdomBuildingId[] = [
  "castle",
  "shop",
  "fish",
  "forge",
  "casino",
  "observatory",
  "warehouse",
];

export interface KingdomState {
  /** Level mua thêm bằng 😺 (bonus), cộng lên level derive từ hoạt động. */
  bonus: Partial<Record<KingdomBuildingId, number>>;
}

export const defaultKingdom = (): KingdomState => ({ bonus: {} });

export function normalizeKingdom(raw: unknown): KingdomState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const bonusRaw =
    r.bonus && typeof r.bonus === "object" ? (r.bonus as Record<string, unknown>) : {};
  const bonus: KingdomState["bonus"] = {};
  for (const id of KINGDOM_BUILDING_IDS) {
    const v = bonusRaw[id];
    if (typeof v === "number" && Number.isFinite(v) && v > 0)
      bonus[id] = Math.min(KINGDOM_MAX_BONUS, Math.floor(v));
  }
  return { bonus };
}

// ---- Level derive từ hoạt động ----
// Ngưỡng điểm → level 1..5 (level = 1 + số ngưỡng đã đạt).
const LEVEL_THRESHOLDS = [0, 40, 120, 280, 600] as const;
export const DERIVED_MAX_LEVEL = LEVEL_THRESHOLDS.length; // 5
export const KINGDOM_MAX_LEVEL = 8; // derived 5 + bonus 3
export const KINGDOM_MAX_BONUS = 3;

const sumMaterials = (d: AppData) =>
  Object.values(d.inventory.materials).reduce((a, n) => a + n, 0);
const distinctMaterials = (d: AppData) =>
  Object.values(d.inventory.materials).filter((n) => n > 0).length;
const meditationDays = (d: AppData) => new Set((d.meditations ?? []).map((m) => m.date)).size;

/** Điểm hoạt động của từng công trình — càng dùng nhiều càng cao. */
export function buildingPoints(d: AppData, id: KingdomBuildingId): number {
  switch (id) {
    case "castle":
      return (
        Math.max(0, d.petState.petLevel - 1) * 15 +
        Math.max(0, d.petState.ownedSpecies.length - 1) * 8 +
        d.streak.count * 2 +
        d.streak.best
      );
    case "shop":
      return (
        Object.keys(d.market.bought).length * 15 +
        Object.values(d.market.haggle).filter((h) => h && h.picked !== null && h.picked === h.win)
          .length *
          10 +
        d.petState.decorOwned.length * 5
      );
    case "fish":
      return (d.fishCaught ?? 0) * 6 + sumMaterials(d) * 2;
    case "forge":
      return sumMaterials(d) * 10 + distinctMaterials(d) * 15;
    case "casino":
      return d.game.casino.rounds * 5 + Math.floor(d.game.casino.wagered / 10);
    case "observatory":
      return (
        meditationDays(d) * 15 +
        (d.shootingStar.date === dateStr() ? d.shootingStar.caught * 10 : 0)
      );
    case "warehouse": {
      const inv = d.fishInv ?? [];
      const species = new Set(inv.map((f) => f.name)).size;
      const petItems = Object.values(d.inventory.items).reduce((a, n) => a + n, 0);
      return inv.length * 4 + species * 15 + sumMaterials(d) * 3 + petItems * 2;
    }
  }
}

/** Level 1..5 derive từ điểm hoạt động (ngưỡng đầu tiên 0 luôn được tính là Lv1). */
export function derivedLevel(points: number): number {
  let lv = 1;
  for (const t of LEVEL_THRESHOLDS.slice(1)) if (points >= t) lv++;
  return Math.min(DERIVED_MAX_LEVEL, lv);
}

export function bonusLevel(d: AppData, id: KingdomBuildingId): number {
  return d.kingdom?.bonus[id] ?? 0;
}

/** Level hiển thị = derived + bonus mua thêm, trần 8. */
export function buildingLevel(d: AppData, id: KingdomBuildingId): number {
  return Math.min(KINGDOM_MAX_LEVEL, derivedLevel(buildingPoints(d, id)) + bonusLevel(d, id));
}

/** Tiến độ tới level derive kế tiếp (cho progress bar). */
export function levelProgress(
  d: AppData,
  id: KingdomBuildingId,
): {
  points: number;
  derived: number;
  pct: number; // 0-100 tới ngưỡng kế
  nextAt: number | null;
} {
  const points = buildingPoints(d, id);
  const derived = derivedLevel(points);
  if (derived >= DERIVED_MAX_LEVEL) return { points, derived, pct: 100, nextAt: null };
  const lo = LEVEL_THRESHOLDS[derived - 1]!; // ngưỡng mở level hiện tại
  const hi = LEVEL_THRESHOLDS[derived]!; // ngưỡng mở level kế tiếp
  return {
    points,
    derived,
    pct: Math.min(100, Math.round(((points - lo) / (hi - lo)) * 100)),
    nextAt: hi,
  };
}

// ---- Nâng cấp bằng 😺 (sink tiền ảo) ----
/** Giá nâng cấp bonus level tiếp theo: 80 / 160 / 320 😺. */
export function upgradeCost(bonus: number): number | null {
  if (bonus >= KINGDOM_MAX_BONUS) return null;
  return [80, 160, 320][bonus] ?? null;
}

export function canUpgrade(
  d: AppData,
  id: KingdomBuildingId,
): { ok: true; cost: number } | { ok: false; reason: "max" | "coins" } {
  const cost = upgradeCost(bonusLevel(d, id));
  if (cost === null) return { ok: false, reason: "max" };
  if (d.game.catCoins < cost) return { ok: false, reason: "coins" };
  return { ok: true, cost };
}

/** Trừ 😺 và +1 bonus level. Trả nguyên data khi không đủ điều kiện. */
export function applyUpgrade(d: AppData, id: KingdomBuildingId): AppData {
  const check = canUpgrade(d, id);
  if (!check.ok) return d;
  const bonus = { ...(d.kingdom?.bonus ?? {}) };
  bonus[id] = (bonus[id] ?? 0) + 1;
  return {
    ...d,
    game: { ...d.game, catCoins: d.game.catCoins - check.cost },
    kingdom: { bonus },
  };
}

// ---- Hiệu ứng level công trình lên gameplay ----
// Level không chỉ để trưng — mỗi công trình cho 1 buff scale theo level.

/** Bến Cá: +4% may mắn mỗi cấp (Lv1 ×1 → Lv8 ×1.28). */
export function fishLuckMult(d: AppData): number {
  return 1 + (buildingLevel(d, "fish") - 1) * 0.04;
}

/** Kho Vật Tư: +10 ô chứa cá mỗi cấp (Lv1 = 60 → Lv8 = 130). */
export function fishInvCapacity(d: AppData): number {
  return 60 + (buildingLevel(d, "warehouse") - 1) * 10;
}

/** Lò Rèn: cứ 2 cấp +1 nguyên liệu bonus mỗi lần chế tạo (tối đa +3). */
export function forgeBonusYield(d: AppData): number {
  return Math.min(3, Math.floor((buildingLevel(d, "forge") - 1) / 2));
}

/** Chợ: giảm 3% giá mỗi cấp, sàn 70% giá gốc (Lv8 = ×0.79). */
export function shopPriceMult(d: AppData): number {
  return Math.max(0.7, 1 - (buildingLevel(d, "shop") - 1) * 0.03);
}

/** Sòng Bạc: từ cấp 6 được 2 vé free/ngày thay vì 1. */
export function casinoFreeTickets(d: AppData): number {
  return buildingLevel(d, "casino") >= 6 ? 2 : 1;
}

/** Lâu đài: pet ít bị decay đói/vui hơn 5%/cấp, sàn còn 60% tốc độ decay. */
export function castleDecayMult(d: AppData): number {
  return Math.max(0.6, 1 - (buildingLevel(d, "castle") - 1) * 0.05);
}

// ---- Badge thông báo trên node ----
export interface KingdomBadge {
  icon: string;
  label: string;
}

/** Việc đáng chú ý hôm nay của từng công trình — null = không có gì. */
export function buildingBadge(d: AppData, id: KingdomBuildingId): KingdomBadge | null {
  const today = dateStr();
  switch (id) {
    case "castle": {
      if (d.dailyBoss.date === today && d.dailyBoss.defeated)
        return { icon: "👑", label: "Boss đã hạ" };
      if (d.petState.hunger < 30) return { icon: "🍖", label: "Pet đang đói" };
      if (d.petState.happiness < 30) return { icon: "🥺", label: "Pet đang buồn" };
      return null;
    }
    case "shop": {
      if (d.market.lastWeek !== weekStart(new Date()))
        return { icon: "🔄", label: "Chợ xoay tuần mới" };
      if (Object.values(d.market.haggle).some((h) => h && h.picked === null))
        return { icon: "🤝", label: "Có mặc cả" };
      return null;
    }
    case "fish":
      return null; // cooldown câu là state client-side, không persist — không badge
    case "forge":
      return RECIPES.some((r) => canCraft(d.inventory.materials, r))
        ? { icon: "⚒️", label: "Có công thức chế tạo" }
        : null;
    case "casino":
      return d.game.casino.freeTicketDate === today
        ? { icon: "🎟️", label: "Vé free hôm nay" }
        : null;
    case "observatory": {
      if (d.shootingStar.date === today && d.shootingStar.caught > 0)
        return { icon: "☄️", label: `+${d.shootingStar.caught * 3} 😺 sao băng` };
      if ((d.meditations ?? []).some((m) => m.date === today))
        return { icon: "🧘", label: "Đã thiền hôm nay" };
      return null;
    }
    case "warehouse":
      return (d.fishInv?.length ?? 0) >= fishInvCapacity(d)
        ? { icon: "📦", label: "Kho cá đã đầy" }
        : null;
  }
}
