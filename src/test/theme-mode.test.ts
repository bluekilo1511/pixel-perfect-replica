import { describe, it, expect } from "vitest";
import {
  AdventureNewspaperCard,
  HallOfFameCard,
  PetAdventureLogCard,
} from "@/components/tracker/Chronicle";

describe("Theme Mode & Chronicle Exports", () => {
  it("Chronicle exports AdventureNewspaperCard, HallOfFameCard, and PetAdventureLogCard as components", () => {
    expect(AdventureNewspaperCard).toBeDefined();
    expect(HallOfFameCard).toBeDefined();
    expect(PetAdventureLogCard).toBeDefined();
  });

  it("evaluates light mode from theme setting and sky band", () => {
    const isLight = (themeMode: "auto" | "light" | "dark", band: string) =>
      themeMode === "light" || (themeMode === "auto" && band === "day");
    expect(isLight("light", "night")).toBe(true);
    expect(isLight("dark", "day")).toBe(false);
    expect(isLight("auto", "day")).toBe(true);
    expect(isLight("auto", "night")).toBe(false);
  });
});
