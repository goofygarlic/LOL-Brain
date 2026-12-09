import { championKey } from "./champions";
import { testRegistry } from "./testing";

describe("championKey", () => {
  it.each([
    ["Kai'Sa", "kaisa"],
    ["Miss Fortune", "missfortune"],
    ["MISSFORTUNE", "missfortune"],
    ["Nunu & Willump", "nunuwillump"],
  ])("normalizes %s to %s", (input, expected) => {
    expect(championKey(input)).toBe(expected);
  });
});

describe("ChampionRegistry", () => {
  const registry = testRegistry();

  it("finds champions by display name or Data Dragon id", () => {
    expect(registry.find("Miss Fortune")?.id).toBe("MissFortune");
    expect(registry.find("missfortune")?.id).toBe("MissFortune");
    expect(registry.find("Kai'Sa")?.id).toBe("Kaisa");
    expect(registry.find("Teemo")).toBeUndefined();
  });

  it("derives ranged and melee from attack range", () => {
    expect(registry.tagsOf("Ezreal")).toEqual(new Set(["ranged"]));
    expect(registry.tagsOf("Zed").has("melee")).toBe(true);
    // Thresh has 450 range and counts as ranged.
    expect(registry.tagsOf("Thresh").has("ranged")).toBe(true);
  });

  it("merges manual tags with the automatic range tag", () => {
    expect(registry.tagsOf("Malphite")).toEqual(
      new Set(["tank", "engage", "heavy_cc", "ap", "melee"]),
    );
  });

  it("lists each champion once, sorted by name", () => {
    const names = registry.all().map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(new Set(names).size).toBe(names.length);
  });
});
