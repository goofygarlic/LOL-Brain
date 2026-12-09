import { readFileSync } from "node:fs";
import path from "node:path";
import { positionsOf } from "./positions";

describe("positionsOf", () => {
  it("finds lanes by any spelling and allows several", () => {
    expect(positionsOf("kaisa")).toEqual(["bot"]);
    expect(positionsOf("Pantheon")).toEqual(["top", "support"]);
    expect(positionsOf("Not a champion")).toEqual([]);
  });

  it("gives every champion in the starter tags at least one lane", () => {
    const seed = JSON.parse(
      readFileSync(path.join(import.meta.dirname, "../../seed/championTags.json"), "utf8"),
    ) as { champion: string }[];
    expect(seed.filter((row) => positionsOf(row.champion).length === 0)).toEqual([]);
  });
});
