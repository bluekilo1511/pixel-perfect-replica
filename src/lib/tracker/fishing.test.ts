import { describe, expect, it } from "vitest";
import {
  addFishInv,
  biteDelay,
  buyRod,
  canCast,
  CAST_COOLDOWN_MS,
  claimFishQuests,
  dailyFishQuests,
  effectiveRodStats,
  enchantRod,
  EVENT_META,
  feedCatch,
  fishingDayFor,
  fishDayState,
  fishPetXp,
  fishPrice,
  FISHING_ZONES,
  FISH_MUTATIONS,
  FISH_TABLE,
  FISH_TOTAL_WEIGHT,
  landedCatch,
  pickCatch,
  removeFishInv,
  rodTier,
  ROD_TIERS,
  releaseFish,
  rollCatchVariant,
  applyStrike,
  strikeGrade,
  sellCatch,
  sellValue,
  WEATHER_META,
  zoneTable,
  zoneUnlocked,
} from "./fishing";
import { defaultPet } from "./gamify";
import { defaultData } from "./model";

describe("fishing", () => {
  it("catch table weights are positive and sum correctly", () => {
    expect(FISH_TOTAL_WEIGHT).toBeCloseTo(100, 5);
    for (const f of FISH_TABLE) {
      expect(f.weight).toBeGreaterThan(0);
      expect(f.coins).toBeGreaterThan(0);
      expect(f.petXp).toBeGreaterThan(0);
    }
  });

  it("pickCatch respects the weight table", () => {
    const common = FISH_TABLE.filter((f) => f.rarity === "common");
    expect(pickCatch(() => 0).rarity).toBe(common[0]!.rarity);
    // roll just below 1 → still inside the first (heaviest) bucket
    expect(pickCatch(() => 0.001).rarity).toBe("common");
    // roll ~0.999 → lands on the legendary tail
    expect(pickCatch(() => 0.999).rarity).toBe("legendary");
    expect(pickCatch(() => 1)).toBe(FISH_TABLE[FISH_TABLE.length - 1]);
  });

  it("biteDelay stays within bounds", () => {
    expect(biteDelay(() => 0)).toBeGreaterThanOrEqual(1100);
    expect(biteDelay(() => 0.999)).toBeLessThanOrEqual(4200);
  });

  it("canCast enforces the cooldown", () => {
    const t0 = 1_000_000;
    expect(canCast(t0 - CAST_COOLDOWN_MS, t0)).toBe(true);
    expect(canCast(t0 - CAST_COOLDOWN_MS + 1, t0)).toBe(false);
    expect(canCast(0, t0)).toBe(true);
  });

  it("sellCatch adds coins and guaranteed materials", () => {
    const data = defaultData();
    const epic = FISH_TABLE.find((f) => f.material)!;
    const next = sellCatch(data, [epic, epic]);
    expect(next.game.catCoins).toBe(data.game.catCoins + epic.coins * 2);
    expect(next.inventory.materials[epic.material!]).toBe(2);
    expect(sellValue([epic, epic])).toBe(epic.coins * 2);
  });

  it("feedCatch boosts pet hunger/happiness and grants XP", () => {
    const data = { ...defaultData(), petState: { ...defaultPet(), hunger: 10, happiness: 10 } };
    const fish = FISH_TABLE[0]!;
    const r = feedCatch(data, fish);
    expect(r.pet.hunger).toBeGreaterThan(10);
    expect(r.pet.happiness).toBeGreaterThan(10);
    expect(r.pet.petXp).toBeGreaterThan(0);
  });
});

describe("fishing day (weather/event/zones)", () => {
  it("fishingDayFor is deterministic per date", () => {
    const a = fishingDayFor("2025-06-01");
    const b = fishingDayFor("2025-06-01");
    const c = fishingDayFor("2025-06-02");
    expect(a).toEqual(b);
    expect(WEATHER_META[a.weather]).toBeDefined();
    if (a.event) expect(EVENT_META[a.event]).toBeDefined();
    // different dates usually differ somewhere (not guaranteed, just check shape)
    expect(c.weather).toBeDefined();
  });

  it("zone tables only contain allowed rarities", () => {
    for (const z of FISHING_ZONES) {
      const table = zoneTable(z);
      expect(table.length).toBeGreaterThan(0);
      for (const f of table) expect(z.rarities).toContain(f.rarity);
    }
    // abyss chỉ có epic/legendary — endgame zone
    const abyss = FISHING_ZONES.find((z) => z.id === "abyss")!;
    expect(zoneTable(abyss).every((f) => f.rarity === "epic" || f.rarity === "legendary")).toBe(
      true,
    );
    // pond chỉ toàn common
    const pond = FISHING_ZONES.find((z) => z.id === "pond")!;
    expect(zoneTable(pond).every((f) => f.rarity === "common")).toBe(true);
  });

  it("zoneUnlocked gates by lifetime fishCaught", () => {
    const d = defaultData();
    expect(zoneUnlocked(d, "pond")).toBe(true);
    expect(zoneUnlocked(d, "creek")).toBe(false);
    expect(zoneUnlocked(d, "abyss")).toBe(false);
    d.fishCaught = 200;
    for (const z of FISHING_ZONES) expect(zoneUnlocked(d, z.id)).toBe(true);
  });

  it("pickCatch respects zone filter + weather weights", () => {
    // pond zone: chỉ common
    for (let i = 0; i < 200; i++) {
      const f = pickCatch(Math.random, { zone: "pond", day: fishingDayFor("2025-01-01") });
      expect(f.rarity).toBe("common");
    }
    // sea zone: rare + epic (không còn legendary — legendary chỉ ở abyss)
    for (let i = 0; i < 200; i++) {
      const f = pickCatch(Math.random, { zone: "sea" });
      expect(["rare", "epic"]).toContain(f.rarity);
    }
    // abyss: epic + legendary
    for (let i = 0; i < 200; i++) {
      const f = pickCatch(Math.random, { zone: "abyss" });
      expect(["epic", "legendary"]).toContain(f.rarity);
    }
    // no ctx → full table still works (backward compat)
    expect(pickCatch(() => 0.999).rarity).toBe("legendary");
  });
});

describe("daily counters + quests", () => {
  it("landedCatch counts catches, dex and rarePlus", () => {
    const d = defaultData();
    const rare = FISH_TABLE.find((f) => f.rarity === "rare")!;
    const next = landedCatch(landedCatch(d, FISH_TABLE[0]!), rare);
    expect(next.fishCaught).toBe(2);
    expect(next.fishDex![FISH_TABLE[0]!.name]).toBe(1);
    expect(next.fishDex![rare.name]).toBe(1);
    expect(fishDayState(next).caught).toBe(2);
    expect(fishDayState(next).rarePlus).toBe(1);
  });

  it("sellCatch applies event coin multiplier and tracks soldCoins", () => {
    const d = defaultData();
    const fish = [FISH_TABLE[0]!, FISH_TABLE[0]!];
    const next = sellCatch(d, fish, { coinMult: 2 });
    expect(next.game.catCoins).toBe(d.game.catCoins + fish[0]!.coins * 2 * 2);
    expect(fishDayState(next).soldCoins).toBe(fish[0]!.coins * 4);
  });

  it("dailyFishQuests is deterministic and claimFishQuests pays once", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(dailyFishQuests(today)).toEqual(dailyFishQuests(today));
    expect(dailyFishQuests(today).length).toBe(3);

    // craft a state that completes a "caught" quest if present
    let d = defaultData();
    const quests = dailyFishQuests(today);
    const catchQuest = quests.find((q) => q.stat === "caught");
    if (catchQuest) {
      for (let i = 0; i < catchQuest.target; i++) d = landedCatch(d, FISH_TABLE[0]!);
      const coinsBefore = d.game.catCoins;
      const r1 = claimFishQuests(d);
      expect(r1.claimed.map((q) => q.id)).toContain(catchQuest.id);
      expect(r1.data.game.catCoins).toBe(coinsBefore + catchQuest.reward);
      // second claim pays nothing
      const r2 = claimFishQuests(r1.data);
      expect(r2.claimed).toHaveLength(0);
    }
  });
});

describe("mutations / size / rods / inventory", () => {
  it("FISH_TABLE still sums to 100 with the bigger roster", () => {
    expect(FISH_TOTAL_WEIGHT).toBeCloseTo(100, 5);
    expect(FISH_TABLE.length).toBeGreaterThanOrEqual(15);
  });

  it("rollCatchVariant assigns id, size and occasional mutation", () => {
    const base = FISH_TABLE[0]!;
    const plain = rollCatchVariant(base, {}, () => 0.99);
    expect(plain.id).toBeTruthy();
    expect(plain.size).toBeGreaterThan(0);
    expect(plain.mutation).toBeUndefined();

    // force a mutation roll: first random() < totalMut → pick rainbow-heavy rng
    const mut = rollCatchVariant(base, { event: true, rodLuck: 1.5 }, () => 0.0001);
    expect(mut.mutation).toBeDefined();
    expect(FISH_MUTATIONS[mut.mutation!].mult).toBeGreaterThan(1);
  });

  it("fishPrice multiplies mutation and size bonus", () => {
    const base = FISH_TABLE[0]!;
    expect(fishPrice(base)).toBe(base.coins);
    const golden = { ...base, mutation: "golden" as const, size: 400 };
    // 3 😺 × 3 (mutation) × (1 + 0.6 size cap→ min(0.6, 1)=0.6 → ×1.6) = round(3*3*1.6)=14
    expect(fishPrice(golden)).toBe(Math.round(base.coins * 3 * 1.6));
  });

  it("sellValue uses fishPrice so mutated fish sell for more", () => {
    const base = FISH_TABLE[0]!;
    const mut = { ...base, mutation: "diamond" as const };
    expect(sellValue([mut])).toBeGreaterThan(sellValue([base]));
  });

  it("fishPetXp grows with size", () => {
    const base = FISH_TABLE[0]!;
    expect(fishPetXp({ ...base, size: 200 })).toBeGreaterThan(fishPetXp(base));
  });

  it("addFishInv/removeFishInv manage the persistent inventory", () => {
    let d = defaultData();
    const fish = rollCatchVariant(FISH_TABLE[0]!);
    const r1 = addFishInv(d, fish);
    expect(r1.ok).toBe(true);
    expect(r1.data.fishInv).toHaveLength(1);
    d = r1.data;
    const r2 = removeFishInv(d, fish);
    expect(r2.fishInv).toHaveLength(0);
  });

  it("addFishInv refuses when inventory is full", () => {
    const d = defaultData();
    // Kho đầy theo capacity thật — level Kho Vật Tư derive từ chính fishInv,
    // nên fill quá capacity để chắc chắn (capacity tăng theo level).
    d.fishInv = Array.from({ length: 200 }, (_, i) => ({
      ...FISH_TABLE[0]!,
      id: `f${i}`,
    }));
    const r = addFishInv(d, rollCatchVariant(FISH_TABLE[0]!));
    expect(r.ok).toBe(false);
    expect(r.data.fishInv!.length).toBeGreaterThanOrEqual(130);
  });

  it("buyRod upgrades sequentially and spends coins", () => {
    const d = defaultData();
    expect(rodTier(d).name).toBe(ROD_TIERS[0]!.name);
    // can't skip to tier 2
    expect(buyRod(d, 2)).toBe(d);
    // can't afford tier 1 with 0 coins
    expect(buyRod(d, 1)).toBe(d);
    d.game.catCoins = 1000;
    const r1 = buyRod(d, 1);
    expect(r1.fishRod).toBe(1);
    expect(r1.game.catCoins).toBe(850);
    expect(rodTier(r1).cooldownSec).toBe(ROD_TIERS[1]!.cooldownSec);
    const r2 = buyRod(r1, 2);
    expect(r2.fishRod).toBe(2);
    expect(r2.game.catCoins).toBe(450);
    // max tier reached — buying again does nothing
    expect(buyRod({ ...r2, fishRod: 3 }, 3)).toEqual({ ...r2, fishRod: 3 });
  });
});

describe("rod stats + enchant", () => {
  it("effectiveRodStats combines tier + affixes", () => {
    const d = defaultData();
    d.fishRod = 3; // Kim Cương
    d.rodEnchant = { affixes: ["lucky", "rich"] };
    const s = effectiveRodStats(d);
    expect(s.luck).toBeCloseTo(ROD_TIERS[3]!.luck + 0.2);
    expect(s.coinMult).toBeCloseTo(ROD_TIERS[3]!.coinMult * 1.25);
    expect(s.cooldownSec).toBe(ROD_TIERS[3]!.cooldownSec);
  });

  it("enchantRod spends materials + coins and rolls 1-3 affixes", () => {
    const d = defaultData();
    d.game.catCoins = 100;
    d.inventory.materials.starShard = 2;
    d.inventory.materials.mysticHerb = 2;
    const next = enchantRod(d, () => 0.5);
    expect(next).not.toBe(d);
    expect(next.game.catCoins).toBe(70);
    expect(next.inventory.materials.starShard).toBe(1);
    expect(next.inventory.materials.mysticHerb).toBe(1);
    expect(next.rodEnchant!.affixes.length).toBeGreaterThanOrEqual(1);
    expect(next.rodEnchant!.affixes.length).toBeLessThanOrEqual(3);
    // reroll replaces affixes
    const next2 = enchantRod(next, () => 0.9);
    expect(next2.rodEnchant).toBeDefined();
  });

  it("enchantRod refuses without materials", () => {
    const d = defaultData();
    d.game.catCoins = 100;
    expect(enchantRod(d)).toBe(d);
  });

  it("weather mutMult differs per weather", () => {
    expect(WEATHER_META.aurora.mutMult).toBeGreaterThan(WEATHER_META.sunny.mutMult);
    expect(WEATHER_META.storm.mutMult).toBeGreaterThan(1);
  });
});

describe("releaseFish (phóng sinh)", () => {
  it("gives small coins for common/uncommon, pet happiness, counts releases", () => {
    const d = defaultData();
    const common = { ...FISH_TABLE[0]!, id: "x1" }; // common
    const r = releaseFish(d, common);
    expect(r.coins).toBeGreaterThanOrEqual(1);
    expect(r.data.fishReleased).toBe(1);
    expect(r.data.petState.happiness).toBeGreaterThan(d.petState.happiness);
    expect(r.data.game.catCoins).toBe(d.game.catCoins + r.coins);
  });

  it("rare+ fish give no release coins but still count + happiness", () => {
    const d = defaultData();
    const legendary = { ...FISH_TABLE.find((f) => f.rarity === "legendary")!, id: "x2" };
    const r = releaseFish(d, legendary);
    expect(r.coins).toBe(0);
    expect(r.data.fishReleased).toBe(1);
    expect(r.data.petState.happiness).toBeGreaterThan(d.petState.happiness);
  });

  it("conservation milestones grant bonus coins once", () => {
    const d = defaultData();
    d.fishReleased = 9;
    const fish = { ...FISH_TABLE[0]!, id: "x3" };
    const r = releaseFish(d, fish); // 10th release → mốc 10
    expect(r.conservationMilestone).toBe(10);
    expect(r.coins).toBeGreaterThan(0);
    expect(r.data.conservationClaimed).toBe(1);
    // releasing again doesn't re-grant
    const r2 = releaseFish(r.data, { ...fish, id: "x4" });
    expect(r2.conservationMilestone).toBeNull();
  });
});

describe("strike minigame", () => {
  it("strikeGrade maps offset to perfect/good/miss", () => {
    expect(strikeGrade(0)).toBe("perfect");
    expect(strikeGrade(0.1)).toBe("perfect");
    expect(strikeGrade(0.3)).toBe("good");
    expect(strikeGrade(0.9)).toBe("miss");
    expect(strikeGrade(-0.2)).toBe("good");
  });

  it("applyStrike buffs fish or escapes on miss", () => {
    const fish = { ...FISH_TABLE[0]!, id: "s1", size: 20 };
    const perfect = applyStrike(fish, "perfect")!;
    expect(perfect.coins).toBeGreaterThan(fish.coins);
    expect(perfect.size!).toBeGreaterThan(fish.size!);
    const miss = applyStrike(fish, "miss");
    expect(miss).toBeNull();
  });
});
