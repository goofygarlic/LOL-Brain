import { csvToTable, tableToCsv } from "./columns";
import { itemSetSchema, matchupNoteSchema } from "./schema";

describe("table CSV import and export", () => {
  it("round-trips item sets, including list columns", () => {
    const rows = [
      itemSetSchema.parse({
        id: "1",
        name: "Kai'Sa vs ranged",
        champion: "Kai'Sa",
        starter: ["Doran's Blade", "Health Potion"],
        core: ["Kraken Slayer", "Nashor's Tooth"],
        notes: "Rush QSS if, and only if, they have Malzahar",
      }),
    ];
    const csv = tableToCsv("itemSets", rows);
    expect(csvToTable("itemSets", csv)).toEqual({ ok: true, rows });
  });

  it("matches columns by header, generates ids and applies defaults", () => {
    const csv =
      "Enemy ADC,My support,My champion,Enemy support,Difficulty,Level 1-2,All-in windows,Danger abilities,Recall timing,Wave goal,Status\nDraven,,,,4,Don't fight for axes,,,,,\n";
    const result = csvToTable("matchupNotes", csv, () => "generated");
    expect(result).toEqual({
      ok: true,
      rows: [
        matchupNoteSchema.parse({
          id: "generated",
          enemyAdc: "Draven",
          difficulty: 4,
          levelOneTwo: "Don't fight for axes",
        }),
      ],
    });
  });

  it("reports missing columns", () => {
    const result = csvToTable("buildRules", "Champion,Condition\nKai'Sa,enemy.has(Zed)\n");
    expect(result).toEqual({ ok: false, errors: ["Missing columns: On, Item set, Priority"] });
  });

  it("reports invalid cells with spreadsheet row numbers", () => {
    const result = csvToTable("championTags", "Champion,Tags,Notes\nZed,assassin | mage,\n");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/^Row 2, tags:/);
  });
});
