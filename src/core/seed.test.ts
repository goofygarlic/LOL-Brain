import { readFileSync } from "node:fs";
import path from "node:path";
import { TABLE_NAMES, TABLES, tryParseCondition } from "./index";

/** Guards the example data shipped in seed/: it must always load and its rules must parse. */
describe("seed data", () => {
  const load = (table: string): unknown =>
    JSON.parse(readFileSync(path.join(import.meta.dirname, "../../seed", `${table}.json`), "utf8"));

  it.each(TABLE_NAMES)("%s matches its schema", (table) => {
    expect(() => TABLES[table].parse(load(table))).not.toThrow();
  });

  it("has only valid rule conditions", () => {
    for (const rule of TABLES.buildRules.parse(load("buildRules"))) {
      expect(tryParseCondition(rule.condition)).toMatchObject({ ok: true });
    }
  });
});
