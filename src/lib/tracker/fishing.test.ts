import { describe, expect, it } from "vitest";
import {
  biteDelay,
  canCast,
  CAST_COOLDOWN_MS,
  claimFishQuests,
  dailyFishQuests,
  EVENT_META,
  feedCatch,
  fishingDayFor,
  fishDayState,
  FISHING_ZONES,
  FISH_TABLE,
  FISH_TOTAL_WEIGHT,
  landedCatch,
  pickCatch,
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
    // sea has no commons — spicy zone
    expect(zoneTable(FISHING_ZONES[2]!).every((f) => f.rarity !== "common")).toBe(true);
  });

  it("zoneUnlocked gates by lifetime fishCaught", () => {
    const d = defaultData();
    expect(zoneUnlocked(d, "pond")).toBe(true);
    expect(zoneUnlocked(d, "river")).toBe(false);
    d.fishCaught = 100;
    expect(zoneUnlocked(d, "river")).toBe(true);
    expect(zoneUnlocked(d, "sea")).toBe(true);
  });

  it("pickCatch respects zone filter + weather weights", () => {
    // pond zone: no rare+ fish ever
    for (let i = 0; i < 200; i++) {
      const f = pickCatch(Math.random, { zone: "pond", day: fishingDayFor("2025-01-01") });
      expect(["common", "uncommon"]).toContain(f.rarity);
    }
    // sea zone: only rare+
    for (let i = 0; i < 200; i++) {
      const f = pickCatch(Math.random, { zone: "sea" });
      expect(["rare", "epic", "legendary"]).toContain(f.rarity);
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
