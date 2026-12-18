// Pure rules for the "Đầm Câu Cá" mini-game in the Kingdom: cast → wait for a
// bite → sell the catch for 😺 or feed it to the pet. No browser APIs, no
// timers — the component owns the waiting state, these functions stay testable.
import type { AppData } from "./model";
import { addMaterial, dateStr } from "./model";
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
  { emoji: "🐟", name: "Cá Rô", rarity: "common", weight: 34, coins: 3, petXp: 5 },
  { emoji: "🐠", name: "Cá Bảy Màu", rarity: "common", weight: 22, coins: 4, petXp: 6 },
  { emoji: "🦐", name: "Tôm Càng", rarity: "common", weight: 14, coins: 5, petXp: 7 },
  { emoji: "🦀", name: "Cua Đồng", rarity: "uncommon", weight: 10, coins: 8, petXp: 12 },
  { emoji: "🐡", name: "Cá Nóc", rarity: "uncommon", weight: 8, coins: 9, petXp: 14 },
  { emoji: "🦑", name: "Mực Ống", rarity: "rare", weight: 5, coins: 14, petXp: 22 },
  { emoji: "🦈", name: "Cá Mập Bông", rarity: "rare", weight: 3.5, coins: 18, petXp: 30 },
  {
    emoji: "🐙",
    name: "Bạch Tuộc",
    rarity: "epic",
    weight: 2.2,
    coins: 30,
    petXp: 50,
    material: "magicFeather",
  },
  {
    emoji: "🐋",
    name: "Cá Voi Bụi Sao",
    rarity: "epic",
    weight: 1,
    coins: 45,
    petXp: 80,
    material: "starShard",
  },
  {
    emoji: "🐉",
    name: "Rồng Vàng Hồ Gươm",
    rarity: "legendary",
    weight: 0.3,
    coins: 120,
    petXp: 200,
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

/** Random bite delay in ms — the bobber dips somewhere between min and max. */
export function biteDelay(random: () => number = Math.random): number {
  return BITE_MIN_MS + random() * (BITE_MAX_MS - BITE_MIN_MS);
}

export function canCast(lastCastAt: number, now: number, cooldownMs = CAST_COOLDOWN_MS): boolean {
  return now - lastCastAt >= cooldownMs;
}

export function sellValue(fish: FishSpec[], coinMult = 1): number {
  return Math.round(fish.reduce((a, f) => a + f.coins, 0) * coinMult);
}

// ==================== FISCH-STYLE: zones / weather / events / quests ====================

export type FishingZoneId = "pond" | "river" | "sea";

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
    desc: "Vùng nước nông — toàn cá Thường & Khá.",
    rarities: ["common", "uncommon"],
    unlockFish: 0,
  },
  {
    id: "river",
    name: "Sông Sâu",
    emoji: "🌊",
    desc: "Dòng chảy mạnh — cá Khá & Hiếm.",
    rarities: ["uncommon", "rare"],
    unlockFish: 15,
  },
  {
    id: "sea",
    name: "Biển Bão",
    emoji: "🌪️",
    desc: "Ngoài khơi — CHỈ cá Hiếm trở lên, đổi lại giá bán cao!",
    rarities: ["rare", "epic", "legendary"],
    unlockFish: 60,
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
  { emoji: string; name: string; desc: string; rates: Partial<Record<Rarity, number>> }
> = {
  sunny: {
    emoji: "☀️",
    name: "Nắng gắt",
    desc: "Cá Khá dễ cắn hơn.",
    rates: { uncommon: 1.4, common: 0.9 },
  },
  rain: {
    emoji: "🌧️",
    name: "Mưa rào",
    desc: "Cá Hiếm nổi lên mặt nước!",
    rates: { rare: 1.7, epic: 1.3, common: 0.85 },
  },
  storm: {
    emoji: "⛈️",
    name: "Bão nhiệt đới",
    desc: "Sử thi & Huyền thoại mạnh hơn hẳn!",
    rates: { epic: 1.9, legendary: 1.6, uncommon: 0.8, common: 0.6 },
  },
  fog: {
    emoji: "🌫️",
    name: "Sương mù",
    desc: "Cá bí ẩn — Hiếm & Sử thi dễ hơn.",
    rates: { rare: 1.5, epic: 1.4, legendary: 1.2, common: 0.8 },
  },
  aurora: {
    emoji: "🌌",
    name: "Cực quang",
    desc: "Đêm của những huyền thoại!",
    rates: { legendary: 3, epic: 2, rare: 1.4, common: 0.7 },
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
  fish: FishSpec[],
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
  fish: FishSpec,
): { data: AppData; pet: PetState; levelsGained: number; evolved: boolean } {
  const pet = bumpPet(data.petState, 18, 12);
  const xp = grantPetXp(pet, fish.petXp);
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
  ctx: { zone?: FishingZoneId | null; day?: FishingDay | null } = {},
): FishSpec {
  const zone = ctx.zone ? zoneById(ctx.zone) : null;
  const table = zone ? zoneTable(zone) : FISH_TABLE;
  const wm = (r: Rarity) => {
    if (!ctx.day) return 1;
    const w = WEATHER_META[ctx.day.weather].rates[r] ?? 1;
    const e = ctx.day.event ? (EVENT_META[ctx.day.event].rates[r] ?? 1) : 1;
    return w * e;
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
