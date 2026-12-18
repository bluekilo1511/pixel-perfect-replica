// Pure rules for the "Đầm Câu Cá" mini-game in the Kingdom: cast → wait for a
// bite → sell the catch for 😺 or feed it to the pet. No browser APIs, no
// timers — the component owns the waiting state, these functions stay testable.
import type { AppData } from "./model";
import { addMaterial, dateStr, uid } from "./model";
import { fishInvCapacity } from "./kingdom";
import { bumpPet, type PetState } from "./gamify";
import { grantPetXp, type MaterialId } from "./extras";

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export interface FishSpec {
  emoji: string;
  name: string;
  rarity: Rarity;
  /** Relative weight in the catch table (sums to FISH_TOTAL_WEIGHT). */
  weight: number;
  /** 😺 coins when sold. */
  coins: number;
  /** Raw pet XP granted when the fish is fed to the pet. */
  petXp: number;
  /** Guaranteed material drop for epic+ catches (fed or sold). */
  material?: MaterialId;
}

export const FISH_TABLE: FishSpec[] = [
  // —— Thường (55) ——
  { emoji: "🐟", name: "Cá Rô", rarity: "common", weight: 23, coins: 3, petXp: 5 },
  { emoji: "🐠", name: "Cá Bảy Màu", rarity: "common", weight: 14.5, coins: 4, petXp: 6 },
  { emoji: "🦐", name: "Tôm Càng", rarity: "common", weight: 9, coins: 5, petXp: 7 },
  { emoji: "🐟", name: "Cá Trê", rarity: "common", weight: 5, coins: 3, petXp: 5 },
  { emoji: "🦐", name: "Tép", rarity: "common", weight: 3.5, coins: 4, petXp: 6 },
  // —— Khá (22) ——
  { emoji: "🦀", name: "Cua Đồng", rarity: "uncommon", weight: 9, coins: 8, petXp: 12 },
  { emoji: "🐡", name: "Cá Nóc", rarity: "uncommon", weight: 7, coins: 9, petXp: 14 },
  { emoji: "🦞", name: "Tôm Hùm", rarity: "uncommon", weight: 4, coins: 12, petXp: 16 },
  { emoji: "🦀", name: "Cua Biển", rarity: "uncommon", weight: 2, coins: 11, petXp: 15 },
  // —— Hiếm (15) ——
  { emoji: "🦑", name: "Mực Ống", rarity: "rare", weight: 6.5, coins: 14, petXp: 22 },
  { emoji: "🦈", name: "Cá Mập Bông", rarity: "rare", weight: 3.5, coins: 18, petXp: 30 },
  { emoji: "🪼", name: "Sứa Độc", rarity: "rare", weight: 3, coins: 16, petXp: 26 },
  { emoji: "🦑", name: "Mực Khổng Lồ", rarity: "rare", weight: 2, coins: 20, petXp: 34 },
  // —— Sử thi (6) ——
  {
    emoji: "🐙",
    name: "Bạch Tuộc",
    rarity: "epic",
    weight: 2,
    coins: 30,
    petXp: 50,
    material: "magicFeather",
  },
  {
    emoji: "🐋",
    name: "Cá Voi Bụi Sao",
    rarity: "epic",
    weight: 1.2,
    coins: 45,
    petXp: 80,
    material: "starShard",
  },
  {
    emoji: "🦈",
    name: "Cá Mập Búa",
    rarity: "epic",
    weight: 1.7,
    coins: 40,
    petXp: 65,
    material: "magicFeather",
  },
  {
    emoji: "🐙",
    name: "Rồng Mực",
    rarity: "epic",
    weight: 1.1,
    coins: 48,
    petXp: 70,
    material: "starShard",
  },
  // —— Huyền thoại (2) ——
  {
    emoji: "🐉",
    name: "Rồng Vàng Hồ Gươm",
    rarity: "legendary",
    weight: 0.9,
    coins: 120,
    petXp: 200,
    material: "mysticHerb",
  },
  {
    emoji: "🦄",
    name: "Kỳ Lân Biển",
    rarity: "legendary",
    weight: 0.7,
    coins: 160,
    petXp: 280,
    material: "starShard",
  },
  {
    emoji: "👹",
    name: "Yêu Tinh Hồ",
    rarity: "legendary",
    weight: 0.4,
    coins: 220,
    petXp: 380,
    material: "mysticHerb",
  },
];

export const FISH_TOTAL_WEIGHT = FISH_TABLE.reduce((a, f) => a + f.weight, 0);

export const CAST_COOLDOWN_MS = 8000;
export const BITE_MIN_MS = 1100;
export const BITE_MAX_MS = 4200;

export const RARITY_META: Record<Rarity, { label: string; ring: string; text: string }> = {
  common: { label: "Thường", ring: "border-zinc-300", text: "text-zinc-500" },
  uncommon: { label: "Khá", ring: "border-emerald-400", text: "text-emerald-600" },
  rare: { label: "Hiếm", ring: "border-sky-400", text: "text-sky-600" },
  epic: { label: "Sử thi", ring: "border-purple-400", text: "text-purple-600" },
  legendary: { label: "Huyền thoại", ring: "border-amber-400", text: "text-amber-600" },
};

/** Random bite delay in ms — the bobber dips somewhere between min and max.
 *  mult < 1 (cần câu tốt) → cá cắn nhanh hơn. */
export function biteDelay(random: () => number = Math.random, mult = 1): number {
  const span = (BITE_MAX_MS - BITE_MIN_MS) * mult;
  return Math.max(600, Math.round(BITE_MIN_MS * mult + random() * span));
}

export function canCast(lastCastAt: number, now: number, cooldownMs = CAST_COOLDOWN_MS): boolean {
  return now - lastCastAt >= cooldownMs;
}

export function sellValue(fish: CaughtFish[], coinMult = 1): number {
  return Math.round(fish.reduce((a, f) => a + fishPrice(f), 0) * coinMult);
}

// ==================== FISCH-STYLE: zones / weather / events / quests ====================

export type FishingZoneId = "pond" | "creek" | "river" | "sea" | "abyss";

export interface FishingZone {
  id: FishingZoneId;
  name: string;
  emoji: string;
  desc: string;
  /** Các rarity xuất hiện ở vùng này. */
  rarities: Rarity[];
  /** Số cá trọn đời cần câu được để mở vùng. */
  unlockFish: number;
}

export const FISHING_ZONES: FishingZone[] = [
  {
    id: "pond",
    name: "Ao Làng",
    emoji: "🏘️",
    desc: "Vùng nước nông — toàn cá Thường.",
    rarities: ["common"],
    unlockFish: 0,
  },
  {
    id: "creek",
    name: "Suối Đá",
    emoji: "⛰️",
    desc: "Suối nước lạnh — cá Thường & Khá.",
    rarities: ["common", "uncommon"],
    unlockFish: 8,
  },
  {
    id: "river",
    name: "Sông Sâu",
    emoji: "🌊",
    desc: "Dòng chảy mạnh — cá Khá & Hiếm.",
    rarities: ["uncommon", "rare"],
    unlockFish: 25,
  },
  {
    id: "sea",
    name: "Biển Bão",
    emoji: "🌪️",
    desc: "Ngoài khơi — cá Hiếm & Sử thi.",
    rarities: ["rare", "epic"],
    unlockFish: 60,
  },
  {
    id: "abyss",
    name: "Vực Thẳm",
    emoji: "🕳️",
    desc: "Đáy vực không đáy — Sử thi & Huyền thoại!",
    rarities: ["epic", "legendary"],
    unlockFish: 150,
  },
];

export function zoneById(id: FishingZoneId): FishingZone {
  return FISHING_ZONES.find((z) => z.id === id) ?? FISHING_ZONES[0]!;
}

/** Vùng mở khi đã câu trọn đời đủ số cá yêu cầu. */
export function zoneUnlocked(data: AppData, id: FishingZoneId): boolean {
  return (data.fishCaught ?? 0) >= zoneById(id).unlockFish;
}

/** Bảng cá của một vùng (lọc theo rarity cho phép). */
export function zoneTable(zone: FishingZone): FishSpec[] {
  return FISH_TABLE.filter((f) => zone.rarities.includes(f.rarity));
}

// ---- Thời tiết trong ngày (deterministic theo ngày — ai cũng thấy giống nhau) ----
export type FishingWeather = "sunny" | "rain" | "storm" | "fog" | "aurora";

export const WEATHER_META: Record<
  FishingWeather,
  {
    emoji: string;
    name: string;
    desc: string;
    rates: Partial<Record<Rarity, number>>;
    /** Nhân tỉ lệ đột biến của cá. */
    mutMult: number;
  }
> = {
  sunny: {
    emoji: "☀️",
    name: "Nắng gắt",
    desc: "Cá Khá dễ cắn hơn.",
    rates: { uncommon: 1.4, common: 0.9 },
    mutMult: 0.8,
  },
  rain: {
    emoji: "🌧️",
    name: "Mưa rào",
    desc: "Cá Hiếm nổi lên mặt nước!",
    rates: { rare: 1.7, epic: 1.3, common: 0.85 },
    mutMult: 1.2,
  },
  storm: {
    emoji: "⛈️",
    name: "Bão nhiệt đới",
    desc: "Sử thi & Huyền thoại mạnh hơn hẳn!",
    rates: { epic: 1.9, legendary: 1.6, uncommon: 0.8, common: 0.6 },
    mutMult: 1.5,
  },
  fog: {
    emoji: "🌫️",
    name: "Sương mù",
    desc: "Cá bí ẩn — Hiếm & Sử thi dễ hơn.",
    rates: { rare: 1.5, epic: 1.4, legendary: 1.2, common: 0.8 },
    mutMult: 1.3,
  },
  aurora: {
    emoji: "🌌",
    name: "Cực quang",
    desc: "Đêm của những huyền thoại!",
    rates: { legendary: 3, epic: 2, rare: 1.4, common: 0.7 },
    mutMult: 2,
  },
};

const WEATHER_WEIGHTS: Array<[FishingWeather, number]> = [
  ["sunny", 0.34],
  ["rain", 0.26],
  ["storm", 0.15],
  ["fog", 0.15],
  ["aurora", 0.1],
];

// ---- Sự kiện trong ngày (~18% ngày có event) ----
export type FishingEventId = "golden" | "tempest" | "meteor";

export const EVENT_META: Record<
  FishingEventId,
  {
    emoji: string;
    name: string;
    desc: string;
    rates: Partial<Record<Rarity, number>>;
    coinMult: number;
  }
> = {
  golden: {
    emoji: "🐡",
    name: "Cá Vàng",
    desc: "Giá cá ×1.5 — Sử thi ×2, Huyền thoại ×3!",
    rates: { legendary: 3, epic: 2, rare: 1.4 },
    coinMult: 1.5,
  },
  tempest: {
    emoji: "⚡",
    name: "Bão Điện",
    desc: "Bão ập tới — Hiếm trở lên ×1.8!",
    rates: { rare: 1.8, epic: 1.8, legendary: 1.8, common: 0.7, uncommon: 0.8 },
    coinMult: 1.2,
  },
  meteor: {
    emoji: "☄️",
    name: "Mưa Sao Băng",
    desc: "Cá bơi lạ — mọi loài ×1.3, giá ×1.3!",
    rates: { common: 1.3, uncommon: 1.3, rare: 1.3, epic: 1.3, legendary: 1.3 },
    coinMult: 1.3,
  },
};

const EVENT_IDS = Object.keys(EVENT_META) as FishingEventId[];
const EVENT_CHANCE = 0.18;

export interface FishingDay {
  weather: FishingWeather;
  event: FishingEventId | null;
}

/** Hash chuỗi → seed số (FNV-1a). */
function hashStr(s: string): number {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.codePointAt(0) ?? 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** PRNG nhỏ deterministic từ seed — cùng ngày ra cùng kết quả trên mọi thiết bị. */
function mulberry(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Môi trường câu cá của một ngày (YYYY-MM-DD) — deterministic. */
export function fishingDayFor(date: string): FishingDay {
  const rng = mulberry(hashStr(`fish-day:${date}`));
  const roll = rng();
  let acc = 0;
  let weather: FishingWeather = "sunny";
  for (const [w, p] of WEATHER_WEIGHTS) {
    acc += p;
    if (roll <= acc) {
      weather = w;
      break;
    }
  }
  const event = rng() < EVENT_CHANCE ? EVENT_IDS[Math.floor(rng() * EVENT_IDS.length)]! : null;
  return { weather, event };
}

// ---- Tiến trình trong ngày (persist, reset theo ngày) ----
export interface FishDayState {
  date: string; // YYYY-MM-DD
  caught: number; // số cá đã cắn câu trong ngày
  soldCoins: number; // 😺 thực nhận từ bán cá trong ngày
  fed: number; // số cá cho pet ăn trong ngày
  rarePlus: number; // số cá Hiếm/Sử thi/Huyền thoại câu được trong ngày
  claimed: string[]; // quest id đã nhận thưởng
}

export const defaultFishDay = (): FishDayState => ({
  date: "",
  caught: 0,
  soldCoins: 0,
  fed: 0,
  rarePlus: 0,
  claimed: [],
});

export function normalizeFishDay(raw: unknown): FishDayState {
  if (!raw || typeof raw !== "object") return defaultFishDay();
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => Math.max(0, Math.round(Number(v)) || 0);
  return {
    date: typeof r.date === "string" ? r.date : "",
    caught: n(r.caught),
    soldCoins: n(r.soldCoins),
    fed: n(r.fed),
    rarePlus: n(r.rarePlus),
    claimed: Array.isArray(r.claimed)
      ? r.claimed.filter((x): x is string => typeof x === "string").slice(0, 20)
      : [],
  };
}

export function normalizeFishDex(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Math.round(Number(v));
    if (k && Number.isFinite(n) && n > 0) out[k.slice(0, 40)] = Math.min(n, 9999);
  }
  return out;
}

/** Trạng thái hôm nay — ngày cũ coi như mới tinh. */
export function fishDayState(d: AppData): FishDayState {
  const today = dateStr();
  return d.fishDay && d.fishDay.date === today ? d.fishDay : { ...defaultFishDay(), date: today };
}

function withFishDay(d: AppData, fn: (s: FishDayState) => Partial<FishDayState>): AppData {
  const today = dateStr();
  const cur = fishDayState(d);
  return { ...d, fishDay: { ...cur, ...fn(cur), date: today } };
}

function bumpDex(d: AppData, fish: FishSpec[], count = 1): AppData {
  const dex = { ...(d.fishDex ?? {}) };
  for (const f of fish) dex[f.name] = Math.min(9999, (dex[f.name] ?? 0) + count);
  return { ...d, fishDex: dex };
}

/** Ghi một con cá vừa cắn câu: +1 caught, +dex, +fishCaught trọn đời, +rarePlus nếu Hiếm+. */
export function landedCatch(data: AppData, fish: FishSpec): AppData {
  const rare = fish.rarity === "rare" || fish.rarity === "epic" || fish.rarity === "legendary";
  const next = bumpDex({ ...data, fishCaught: (data.fishCaught ?? 0) + 1 }, [fish]);
  return withFishDay(next, (s) => ({
    caught: s.caught + 1,
    rarePlus: s.rarePlus + (rare ? 1 : 0),
  }));
}

/** Sells the whole bucket: coins to 😺 (nhân event mult), materials to the inventory,
 *  và cộng soldCoins vào tiến trình nhiệm vụ ngày. */
export function sellCatch(
  data: AppData,
  fish: CaughtFish[],
  opts: { coinMult?: number } = {},
): AppData {
  if (!fish.length) return data;
  const coins = sellValue(fish, opts.coinMult ?? 1);
  let next = withFishDay(bumpDex({ ...data }, fish), (s) => ({
    soldCoins: s.soldCoins + coins,
  }));
  next = { ...next, game: { ...next.game, catCoins: next.game.catCoins + coins } };
  for (const f of fish) if (f.material) next = addMaterial(next, f.material, 1);
  return next;
}

/** Feeds one fish to the pet: restores hunger/happiness and grants pet XP.
 *  The fish's guaranteed material (epic+) is still collected. */
export function feedCatch(
  data: AppData,
  fish: CaughtFish,
): { data: AppData; pet: PetState; levelsGained: number; evolved: boolean } {
  const pet = bumpPet(data.petState, 18, 12);
  const xp = grantPetXp(pet, fishPetXp(fish));
  let next: AppData = bumpDex({ ...data, petState: xp.pet }, [fish]);
  next = withFishDay(next, (s) => ({ fed: s.fed + 1 }));
  if (fish.material) next = addMaterial(next, fish.material, 1);
  return { data: next, pet: xp.pet, levelsGained: xp.levelsGained, evolved: xp.evolved };
}

// ---- Nhiệm vụ câu cá hàng ngày (deterministic 3/5 quest mỗi ngày) ----
export type FishQuestStat = "caught" | "soldCoins" | "fed" | "rarePlus";

export interface FishQuest {
  id: string;
  icon: string;
  desc: string;
  stat: FishQuestStat;
  target: number;
  reward: number; // 😺
}

const QUEST_POOL: FishQuest[] = [
  { id: "q_catch3", icon: "🎣", desc: "Câu được 3 con cá", stat: "caught", target: 3, reward: 10 },
  { id: "q_catch6", icon: "🎣", desc: "Câu được 6 con cá", stat: "caught", target: 6, reward: 20 },
  {
    id: "q_catch10",
    icon: "🎣",
    desc: "Câu được 10 con cá",
    stat: "caught",
    target: 10,
    reward: 35,
  },
  {
    id: "q_sell40",
    icon: "💰",
    desc: "Bán cá kiếm 40 😺",
    stat: "soldCoins",
    target: 40,
    reward: 15,
  },
  {
    id: "q_sell100",
    icon: "💰",
    desc: "Bán cá kiếm 100 😺",
    stat: "soldCoins",
    target: 100,
    reward: 40,
  },
  { id: "q_feed1", icon: "🐾", desc: "Cho pet ăn 1 con cá", stat: "fed", target: 1, reward: 12 },
  { id: "q_feed3", icon: "🐾", desc: "Cho pet ăn 3 con cá", stat: "fed", target: 3, reward: 30 },
  {
    id: "q_rare1",
    icon: "⭐",
    desc: "Câu 1 con Hiếm trở lên",
    stat: "rarePlus",
    target: 1,
    reward: 25,
  },
];

/** 3 nhiệm vụ deterministic cho một ngày — cùng ngày ai cũng gặp giống nhau. */
export function dailyFishQuests(date: string): FishQuest[] {
  const rng = mulberry(hashStr(`fish-quests:${date}`));
  const scored = QUEST_POOL.map((q) => ({ q, s: rng() })).sort((a, b) => a.s - b.s);
  return scored.slice(0, 3).map((x) => x.q);
}

export function fishQuestProgress(state: FishDayState, q: FishQuest): number {
  return state[q.stat];
}

/** Nhận thưởng các quest đã hoàn thành trong ngày. Trả data mới + danh sách quest vừa claim. */
export function claimFishQuests(data: AppData): { data: AppData; claimed: FishQuest[] } {
  const today = dateStr();
  const state = fishDayState(data);
  const done = dailyFishQuests(today).filter(
    (q) => !state.claimed.includes(q.id) && fishQuestProgress(state, q) >= q.target,
  );
  if (!done.length) return { data, claimed: [] };
  const reward = done.reduce((a, q) => a + q.reward, 0);
  const claimed = [...state.claimed, ...done.map((q) => q.id)];
  return {
    data: {
      ...data,
      game: { ...data.game, catCoins: data.game.catCoins + reward },
      fishDay: { ...state, claimed },
    },
    claimed: done,
  };
}

/** Weighted random pick — ctx.zone giới hạn bảng cá, ctx.day áp thời tiết/event. */
export function pickCatch(
  random: () => number = Math.random,
  ctx: { zone?: FishingZoneId | null; day?: FishingDay | null; rodLuck?: number } = {},
): FishSpec {
  const zone = ctx.zone ? zoneById(ctx.zone) : null;
  const table = zone ? zoneTable(zone) : FISH_TABLE;
  const luck = ctx.rodLuck ?? 1;
  const wm = (r: Rarity) => {
    // Cần câu: nhân weight cá Hiếm/Sử thi/Huyền thoại; Khá hưởng nửa hiệu ứng.
    const rodMult =
      r === "rare" || r === "epic" || r === "legendary"
        ? luck
        : r === "uncommon"
          ? 1 + (luck - 1) * 0.5
          : 1;
    if (!ctx.day) return rodMult;
    const w = WEATHER_META[ctx.day.weather].rates[r] ?? 1;
    const e = ctx.day.event ? (EVENT_META[ctx.day.event].rates[r] ?? 1) : 1;
    return rodMult * w * e;
  };
  const weights = table.map((f) => f.weight * wm(f.rarity));
  const total = weights.reduce((a, w) => a + w, 0);
  let roll = random() * total;
  for (let i = 0; i < table.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return table[i]!;
  }
  return table[table.length - 1]!;
}

// ==================== ĐỘT BIẾN (mutations) + KÍCH CỠ + CẦN CÂU + KHO ĐỒ ====================

/** Đột biến ngẫu nhiên của một con cá — kiểu Fisch: vàng/kim cương/cầu vồng/bóng tối. */
export type FishMutation = "golden" | "diamond" | "rainbow" | "shadow";

export const FISH_MUTATIONS: Record<
  FishMutation,
  { emoji: string; name: string; mult: number; weight: number }
> = {
  golden: { emoji: "🪙", name: "Lấp lánh Vàng", mult: 3, weight: 0.03 },
  shadow: { emoji: "🌑", name: "Bóng Tối", mult: 2, weight: 0.02 },
  diamond: { emoji: "💎", name: "Kim Cương", mult: 6, weight: 0.008 },
  rainbow: { emoji: "🌈", name: "Cầu Vồng", mult: 10, weight: 0.003 },
};

/** Cá cụ thể trong xô/kho — FishSpec + id, đột biến, kích cỡ cm. */
export type CaughtFish = FishSpec & {
  id?: string | undefined;
  mutation?: FishMutation | undefined;
  /** Chiều dài cm — hiển thị + thưởng nhỏ khi bán/cho pet ăn. */
  size?: number | undefined;
};

const SIZE_RANGE: Record<Rarity, [number, number]> = {
  common: [8, 22],
  uncommon: [15, 35],
  rare: [25, 55],
  epic: [45, 95],
  legendary: [80, 220],
};

/** Roll đột biến + kích cỡ cho một con vừa cắn.
 *  event ngày ×2 đột biến; thời tiết có mutMult riêng; cần câu có mutMult/sizeMult. */
export function rollCatchVariant(
  base: FishSpec,
  opts: {
    event?: boolean;
    rodLuck?: number;
    mutMult?: number;
    sizeMult?: number;
    weatherMutMult?: number;
  } = {},
  random: () => number = Math.random,
): CaughtFish {
  const [lo, hi] = SIZE_RANGE[base.rarity];
  const sizeMult = opts.sizeMult ?? 1;
  const size = Math.round((lo + random() * (hi - lo)) * sizeMult);

  // Tổng weight đột biến: event ×2, thời tiết mutMult, cần câu mutMult (trần 50%)
  const luck = opts.rodLuck ?? 1;
  const eventMult = opts.event ? 2 : 1;
  const mutBoost = (opts.weatherMutMult ?? 1) * (opts.mutMult ?? 1);
  const entries = (
    Object.entries(FISH_MUTATIONS) as Array<[FishMutation, (typeof FISH_MUTATIONS)[FishMutation]]>
  ).map(([id, m]) => ({ id, m, w: m.weight * eventMult * luck * mutBoost }));
  const totalMut = Math.min(
    0.5,
    entries.reduce((a, e) => a + e.w, 0),
  );

  let mutation: FishMutation | undefined;
  if (random() < totalMut) {
    let pick = random() * totalMut;
    for (const e of entries) {
      pick -= e.w;
      if (pick <= 0) {
        mutation = e.id;
        break;
      }
    }
  }
  return { ...base, id: uid("fish"), mutation, size };
}

/** Giá bán thực của một con cá: base × đột biến × thưởng kích cỡ. */
export function fishPrice(f: CaughtFish): number {
  const mut = f.mutation ? FISH_MUTATIONS[f.mutation].mult : 1;
  const sizeBonus = 1 + Math.min(0.6, (f.size ?? 0) / 400);
  return Math.round(f.coins * mut * sizeBonus);
}

/** Pet XP khi cho ăn — cá to cho nhiều XP hơn một chút. */
export function fishPetXp(f: CaughtFish): number {
  return f.petXp + Math.floor((f.size ?? 0) / 25);
}

// ---- Kho đồ cá (persist trong AppData.fishInv) ----
// Sức chứa thật = fishInvCapacity(data) theo level node Kho Vật Tư (60 → 130).
// FISH_INV_MAX chỉ còn là trần an toàn khi normalize save cũ / fallback.
export const FISH_INV_MAX = 60;
export const FISH_INV_HARD_MAX = 200;

export function normalizeFishInv(raw: unknown): CaughtFish[] {
  if (!Array.isArray(raw)) return [];
  const out: CaughtFish[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const r = x as Record<string, unknown>;
    if (typeof r.name !== "string" || typeof r.emoji !== "string") continue;
    const spec = FISH_TABLE.find((f) => f.name === r.name);
    const rarity = (spec?.rarity ?? r.rarity) as Rarity;
    if (!["common", "uncommon", "rare", "epic", "legendary"].includes(rarity)) continue;
    const mut =
      typeof r.mutation === "string" && r.mutation in FISH_MUTATIONS
        ? (r.mutation as FishMutation)
        : undefined;
    out.push({
      ...(spec ?? {
        emoji: r.emoji as string,
        name: r.name,
        rarity,
        weight: 0,
        coins: Math.max(1, Math.round(Number(r.coins)) || 1),
        petXp: Math.max(1, Math.round(Number(r.petXp)) || 1),
      }),
      id: typeof r.id === "string" ? r.id : uid("fish"),
      mutation: mut,
      size: typeof r.size === "number" && r.size > 0 ? Math.round(r.size) : undefined,
    });
    if (out.length >= FISH_INV_HARD_MAX) break;
  }
  return out;
}

/** Thêm cá vào kho — trả ok=false khi kho đầy theo level Kho Vật Tư. */
export function addFishInv(data: AppData, fish: CaughtFish): { data: AppData; ok: boolean } {
  const inv = data.fishInv ?? [];
  if (inv.length >= fishInvCapacity(data)) return { data, ok: false };
  const withId = fish.id ? fish : { ...fish, id: uid("fish") };
  return { data: { ...data, fishInv: [...inv, withId] }, ok: true };
}

/** Bỏ một con khỏi kho theo id (hoặc tham chiếu object). */
export function removeFishInv(data: AppData, fish: CaughtFish): AppData {
  const inv = data.fishInv ?? [];
  const idx = inv.findIndex((f) => (fish.id && f.id === fish.id) || f === fish);
  if (idx < 0) return data;
  return { ...data, fishInv: inv.filter((_, i) => i !== idx) };
}

// ---- Phóng sinh: thả cá về biển lấy thưởng nhỏ thay vì phí slot kho ----
export const RELEASE_COIN_RATE = 0.1; // cá Thường/Khá được 10% giá bán
export const RELEASE_HAPPINESS = 6; // pet +vui mỗi lần thả
export const CONSERVATION_MILESTONES = [10, 50, 100] as const;
export const CONSERVATION_REWARDS = [10, 50, 150] as const; // 😺 theo mốc

const RARITY_ORDER: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];

/**
 * Thưởng phóng sinh 1 con cá: 😺 nhỏ (chỉ cá Thường/Khá) + pet vui hơn +
 * đếm mốc "Người Bảo Tồn". Caller tự removeFishInv — hàm chỉ tính thưởng.
 */
export function releaseFish(
  data: AppData,
  fish: CaughtFish,
): { data: AppData; coins: number; conservationMilestone: number | null } {
  const smallGame = RARITY_ORDER.indexOf(fish.rarity) <= 1;
  const releaseCoins = smallGame ? Math.max(1, Math.round(fishPrice(fish) * RELEASE_COIN_RATE)) : 0;

  const prev = data.fishReleased ?? 0;
  const released = prev + 1;
  const claimed = data.conservationClaimed ?? 0;
  let bonus = 0;
  let milestone: (typeof CONSERVATION_MILESTONES)[number] | null = null;
  for (let i = 0; i < CONSERVATION_MILESTONES.length; i++) {
    if (
      prev < CONSERVATION_MILESTONES[i]! &&
      released >= CONSERVATION_MILESTONES[i]! &&
      claimed <= i
    ) {
      bonus += CONSERVATION_REWARDS[i]!;
      milestone = CONSERVATION_MILESTONES[i]!;
    }
  }
  const newClaimed = milestone === null ? claimed : CONSERVATION_MILESTONES.indexOf(milestone) + 1;

  const pet = bumpPet(data.petState, 0, RELEASE_HAPPINESS);
  const coins = releaseCoins + bonus;
  return {
    data: {
      ...data,
      petState: pet,
      fishReleased: released,
      conservationClaimed: newClaimed,
      game: { ...data.game, catCoins: data.game.catCoins + coins },
    },
    coins,
    conservationMilestone: milestone,
  };
}

// ---- Giật cần (strike minigame) ----
export type StrikeGrade = "perfect" | "good" | "miss";

/** offset 0 = chính giữa thanh, 1 = mép. */
export function strikeGrade(offset: number): StrikeGrade {
  const a = Math.min(1, Math.abs(offset));
  if (a <= 0.18) return "perfect";
  if (a <= 0.42) return "good";
  return "miss";
}

/** Kết quả giật cần: perfect/good buff cá, miss = cá thoát (null). */
export function applyStrike(fish: CaughtFish, grade: StrikeGrade): CaughtFish | null {
  if (grade === "miss") return null;
  const size0 = fish.size ?? 15;
  if (grade === "good")
    return {
      ...fish,
      coins: Math.round(fish.coins * 1.1),
      size: Math.round(size0 * 1.15),
    };
  return {
    ...fish,
    coins: Math.round(fish.coins * 1.3),
    size: Math.round(size0 * 1.5),
  };
}

// ---- Cần câu (rod tiers + phù phép) ----
/** Chỉ số tổng hợp của cần câu sau khi cộng dồn bậc cần + affix phù phép. */
export interface RodStats {
  cooldownSec: number; // thời gian chờ giữa 2 lần câu
  luck: number; // nhân weight cá Hiếm/Sử thi/Huyền thoại
  biteMult: number; // nhân thời gian chờ cá cắn (<1 = nhanh hơn)
  sizeMult: number; // nhân kích cỡ cm của cá
  coinMult: number; // nhân giá bán
  mutMult: number; // nhân tỉ lệ đột biến
}

export interface RodTier extends RodStats {
  name: string;
  emoji: string;
  price: number; // 😺 — 0 = miễn phí
  desc: string;
}

export const ROD_TIERS: RodTier[] = [
  {
    name: "Cần Tre",
    emoji: "🎋",
    price: 0,
    cooldownSec: 8,
    luck: 1,
    biteMult: 1,
    sizeMult: 1,
    coinMult: 1,
    mutMult: 1,
    desc: "Cần mặc định — câu ổn định.",
  },
  {
    name: "Cần Sắt",
    emoji: "🔩",
    price: 150,
    cooldownSec: 6,
    luck: 1.15,
    biteMult: 0.85,
    sizeMult: 1.05,
    coinMult: 1,
    mutMult: 1.1,
    desc: "Câu nhanh hơn, may mắn +15%, cá to hơn chút.",
  },
  {
    name: "Cần Vàng",
    emoji: "🌟",
    price: 400,
    cooldownSec: 4.5,
    luck: 1.3,
    biteMult: 0.7,
    sizeMult: 1.1,
    coinMult: 1.05,
    mutMult: 1.25,
    desc: "Câu nhanh gấp đôi, may mắn +30%, giá bán +5%.",
  },
  {
    name: "Cần Kim Cương",
    emoji: "💠",
    price: 1000,
    cooldownSec: 3,
    luck: 1.5,
    biteMult: 0.55,
    sizeMult: 1.2,
    coinMult: 1.1,
    mutMult: 1.5,
    desc: "Cần tối thượng — may mắn +50%, giá +10%, đột biến +50%.",
  },
];

// ---- Phù phép cần câu (enchant affixes, làm ở Lò Rèn) ----
export type RodAffixId = "swift" | "lucky" | "giant" | "rich" | "mutant";

export interface RodAffix {
  id: RodAffixId;
  name: string;
  icon: string;
  desc: string;
  /** Biến đổi RodStats khi affix được phù phép. */
  apply: (s: RodStats) => RodStats;
}

export const ROD_AFFIXES: Record<RodAffixId, RodAffix> = {
  swift: {
    id: "swift",
    name: "Nhanh Nhẹn",
    icon: "⚡",
    desc: "Cá cắn nhanh hơn 25%.",
    apply: (s) => ({ ...s, biteMult: s.biteMult * 0.75 }),
  },
  lucky: {
    id: "lucky",
    name: "May Mắn",
    icon: "🍀",
    desc: "Tỉ lệ cá Hiếm/Sử thi/Huyền thoại +20%.",
    apply: (s) => ({ ...s, luck: s.luck + 0.2 }),
  },
  giant: {
    id: "giant",
    name: "Khổng Lồ",
    icon: "🐋",
    desc: "Kích cỡ cá +30% — bán đắt hơn, pet no hơn.",
    apply: (s) => ({ ...s, sizeMult: s.sizeMult * 1.3 }),
  },
  rich: {
    id: "rich",
    name: "Phú Quý",
    icon: "💰",
    desc: "Giá bán cá +25%.",
    apply: (s) => ({ ...s, coinMult: s.coinMult * 1.25 }),
  },
  mutant: {
    id: "mutant",
    name: "Dị Biến",
    icon: "🧬",
    desc: "Tỉ lệ đột biến +50%.",
    apply: (s) => ({ ...s, mutMult: s.mutMult * 1.5 }),
  },
};

export const ROD_AFFIX_IDS = Object.keys(ROD_AFFIXES) as RodAffixId[];

export interface RodEnchantState {
  affixes: RodAffixId[]; // 1-3 affix đang phù phép trên cần
}

export const defaultRodEnchant = (): RodEnchantState => ({ affixes: [] });

export function normalizeRodEnchant(raw: unknown): RodEnchantState {
  if (!raw || typeof raw !== "object") return defaultRodEnchant();
  const r = raw as Record<string, unknown>;
  const affixes = Array.isArray(r.affixes)
    ? [
        ...new Set(
          r.affixes.filter((x): x is RodAffixId => typeof x === "string" && x in ROD_AFFIXES),
        ),
      ].slice(0, 3)
    : [];
  return { affixes };
}

/** Giá phù phép: 1 Bụi Sao + 1 Thảo Dược + 30 😺 mỗi lần (reroll cũng tốn y vậy). */
export const ENCHANT_COST = { starShard: 1, mysticHerb: 1 } as const;
export const ENCHANT_COIN_COST = 30;

/** Roll 1-3 affix ngẫu nhiên không trùng cho một lần phù phép. */
export function rollRodAffixes(random: () => number = Math.random): RodAffixId[] {
  const count = 1 + Math.floor(random() * 3); // 1..3
  const pool = [...ROD_AFFIX_IDS];
  const out: RodAffixId[] = [];
  while (out.length < count && pool.length) {
    const i = Math.floor(random() * pool.length);
    out.push(pool.splice(i, 1)[0]!);
  }
  return out;
}

export function canEnchant(data: AppData): boolean {
  const m = data.inventory.materials;
  return (
    data.game.catCoins >= ENCHANT_COIN_COST &&
    (m.starShard ?? 0) >= ENCHANT_COST.starShard &&
    (m.mysticHerb ?? 0) >= ENCHANT_COST.mysticHerb
  );
}

/** Phù phép cần câu: trừ nguyên liệu + 😺, thay affix bằng bộ mới. Trả nguyên data khi thiếu. */
export function enchantRod(data: AppData, random: () => number = Math.random): AppData {
  if (!canEnchant(data)) return data;
  const m = { ...data.inventory.materials };
  m.starShard = (m.starShard ?? 0) - ENCHANT_COST.starShard;
  m.mysticHerb = (m.mysticHerb ?? 0) - ENCHANT_COST.mysticHerb;
  return {
    ...data,
    game: { ...data.game, catCoins: data.game.catCoins - ENCHANT_COIN_COST },
    inventory: { ...data.inventory, materials: m },
    rodEnchant: { affixes: rollRodAffixes(random) },
  };
}

export function rodTier(data: AppData): RodTier {
  const i = Math.max(0, Math.min(ROD_TIERS.length - 1, Math.round(data.fishRod ?? 0)));
  return ROD_TIERS[i]!;
}

/** Chỉ số cần câu hiệu lực = bậc cần × affix phù phép đang có. */
export function effectiveRodStats(data: AppData): RodStats {
  const base = rodTier(data);
  let s: RodStats = {
    cooldownSec: base.cooldownSec,
    luck: base.luck,
    biteMult: base.biteMult,
    sizeMult: base.sizeMult,
    coinMult: base.coinMult,
    mutMult: base.mutMult,
  };
  for (const id of data.rodEnchant?.affixes ?? []) s = ROD_AFFIXES[id]!.apply(s);
  return s;
}

/** Mua/nâng cần câu — phải nâng tuần tự, mỗi bậc 1 lần. */
export function buyRod(data: AppData, tierIndex: number): AppData {
  const cur = Math.max(0, Math.round(data.fishRod ?? 0));
  if (tierIndex !== cur + 1 || tierIndex >= ROD_TIERS.length) return data;
  const tier = ROD_TIERS[tierIndex]!;
  if (data.game.catCoins < tier.price) return data;
  return {
    ...data,
    game: { ...data.game, catCoins: data.game.catCoins - tier.price },
    fishRod: tierIndex,
  };
}
