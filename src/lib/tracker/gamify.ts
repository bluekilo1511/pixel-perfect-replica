import type { Materials } from "./extras";
// Pure gamification rules: pet, streak, shop, inventory. No browser APIs.

export type Species = "cat" | "lizard" | "dog" | "owl" | "whale";
export type Accessory = "gradcap" | "sunglasses" | "crown" | "wings";
export type AccessorySlot = "head" | "face" | "back";
/** Which slot each accessory occupies — the pet can wear one item per slot at the same time. */
export const ACCESSORY_SLOT: Record<Accessory, AccessorySlot> = {
  gradcap: "head",
  crown: "head",
  sunglasses: "face",
  wings: "back",
};
export const ACCESSORY_SLOTS: AccessorySlot[] = ["head", "face", "back"];
export const emptyAccessories = (): Record<AccessorySlot, Accessory | null> => ({
  head: null,
  face: null,
  back: null,
});
export type DecorId =
  | "lamp"
  | "plant"
  | "shelf"
  | "poster"
  | "teddy"
  | "fairy"
  | "galaxy"
  | "starClock"
  | "moonLamp"
  | "phoenix";
export type Mood = "excited" | "normal" | "hungry" | "sulky";

export interface PetState {
  species: Species;
  ownedSpecies: Species[];
  accessories: Record<AccessorySlot, Accessory | null>;
  ownedAccessories: Accessory[];
  auraOwned: AuraId[]; // cosmic aura colors bought for the wings accessory
  auraActive: AuraId | null;
  decorOwned: DecorId[]; // decorations bought for the pet room
  decorActive: DecorId[]; // placed in the room (max MAX_ACTIVE_DECOR)
  hunger: number; // 0-100 (Độ no)
  happiness: number; // 0-100
  lastDecayAt: string; // ISO
  petLevel: number;
  petXp: number;
  petName?: string; // custom nickname, editable
}

export interface StreakState {
  freezeActive?: boolean;
  count: number;
  best: number;
  lastQualifiedDate: string | null; // day with >=3 completed tasks
  today: { date: string; done: number };
  lastCheckDate: string | null;
  restDates: string[]; // manually marked days off — the streak survives them
}

export interface Inventory {
  items: Record<string, number>; // food/toy id -> qty
  freezes: number; // 🧊
  materials: Materials; // crafting materials
}

export const STREAK_GOAL = 3;
export const POMODORO_MINUTES = 25;
export const POMODORO_REWARD = 5;
export const HUNGER_DECAY = 2;
export const HAPPY_DECAY = 1.5;

export const SPECIES: Record<Species, { emoji: string; name: string; price: number }> = {
  cat: { emoji: "🐱", name: "Mèo", price: 0 },
  lizard: { emoji: "🦎", name: "Thằn Lằn", price: 10 },
  dog: { emoji: "🐶", name: "Cún", price: 12 },
  owl: { emoji: "🦉", name: "Cú", price: 15 },
  whale: { emoji: "🐳", name: "Cá Voi Xanh", price: 20 },
};

export const ACCESSORIES: Record<
  Accessory,
  { emoji: string; name: string; price: number; craftOnly?: boolean }
> = {
  gradcap: { emoji: "🎓", name: "Mũ cử nhân", price: 5 },
  sunglasses: { emoji: "🕶️", name: "Kính râm", price: 6 },
  crown: { emoji: "👑", name: "Vương miện", price: 12 },
  wings: { emoji: "🪽", name: "Cánh Thiên Thần", price: 0, craftOnly: true },
};

/** Cosmic aura colors for the evolved wings accessory. Basic colors cost 😺 coins,
 *  multi-color premium ones cost 🦎 gems. "stardust" is the free default look. */
export type AuraId =
  "stardust" | "ocean" | "emerald" | "violet" | "rose" | "sunset" | "aurora" | "cosmic";

export interface AuraDef {
  name: string;
  colors: [string, string]; // inner glow, outer glow
  price: number;
  currency: "coins" | "gems";
}

export const AURAS: Record<AuraId, AuraDef> = {
  stardust: { name: "Bụi Sao", colors: ["#e0e7ff", "#93c5fd"], price: 0, currency: "coins" },
  ocean: { name: "Xanh Đại Dương", colors: ["#7dd3fc", "#38bdf8"], price: 15, currency: "coins" },
  emerald: { name: "Lục Bảo", colors: ["#6ee7b7", "#34d399"], price: 15, currency: "coins" },
  violet: { name: "Tím Hư Không", colors: ["#c4b5fd", "#a78bfa"], price: 15, currency: "coins" },
  rose: { name: "Hồng Tinh Thạch", colors: ["#fda4af", "#fb7185"], price: 18, currency: "coins" },
  sunset: { name: "Hoàng Hôn", colors: ["#fdba74", "#f472b6"], price: 20, currency: "coins" },
  aurora: { name: "Cực Quang", colors: ["#67e8f9", "#a3e635"], price: 5, currency: "gems" },
  cosmic: { name: "Thiên Hà Ba Màu", colors: ["#f472b6", "#60a5fa"], price: 8, currency: "gems" },
};

/** Buys an aura color; returns null when it is already owned. Payment stays in the caller. */
export function buyAura(pet: PetState, id: AuraId): PetState | null {
  if (id === "stardust" || !AURAS[id] || pet.auraOwned.includes(id)) return null;
  return {
    ...pet,
    auraOwned: [...pet.auraOwned, id],
    auraActive: pet.auraActive ?? id, // auto-equip the first color bought
  };
}

/** Selects or deselects an owned aura color; null when not owned. */
export function toggleAura(pet: PetState, id: AuraId): PetState | null {
  if (!pet.auraOwned.includes(id)) return null;
  return { ...pet, auraActive: pet.auraActive === id ? null : id };
}

/** Emoji-overlay placement (Tailwind classes) for each accessory slot, tuned per species glyph. */
export const ACCESSORY_UI: Record<AccessorySlot, Record<Species, string>> = {
  back: {
    cat: "top-[34%] left-1/2 -translate-x-1/2 text-6xl opacity-90",
    lizard: "top-[34%] left-1/2 -translate-x-1/2 text-6xl opacity-90",
    dog: "top-[34%] left-1/2 -translate-x-1/2 text-6xl opacity-90",
    owl: "top-[34%] left-1/2 -translate-x-1/2 text-6xl opacity-90",
    whale: "top-[34%] left-1/2 -translate-x-1/2 text-6xl opacity-90",
  },
  head: {
    cat: "-top-6 left-1/2 -translate-x-1/2 text-4xl",
    dog: "-top-6 left-1/2 -translate-x-1/2 text-4xl",
    owl: "-top-5 left-1/2 -translate-x-1/2 text-4xl",
    whale: "-top-6 left-[44%] -translate-x-1/2 text-4xl",
    lizard: "-top-7 left-[42%] -translate-x-1/2 text-4xl",
  },
  face: {
    cat: "top-[32%] left-1/2 -translate-x-1/2 text-4xl",
    dog: "top-[16%] left-1/2 -translate-x-1/2 text-3xl",
    owl: "top-[6%] left-1/2 -translate-x-1/2 text-4xl",
    whale: "top-[20%] left-[36%] -translate-x-1/2 text-3xl",
    lizard: "top-[2%] left-[42%] -translate-x-1/2 text-2xl",
  },
};

export const MAX_ACTIVE_DECOR = 8; // All decorations can be placed at once

/** Pet-room decorations, bought with 🦎 like head accessories. Purely cosmetic. */
export const DECORATIONS: Record<
  DecorId,
  { emoji: string; name: string; price: number; marketOnly?: boolean }
> = {
  lamp: { emoji: "💡", name: "Đèn học", price: 4 },
  plant: { emoji: "🪴", name: "Cây xanh", price: 5 },
  shelf: { emoji: "📚", name: "Kệ sách mini", price: 6 },
  poster: { emoji: "🖼️", name: "Poster động lực", price: 5 },
  teddy: { emoji: "🧸", name: "Gấu bông", price: 8 },
  fairy: { emoji: "🧚", name: "Đèn sao treo", price: 10 },
  galaxy: { emoji: "🌌", name: "Tranh dải ngân hà", price: 30, marketOnly: true },
  starClock: { emoji: "🪐", name: "Đồng hồ sao", price: 25, marketOnly: true },
  moonLamp: { emoji: "🌙", name: "Đèn Trăng Non", price: 40, marketOnly: true },
  phoenix: { emoji: "🔥", name: "Tranh Phượng Hoàng", price: 45, marketOnly: true },
};

/** Buys a room decoration; returns null when it is already owned. Payment stays in the caller. */
export function buyDecor(pet: PetState, id: DecorId): PetState | null {
  if (pet.decorOwned.includes(id)) return null;
  return { ...pet, decorOwned: [...pet.decorOwned, id] };
}

/** Places or removes a decoration; null when not owned, placed=false when the room is full. */
export function toggleDecor(pet: PetState, id: DecorId): { pet: PetState; placed: boolean } | null {
  if (!pet.decorOwned.includes(id)) return null;
  if (pet.decorActive.includes(id))
    return { pet: { ...pet, decorActive: pet.decorActive.filter((x) => x !== id) }, placed: false };
  if (pet.decorActive.length >= MAX_ACTIVE_DECOR) return { pet, placed: false };
  return { pet: { ...pet, decorActive: [...pet.decorActive, id] }, placed: true };
}

export const FREEZE_PRICE = 15;

export const CONSUMABLES: Record<
  string,
  { emoji: string; name: string; price: number; hunger: number; happiness: number }
> = {
  fish: { emoji: "🐟", name: "Cá khô", price: 3, hunger: 30, happiness: 0 },
  cake: { emoji: "🍰", name: "Bánh thưởng", price: 5, hunger: 40, happiness: 5 },
  yarn: { emoji: "🧶", name: "Cuộn len", price: 4, hunger: 0, happiness: 20 },
  ball: { emoji: "⚽", name: "Bóng nảy", price: 8, hunger: 0, happiness: 40 },
  donut: { emoji: "🍩", name: "Bánh donut", price: 6, hunger: 35, happiness: 10 },
  plush: { emoji: "🧸", name: "Gấu bông", price: 7, hunger: 0, happiness: 35 },
  balloon: { emoji: "🎈", name: "Bóng bay", price: 10, hunger: 0, happiness: 50 },
};

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Reads accessories from new ({head,face,back}) or old (`accessory`) data — never loses a worn item. */
export function normalizeAccessories(
  raw: Record<string, unknown>,
): Record<AccessorySlot, Accessory | null> {
  const ac = Object.keys(ACCESSORIES) as Accessory[];
  const out = emptyAccessories();
  const rawAc = raw.accessories;
  if (rawAc && typeof rawAc === "object") {
    const slots = (rawAc ?? {}) as Record<string, unknown>;
    for (const slot of ACCESSORY_SLOTS) {
      const v = slots[slot];
      if (
        typeof v === "string" &&
        ac.includes(v as Accessory) &&
        ACCESSORY_SLOT[v as Accessory] === slot
      )
        out[slot] = v as Accessory;
    }
  }
  // Legacy single `accessory` field still fills an empty slot — new saves always
  // carry an (often empty) `accessories` object, so it must merge, not branch.
  if (typeof raw.accessory === "string" && ac.includes(raw.accessory as Accessory)) {
    const legacy = raw.accessory as Accessory;
    const slot = ACCESSORY_SLOT[legacy];
    if (!out[slot]) out[slot] = legacy;
  }
  return out;
}

export function defaultPet(now = new Date()): PetState {
  return {
    species: "cat",
    ownedSpecies: ["cat"],
    accessories: emptyAccessories(),
    ownedAccessories: [],
    auraOwned: [],
    auraActive: null,
    decorOwned: [],
    decorActive: [],
    hunger: 80,
    happiness: 80,
    lastDecayAt: now.toISOString(),
    petLevel: 1,
    petXp: 0,
  };
}
export function defaultStreak(today: string): StreakState {
  return {
    count: 0,
    best: 0,
    lastQualifiedDate: null,
    today: { date: today, done: 0 },
    lastCheckDate: today,
    restDates: [],
  };
}

/**
 * Marks or unmarks a day off. A day the user already qualified cannot become a
 * rest day (it already counted). Keeps only the 60 most recent entries.
 */
export function toggleRestDay(s: StreakState, date: string): StreakState | null {
  if (s.lastQualifiedDate === date) return null;
  const has = s.restDates.includes(date);
  const restDates = has
    ? s.restDates.filter((d) => d !== date)
    : [...s.restDates.filter((d) => d !== date), date].slice(-60);
  return { ...s, restDates };
}
export const defaultInventory = (): Inventory => ({
  items: {},
  freezes: 0,
  materials: { magicFeather: 0, starShard: 0, mysticHerb: 0 },
});

/** -2% no, -1.5% vui for every full hour elapsed since lastDecayAt. `mult` scales the decay (weather debuff). */
export function decayPet(pet: PetState, now = new Date(), mult = 1): PetState {
  const last = new Date(pet.lastDecayAt).getTime();
  if (!Number.isFinite(last)) return { ...pet, lastDecayAt: now.toISOString() };
  const hours = Math.floor((now.getTime() - last) / 3_600_000);
  if (hours <= 0) return pet;
  return {
    ...pet,
    hunger: clamp(pet.hunger - HUNGER_DECAY * hours * mult),
    happiness: clamp(pet.happiness - HAPPY_DECAY * hours * mult),
    lastDecayAt: new Date(last + hours * 3_600_000).toISOString(),
  };
}

export function moodOf(pet: PetState): Mood {
  if (pet.happiness < 30) return "sulky";
  if (pet.hunger < 40) return "hungry";
  if (pet.hunger > 80 && pet.happiness > 80) return "excited";
  return "normal";
}

export const MOOD_META: Record<Mood, { face: string; label: string; lines: string[] }> = {
  excited: {
    face: "🤩",
    label: "Hưng phấn",
    lines: [
      "Yeah! Mình đang tràn năng lượng!",
      "Làm thêm task nữa đi, vui quá!",
      "Bạn là số 1! 🎉",
      "Nhảy nhót cùng mình nào~",
    ],
  },
  normal: {
    face: "🙂",
    label: "Bình thường",
    lines: [
      "Hôm nay mình học gì nhỉ?",
      "Cố lên nhé, mình ở đây!",
      "Uống nước chưa đó? 💧",
      "Một phiên nữa thôi!",
    ],
  },
  hungry: {
    face: "🥺",
    label: "Đói lả",
    lines: ["Bụng mình kêu ọt ọt…", "Cho mình ăn chút gì đi 🍖", "Đói quá không học nổi…"],
  },
  sulky: {
    face: "😤",
    label: "Hờn dỗi",
    lines: [
      "Hứ! Bỏ rơi mình lâu quá!",
      "Không chơi với bạn nữa đâu…",
      "Chơi với mình chút đi mà 😢",
    ],
  },
};

export const randomLine = (pet: PetState) => {
  const lines = MOOD_META[moodOf(pet)].lines;
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0]!;
};

export const bumpPet = (pet: PetState, hunger: number, happiness: number): PetState => ({
  ...pet,
  hunger: clamp(pet.hunger + hunger),
  happiness: clamp(pet.happiness + happiness),
});

/** Streak multiplier: 2-3 days x1.2, 4-6 x1.5, >=7 x2.0 (max). */
export function streakMultiplier(count: number): number {
  if (count >= 7) return 2;
  if (count >= 4) return 1.5;
  if (count >= 2) return 1.2;
  return 1;
}

export function daysBetween(a: string, b: string): number {
  const pa = a.split("-").map(Number);
  const pb = b.split("-").map(Number);
  const da = Date.UTC(pa[0]!, pa[1]! - 1, pa[2]!);
  const db = Date.UTC(pb[0]!, pb[1]! - 1, pb[2]!);
  return Math.round((db - da) / 86_400_000);
}
/** Fixed Vietnamese holidays (MM-DD): Tết Dương lịch, 30/4, 1/5, Quốc khánh 2/9. */
export const VN_HOLIDAYS = ["01-01", "04-30", "05-01", "09-02"];
export const isHoliday = (date: string) => VN_HOLIDAYS.includes(date.slice(5));
/** Record one completed task today. When the 3rd lands, streak +1 (or restarts at 1). */
export function recordCompletion(s: StreakState, today: string): StreakState {
  const done = (s.today.date === today ? s.today.done : 0) + 1;
  let next: StreakState = { ...s, freezeActive: false, today: { date: today, done } };
  if (done >= STREAK_GOAL && s.lastQualifiedDate !== today) {
    const continues = s.lastQualifiedDate !== null && daysBetween(s.lastQualifiedDate, today) === 1;
    const count = continues ? s.count + 1 : 1;
    next = { ...next, count, best: Math.max(s.best, count), lastQualifiedDate: today };
  }
  return next;
}

/** On a new day: break the streak if a day was missed, unless exactly 1 day was missed and a 🧊 is available. */
export function checkStreak(
  s: StreakState,
  inv: Inventory,
  today: string,
): { streak: StreakState; inventory: Inventory; usedFreeze: boolean; broke: boolean } {
  if (s.lastCheckDate === today)
    return { streak: s, inventory: inv, usedFreeze: false, broke: false };
  let streak: StreakState = {
    ...s,
    lastCheckDate: today,
    today: s.today.date === today ? s.today : { date: today, done: 0 },
  };
  let inventory = inv;
  let usedFreeze = false;
  let broke = false;
  const rest = Array.isArray(s.restDates) ? s.restDates : [];
  if (s.lastQualifiedDate && s.count > 0) {
    const missed = daysBetween(s.lastQualifiedDate, today) - 1;
    const missedDays: string[] = [];
    for (let i = 1; i <= missed; i++) missedDays.push(shiftDate(today, -i));
    if (missed === 1 && isHoliday(shiftDate(today, -1))) {
      streak = { ...streak, lastQualifiedDate: shiftDate(today, -1) };
    } else if (missed >= 1 && missedDays.every((d) => rest.includes(d))) {
      // Every skipped day was manually marked as a day off — the chain survives.
      streak = { ...streak, lastQualifiedDate: shiftDate(today, -1) };
    } else if (missed === 1 && inv.freezes > 0) {
      const yesterday = shiftDate(today, -1);
      streak = { ...streak, lastQualifiedDate: yesterday, freezeActive: true };
      inventory = { ...inv, freezes: inv.freezes - 1 };
      usedFreeze = true;
    } else if (missed >= 1) {
      streak = { ...streak, count: 0, freezeActive: false };
      broke = true;
    }
  }
  return { streak, inventory, usedFreeze, broke };
}

export function shiftDate(d: string, days: number): string {
  const p = d.split("-").map(Number);
  const dt = new Date(Date.UTC(p[0]!, p[1]! - 1, p[2]! + days));
  return dt.toISOString().slice(0, 10);
}

export function normalizePet(rawInput: unknown, now = new Date()): PetState {
  const b = defaultPet(now);
  if (!rawInput || typeof rawInput !== "object") return b;
  const raw = rawInput as Record<string, unknown>;
  const sp = Object.keys(SPECIES) as Species[];
  const ac = Object.keys(ACCESSORIES) as Accessory[];
  const dec = Object.keys(DECORATIONS) as DecorId[];
  const owned = Array.isArray(raw.ownedSpecies)
    ? raw.ownedSpecies.filter((x) => sp.includes(x as Species))
    : [];
  const decorOwned = Array.isArray(raw.decorOwned)
    ? raw.decorOwned.filter((x: unknown) => dec.includes(x as DecorId))
    : [];
  const decorActive = Array.from(
    new Set<DecorId>(Array.isArray(raw.decorActive) ? raw.decorActive : []),
  )
    .filter((x) => dec.includes(x) && decorOwned.includes(x))
    .slice(0, MAX_ACTIVE_DECOR);
  const ownedAccessories = Array.isArray(raw.ownedAccessories)
    ? raw.ownedAccessories.filter((x) => ac.includes(x as Accessory))
    : [];
  const auraIds = Object.keys(AURAS) as AuraId[];
  const auraOwned = Array.from(
    new Set<AuraId>(
      (Array.isArray(raw.auraOwned) ? raw.auraOwned : []).filter((x) =>
        auraIds.includes(x as AuraId),
      ),
    ),
  );
  const auraActive =
    typeof raw.auraActive === "string" &&
    auraIds.includes(raw.auraActive as AuraId) &&
    (raw.auraActive === "stardust" || auraOwned.includes(raw.auraActive as AuraId))
      ? (raw.auraActive as AuraId)
      : null;
  return {
    species: sp.includes(raw.species as Species) ? (raw.species as Species) : "cat",
    ownedSpecies: Array.from(new Set<Species>(["cat", ...owned])),
    accessories: normalizeAccessories(raw),
    ownedAccessories,
    auraOwned,
    auraActive,
    decorOwned,
    decorActive,
    hunger: typeof raw.hunger === "number" ? clamp(raw.hunger) : b.hunger,
    happiness: typeof raw.happiness === "number" ? clamp(raw.happiness) : b.happiness,
    lastDecayAt: typeof raw.lastDecayAt === "string" ? raw.lastDecayAt : b.lastDecayAt,
    petLevel: typeof raw.petLevel === "number" && raw.petLevel >= 1 ? Math.floor(raw.petLevel) : 1,
    petXp: typeof raw.petXp === "number" && raw.petXp >= 0 ? raw.petXp : 0,
    ...(typeof raw.petName === "string" && raw.petName.trim()
      ? { petName: raw.petName.trim().slice(0, 20) }
      : {}),
  };
}
