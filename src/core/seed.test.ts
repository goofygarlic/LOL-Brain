import { readFileSync } from "node:fs";
import path from "node:path";
import {
  championKey,
  isDamageTag,
  SEED_UPDATES,
  TABLE_NAMES,
  TABLES,
  tryParseCondition,
} from "./index";

/** Guards the example data shipped in seed/: it must always load and its rules must parse. */
describe("seed data", () => {
  const load = (table: string): unknown =>
    JSON.parse(readFileSync(path.join(import.meta.dirname, "../../seed", `${table}.json`), "utf8"));

  it.each(TABLE_NAMES)("%s matches its schema", (table) => {
    expect(() => TABLES[table].parse(load(table))).not.toThrow();
  });

  it("tags each champion at most once", () => {
    const names = TABLES.championTags
      .parse(load("championTags"))
      .map((row) => championKey(row.champion));
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it("gives each champion exactly one damage tag", () => {
    const wrong = TABLES.championTags
      .parse(load("championTags"))
      .filter((row) => row.tags.filter(isDamageTag).length !== 1)
      .map((row) => row.champion);
    expect(wrong).toEqual([]);
  });

  it("has every comp target and champion that seed updates name", () => {
    const targetIds = TABLES.compTargets.parse(load("compTargets")).map((t) => t.id);
    const champions = TABLES.championTags
      .parse(load("championTags"))
      .map((row) => championKey(row.champion));
    for (const update of SEED_UPDATES) {
      expect(targetIds).toEqual(expect.arrayContaining([...(update.compTargets ?? [])]));
      const named = (update.tags ?? []).flatMap((step) => step.champions ?? []).map(championKey);
      expect(champions).toEqual(expect.arrayContaining(named));
    }
  });

  it("scores every tagged champion's power exactly once", () => {
    const tagged = TABLES.championTags
      .parse(load("championTags"))
      .map((row) => championKey(row.champion))
      .sort();
    const scored = TABLES.championPower
      .parse(load("championPower"))
      .map((row) => championKey(row.champion))
      .sort();
    expect(scored).toEqual(tagged);
  });

  it("has only valid rule conditions", () => {
    for (const rule of TABLES.buildRules.parse(load("buildRules"))) {
      expect(tryParseCondition(rule.condition)).toMatchObject({ ok: true });
    }
  });
});
