// Pure rules for the "Đầm Câu Cá" mini-game in the Kingdom: cast → wait for a
// bite → sell the catch for 😺 or feed it to the pet. No browser APIs, no
// timers — the component owns the waiting state, these functions stay testable.
import type { AppData } from "./model";
import { addMaterial } from "./model";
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

/** Weighted random pick from the catch table. */
export function pickCatch(random: () => number = Math.random): FishSpec {
  let roll = random() * FISH_TOTAL_WEIGHT;
  for (const f of FISH_TABLE) {
    roll -= f.weight;
    if (roll <= 0) return f;
  }
  return FISH_TABLE[FISH_TABLE.length - 1]!;
}

/** Random bite delay in ms — the bobber dips somewhere between min and max. */
export function biteDelay(random: () => number = Math.random): number {
  return BITE_MIN_MS + random() * (BITE_MAX_MS - BITE_MIN_MS);
}

export function canCast(lastCastAt: number, now: number, cooldownMs = CAST_COOLDOWN_MS): boolean {
  return now - lastCastAt >= cooldownMs;
}

export function sellValue(fish: FishSpec[]): number {
  return fish.reduce((a, f) => a + f.coins, 0);
}

/** Sells the whole bucket: coins to 😺, guaranteed materials to the inventory. */
export function sellCatch(data: AppData, fish: FishSpec[]): AppData {
  if (!fish.length) return data;
  let next: AppData = {
    ...data,
    game: { ...data.game, catCoins: data.game.catCoins + sellValue(fish) },
    fishCaught: (data.fishCaught ?? 0) + fish.length,
  };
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
  let next: AppData = { ...data, petState: xp.pet, fishCaught: (data.fishCaught ?? 0) + 1 };
  if (fish.material) next = addMaterial(next, fish.material, 1);
  return { data: next, pet: xp.pet, levelsGained: xp.levelsGained, evolved: xp.evolved };
}
