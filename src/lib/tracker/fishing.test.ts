import { describe, expect, it } from "vitest";
import {
  biteDelay,
  canCast,
  CAST_COOLDOWN_MS,
  feedCatch,
  FISH_TABLE,
  FISH_TOTAL_WEIGHT,
  pickCatch,
  sellCatch,
  sellValue,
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
