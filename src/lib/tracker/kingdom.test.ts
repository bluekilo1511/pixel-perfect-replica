import { describe, expect, it } from "vitest";
import { defaultData, dateStr, type AppData } from "./model";
import {
  applyUpgrade,
  bonusLevel,
  buildingBadge,
  buildingLevel,
  buildingPoints,
  canUpgrade,
  DERIVED_MAX_LEVEL,
  derivedLevel,
  KINGDOM_MAX_BONUS,
  KINGDOM_MAX_LEVEL,
  levelProgress,
  castleDecayMult,
  casinoFreeTickets,
  fishInvCapacity,
  fishLuckMult,
  forgeBonusYield,
  normalizeKingdom,
  shopPriceMult,
  upgradeCost,
} from "./kingdom";

const withCoins = (coins: number): AppData => ({
  ...defaultData(),
  game: { ...defaultData().game, catCoins: coins },
});

describe("normalizeKingdom", () => {
  it("returns empty bonus for garbage input", () => {
    expect(normalizeKingdom(null)).toEqual({ bonus: {} });
    expect(normalizeKingdom("x")).toEqual({ bonus: {} });
    expect(normalizeKingdom({ bonus: { shop: "nope", fish: -3 } })).toEqual({ bonus: {} });
  });

  it("keeps valid ids and clamps to max bonus", () => {
    const k = normalizeKingdom({ bonus: { shop: 2, fish: 99, bogus: 5 } });
    expect(k.bonus.shop).toBe(2);
    expect(k.bonus.fish).toBe(KINGDOM_MAX_BONUS);
    expect((k.bonus as Record<string, number>).bogus).toBeUndefined();
  });
});

describe("derivedLevel", () => {
  it("maps points to levels 1..5", () => {
    expect(derivedLevel(0)).toBe(1);
    expect(derivedLevel(39)).toBe(1);
    expect(derivedLevel(40)).toBe(2);
    expect(derivedLevel(120)).toBe(3);
    expect(derivedLevel(280)).toBe(4);
    expect(derivedLevel(600)).toBe(5);
    expect(derivedLevel(99999)).toBe(DERIVED_MAX_LEVEL);
  });
});

describe("buildingLevel / levelProgress", () => {
  it("fresh data is level 1 everywhere", () => {
    const d = defaultData();
    for (const id of ["castle", "shop", "fish", "forge", "casino", "observatory"] as const) {
      expect(buildingLevel(d, id)).toBe(1);
      const p = levelProgress(d, id);
      expect(p.derived).toBe(1);
      expect(p.pct).toBe(0);
      expect(p.nextAt).toBe(40);
    }
  });

  it("casino rounds raise the casino building level", () => {
    const d = defaultData();
    d.game.casino.rounds = 12; // 12*5 = 60 points
    d.game.casino.wagered = 100; // +10 -> 70 points -> Lv2 (40-119)
    expect(buildingPoints(d, "casino")).toBe(70);
    expect(derivedLevel(buildingPoints(d, "casino"))).toBe(2);
  });

  it("fishCaught feeds the fishing spot", () => {
    const d = defaultData();
    d.fishCaught = 10; // 60 points -> Lv2 (materials all 0)
    expect(derivedLevel(buildingPoints(d, "fish"))).toBe(2);
  });

  it("levelProgress reports pct toward next threshold", () => {
    const d = defaultData();
    d.fishCaught = 5; // 30 points: Lv1, 75% of the way 0->40
    const p = levelProgress(d, "fish");
    expect(p.derived).toBe(1);
    expect(p.pct).toBe(75);
    expect(p.nextAt).toBe(40);
  });
});

describe("upgrade (coin sink)", () => {
  it("costs escalate 80/160/320 and stop at max bonus", () => {
    expect(upgradeCost(0)).toBe(80);
    expect(upgradeCost(1)).toBe(160);
    expect(upgradeCost(2)).toBe(320);
    expect(upgradeCost(3)).toBeNull();
    expect(upgradeCost(KINGDOM_MAX_BONUS)).toBeNull();
  });

  it("applyUpgrade spends coins and raises level", () => {
    const d = withCoins(100);
    expect(canUpgrade(d, "forge")).toEqual({ ok: true, cost: 80 });
    const next = applyUpgrade(d, "forge");
    expect(next.game.catCoins).toBe(20);
    expect(bonusLevel(next, "forge")).toBe(1);
    expect(buildingLevel(next, "forge")).toBe(2);
  });

  it("refuses when coins are short or bonus maxed", () => {
    const poor = withCoins(10);
    expect(canUpgrade(poor, "forge")).toEqual({ ok: false, reason: "coins" });
    expect(applyUpgrade(poor, "forge")).toBe(poor);

    const rich = withCoins(9999);
    rich.kingdom = { bonus: { forge: KINGDOM_MAX_BONUS } };
    expect(canUpgrade(rich, "forge")).toEqual({ ok: false, reason: "max" });
  });

  it("display level caps at KINGDOM_MAX_LEVEL", () => {
    const d = withCoins(9999);
    d.fishCaught = 100; // derived max 5
    d.kingdom = { bonus: { fish: KINGDOM_MAX_BONUS } };
    expect(buildingLevel(d, "fish")).toBe(KINGDOM_MAX_LEVEL);
  });
});

describe("buildingBadge", () => {
  it("casino shows free-ticket badge on the free day", () => {
    const d = defaultData();
    expect(buildingBadge(d, "casino")).toBeNull();
    d.game.casino.freeTicketDate = dateStr();
    expect(buildingBadge(d, "casino")).toEqual({ icon: "🎟️", label: "Vé free hôm nay" });
  });

  it("castle warns when the pet is hungry", () => {
    const d = defaultData();
    d.petState.hunger = 10;
    expect(buildingBadge(d, "castle")).toEqual({ icon: "🍖", label: "Pet đang đói" });
  });

  it("forge badges when a recipe is craftable", () => {
    const d = defaultData();
    d.inventory.materials.magicFeather = 2;
    d.inventory.materials.starShard = 1;
    expect(buildingBadge(d, "forge")?.icon).toBe("⚒️");
  });
});

describe("building level effects", () => {
  it("fish luck scales with Bến Cá level", () => {
    const d = defaultData();
    expect(fishLuckMult(d)).toBe(1);
    d.kingdom = { bonus: { fish: KINGDOM_MAX_BONUS } };
    // derived 1 + bonus 3 = Lv4 → ×1.12
    expect(fishLuckMult(d)).toBeCloseTo(1.12);
  });

  it("warehouse level grows fish capacity", () => {
    const d = defaultData();
    expect(fishInvCapacity(d)).toBe(60);
    d.kingdom = { bonus: { warehouse: KINGDOM_MAX_BONUS } };
    // derived 1 + bonus 3 = Lv4 → 60 + 3*10 = 90
    expect(fishInvCapacity(d)).toBe(90);
    d.fishInv = Array.from({ length: 200 }, (_, i) => ({
      emoji: "🐟",
      name: `f${i}`,
      rarity: "common" as const,
      weight: 1,
      coins: 1,
      petXp: 1,
    }));
    expect(buildingBadge(d, "warehouse")?.icon).toBe("📦");
  });

  it("forge/shop/casino/castle effects scale or gate by level", () => {
    const d = defaultData();
    expect(forgeBonusYield(d)).toBe(0);
    expect(shopPriceMult(d)).toBe(1);
    expect(casinoFreeTickets(d)).toBe(1);
    expect(castleDecayMult(d)).toBe(1);
    d.kingdom = { bonus: { forge: 3, shop: 3, casino: 3, castle: 3 } };
    // all derived 1 + bonus 3 = Lv4
    expect(forgeBonusYield(d)).toBe(1); // floor(3/2)
    expect(shopPriceMult(d)).toBeCloseTo(0.91);
    expect(casinoFreeTickets(d)).toBe(1); // cần Lv6
    expect(castleDecayMult(d)).toBeCloseTo(0.85);
    d.game.casino.rounds = 200; // casino derived max 5 + bonus 3 = Lv8 → 2 vé
    expect(casinoFreeTickets(d)).toBe(2);
  });
});
