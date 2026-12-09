import { type ChampionKey, championKey } from "../champions";
import { testRegistry } from "../testing";
import { evaluateCondition, parseCondition, tryParseCondition } from "./index";
import type { EvaluationContext } from "./evaluate";

const registry = testRegistry();
const keys = (...names: string[]) => names.map((n) => registry.keyOf(n) as ChampionKey);

/** Kai'Sa + Lulu vs Caitlyn + Xerath, with Malphite, Zed and Soraka on the enemy team. */
const ctx: EvaluationContext = {
  slots: {
    my_champion: championKey("Kaisa"),
    my_support: championKey("Lulu"),
    enemy_adc: championKey("Caitlyn"),
    enemy_support: championKey("Xerath"),
  },
  teams: {
    enemy: keys("Caitlyn", "Xerath", "Malphite", "Zed", "Soraka"),
    ally: keys("Kai'Sa", "Lulu"),
  },
  tagsOf: (c) => registry.tagsOf(c),
  resolve: (name) => registry.keyOf(name),
};

const check = (source: string) => evaluateCondition(parseCondition(source), ctx);

describe("parseCondition", () => {
  it("parses the examples from the plan", () => {
    expect(parseCondition("enemy.count(ranged) >= 3")).toEqual({
      type: "count",
      side: "enemy",
      tag: "ranged",
      op: ">=",
      value: 3,
    });
    expect(parseCondition("my_support in (Lulu, Milio)")).toEqual({
      type: "slot",
      slot: "my_support",
      champions: ["Lulu", "Milio"],
      negate: false,
    });
  });

  it("gives and higher precedence than or", () => {
    const parsed = parseCondition("enemy.has(Zed) or enemy.has(Malphite) and ally.has(Lulu)");
    expect(parsed.type).toBe("or");
  });

  it("accepts apostrophes and quoted names", () => {
    expect(parseCondition("enemy.has(Kai'Sa)")).toMatchObject({ champion: "Kai'Sa" });
    expect(parseCondition('enemy_adc == "Miss Fortune"')).toMatchObject({
      champions: ["Miss Fortune"],
    });
  });

  it("is case-insensitive for keywords and tags", () => {
    expect(() => parseCondition("ENEMY.Count(Heavy_CC) >= 2 AND NOT ally.has(Lulu)")).not.toThrow();
  });

  it.each([
    ["", "Condition is empty", 0],
    ["enemy.count(ranged)", "Expected a comparison such as >= 3", 19],
    ["enemy.count(mage) >= 1", 'Unknown tag "mage"', 12],
    ["enemy.hass(Zed)", 'Unknown method "hass". Use count or has', 6],
    ["jungle.has(Zed)", 'Unknown name "jungle"', 0],
    ["(enemy.has(Zed)", 'Expected ")"', 15],
    ['enemy.has("Zed)', "Missing closing quote", 10],
    ["enemy.has(Zed) Zed", 'Unexpected "Zed"', 15],
    ["my_support Lulu", "Expected ==, != or in after my_support", 11],
  ])("rejects %j with a helpful error", (source, message, offset) => {
    const result = tryParseCondition(source);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain(message);
      expect(result.error.offset).toBe(offset);
    }
  });
});

describe("evaluateCondition", () => {
  it.each([
    ["always", true],
    ["not always", false],
    ["enemy.count(ranged) >= 3", true], // Caitlyn, Xerath, Soraka
    ["enemy.count(ranged) > 3", false],
    ["enemy.count(melee) == 2", true],
    ["enemy.count(assassin) >= 1", true],
    ["enemy.count(heavy_cc) != 0", true],
    ["enemy.count(tank) < 1", false],
    ["ally.count(shielding) == 0", true],
    ["enemy.count(ap) == 3", true], // Xerath, Malphite, Soraka
    ["enemy.count(ad) == 2", true], // Caitlyn, Zed
    ["ally.count(hybrid) == 1 and ally.count(ap) == 0", true], // Kai'Sa is hybrid only
    ["enemy.has(Malphite)", true],
    ["enemy.has(malphite)", true],
    ["enemy.has(Leona)", false],
    ["ally.has(Kai'Sa)", true],
    ["my_support in (Lulu, Karma)", true],
    ["my_support not in (Lulu, Karma)", false],
    ["my_champion == Kaisa", true],
    ["enemy_adc != Caitlyn", false],
    ['enemy_support == "Xerath"', true],
    ["not enemy.has(Leona) and (enemy.has(Zed) or enemy.has(Draven))", true],
    ["enemy.has(Leona) or enemy.count(poke) >= 2", false],
  ])("%s is %s", (source, expected) => {
    expect(check(source)).toBe(expected);
  });

  it("treats an empty slot as matching nothing", () => {
    const partial: EvaluationContext = { ...ctx, slots: {} };
    expect(evaluateCondition(parseCondition("my_support in (Lulu)"), partial)).toBe(false);
    expect(evaluateCondition(parseCondition("my_support != Lulu"), partial)).toBe(true);
  });
});
