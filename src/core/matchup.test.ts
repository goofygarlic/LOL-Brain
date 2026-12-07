import { championKey } from "./champions";
import { buildEvaluationContext, EMPTY_MATCHUP, tagCounts } from "./matchup";
import { testRegistry } from "./testing";

const registry = testRegistry();

describe("buildEvaluationContext", () => {
  it("resolves names into slots and teams and drops unknown or blank entries", () => {
    const ctx = buildEvaluationContext(
      {
        ...EMPTY_MATCHUP,
        myChampion: "Kai'Sa",
        mySupport: "",
        enemyAdc: "Caitlyn",
        enemySupport: "Not a champion",
        otherEnemies: ["Zed", ""],
      },
      registry,
    );
    expect(ctx.slots).toEqual({ my_champion: "kaisa", enemy_adc: "caitlyn" });
    expect(ctx.teams.enemy).toEqual(["caitlyn", "zed"]);
    expect(ctx.teams.ally).toEqual(["kaisa"]);
  });
});

describe("tagCounts", () => {
  it("counts each tag across a team", () => {
    const team = ["Malphite", "Leona", "Zed"].map(championKey);
    const counts = tagCounts(team, (c) => registry.tagsOf(c));
    expect(counts.get("tank")).toBe(2);
    expect(counts.get("melee")).toBe(3);
    expect(counts.get("assassin")).toBe(1);
    expect(counts.get("ranged")).toBeUndefined();
  });
});
