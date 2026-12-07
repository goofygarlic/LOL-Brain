import { buildEvaluationContext, EMPTY_MATCHUP, type Matchup } from "./matchup";
import { selectItemSets } from "./rules";
import { type BuildRule, buildRuleSchema, type ItemSet, itemSetSchema } from "./schema";
import { testRegistry } from "./testing";

const registry = testRegistry();

const rule = (overrides: Partial<BuildRule>): BuildRule =>
  buildRuleSchema.parse({ id: crypto.randomUUID(), condition: "x", itemSet: "x", ...overrides });
const set = (name: string): ItemSet => itemSetSchema.parse({ id: name, name });

const itemSets = [set("Kai'Sa standard"), set("Kai'Sa vs ranged"), set("Kai'Sa vs dive")];

const matchup: Matchup = {
  ...EMPTY_MATCHUP,
  myChampion: "Kai'Sa",
  mySupport: "Lulu",
  enemyAdc: "Caitlyn",
  enemySupport: "Xerath",
  otherEnemies: ["Malphite", "Zed", "Soraka"],
};
const ctx = buildEvaluationContext(matchup, registry);

describe("selectItemSets", () => {
  it("picks the highest-priority matching rule and lists the rest as alternatives", () => {
    const outcome = selectItemSets(
      [
        rule({
          champion: "Kaisa",
          condition: "enemy.count(ranged) >= 0",
          itemSet: "Kai'Sa standard",
          priority: 0,
        }),
        rule({
          champion: "Kai'Sa",
          condition: "enemy.count(ranged) >= 3",
          itemSet: "Kai'Sa vs ranged",
          priority: 10,
        }),
        rule({
          champion: "Kai'Sa",
          condition: "enemy.count(tank) >= 2",
          itemSet: "Kai'Sa vs dive",
          priority: 20,
        }),
      ],
      itemSets,
      ctx,
    );

    expect(outcome.best?.itemSet?.name).toBe("Kai'Sa vs ranged");
    expect(outcome.alternatives.map((m) => m.itemSet?.name)).toEqual(["Kai'Sa standard"]);
    expect(outcome.problems).toEqual([]);
  });

  it("skips disabled rules and rules for other champions", () => {
    const outcome = selectItemSets(
      [
        rule({ champion: "Caitlyn", condition: "enemy.has(Zed)", itemSet: "Kai'Sa vs dive" }),
        rule({ enabled: false, condition: "enemy.has(Zed)", itemSet: "Kai'Sa vs dive" }),
      ],
      itemSets,
      ctx,
    );
    expect(outcome.best).toBeUndefined();
  });

  it("applies rules with no champion to every champion", () => {
    const outcome = selectItemSets(
      [rule({ champion: "", condition: "enemy.has(Zed)", itemSet: "Kai'Sa vs dive" })],
      itemSets,
      ctx,
    );
    expect(outcome.best?.itemSet?.name).toBe("Kai'Sa vs dive");
  });

  it("reports broken conditions instead of throwing", () => {
    const broken = rule({ condition: "enemy.count(mage) >= 1", itemSet: "Kai'Sa vs dive" });
    const outcome = selectItemSets([broken], itemSets, ctx);
    expect(outcome.problems).toEqual([{ rule: broken, message: 'Unknown tag "mage"' }]);
  });

  it("keeps a match whose item set is missing, so the screen can flag it", () => {
    const outcome = selectItemSets(
      [rule({ condition: "enemy.has(Zed)", itemSet: "Does not exist" })],
      itemSets,
      ctx,
    );
    expect(outcome.best?.itemSet).toBeUndefined();
    expect(outcome.best?.rule.itemSet).toBe("Does not exist");
  });

  it("matches item set names regardless of case and spacing", () => {
    const outcome = selectItemSets(
      [rule({ condition: "enemy.has(Zed)", itemSet: "  kai'sa VS dive " })],
      itemSets,
      ctx,
    );
    expect(outcome.best?.itemSet?.name).toBe("Kai'Sa vs dive");
  });
});

describe("selectItemSets with incomplete rows", () => {
  it("skips rules with a blank condition or item set without reporting them", () => {
    const outcome = selectItemSets(
      [
        rule({ condition: "", itemSet: "Kai'Sa vs dive" }),
        rule({ condition: "always", itemSet: " " }),
      ],
      itemSets,
      ctx,
    );
    expect(outcome).toEqual({ best: undefined, alternatives: [], problems: [] });
  });
});
