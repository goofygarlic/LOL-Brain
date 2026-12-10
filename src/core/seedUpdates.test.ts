import type { ChampionTagRow, CompTarget } from "./schema";
import { addSeedTags, addSeedTargets, applySeedUpdate } from "./seedUpdates";

const row = (champion: string, tags: ChampionTagRow["tags"]): ChampionTagRow => ({
  id: `tag-${champion}`,
  champion,
  tags,
  notes: "",
});

const target = (id: string, name: string): CompTarget => ({
  id,
  enabled: true,
  name,
  tags: ["tank"],
  min: 1,
  notes: "",
});

describe("addSeedTags", () => {
  const seed = [
    row("Caitlyn", ["poke", "consistent", "ad"]),
    row("Janna", ["heavy_cc", "shielding", "peel", "ap"]),
    row("Varus", ["heavy_cc", "poke", "burst", "consistent", "hybrid"]),
  ];

  it("adds only the named tags, in tag order, and keeps your other edits", () => {
    const mine = [row("Caitlyn", ["ad", "heavy_cc"]), row("Janna", ["ap"])];
    expect(addSeedTags(mine, seed, ["consistent", "peel"])).toEqual([
      row("Caitlyn", ["heavy_cc", "consistent", "ad"]),
      row("Janna", ["peel", "ap"]),
    ]);
  });

  it("limits the update to the named champions", () => {
    const mine = [row("Varus", ["hybrid"]), row("Caitlyn", ["ad"])];
    expect(addSeedTags(mine, seed, ["burst", "consistent"], ["varus"])).toEqual([
      row("Varus", ["burst", "consistent", "hybrid"]),
      row("Caitlyn", ["ad"]),
    ]);
  });

  it("never creates rows for champions you don't have", () => {
    expect(addSeedTags([], seed, ["consistent"])).toEqual([]);
  });

  it("returns the same row object when nothing changes", () => {
    const mine = [row("Caitlyn", ["consistent", "ad"])];
    expect(addSeedTags(mine, seed, ["consistent"])[0]).toBe(mine[0]);
  });
});

describe("addSeedTargets", () => {
  it("appends seed targets whose ids are missing, leaving yours alone", () => {
    const mine = [target("target-001", "My frontline")];
    const seed = [target("target-001", "Frontline"), target("target-006", "Consistent damage")];
    expect(addSeedTargets(mine, seed, ["target-001", "target-006"])).toEqual([
      target("target-001", "My frontline"),
      target("target-006", "Consistent damage"),
    ]);
  });
});

describe("applySeedUpdate", () => {
  it("runs every tag step and the target step", () => {
    const seed = {
      championTags: [row("Varus", ["burst", "consistent", "hybrid"])],
      compTargets: [target("target-006", "Consistent damage")],
    };
    const result = applySeedUpdate(
      {
        id: "test",
        tags: [{ tags: ["consistent"] }, { tags: ["burst"], champions: ["Varus"] }],
        compTargets: ["target-006"],
      },
      { championTags: [row("Varus", ["hybrid"])], compTargets: [] },
      seed,
    );
    expect(result).toEqual(seed);
  });
});
