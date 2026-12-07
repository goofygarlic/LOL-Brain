import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApi } from "./app";
import type { StaticData } from "../core";
import { TableStore } from "./tableStore";

const staticData: StaticData = { version: "1.0.1", champions: [], items: [] };

describe("API", () => {
  let dataDir: string;
  let seedDir: string;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "lol-brain-data-"));
    seedDir = await mkdtemp(path.join(tmpdir(), "lol-brain-seed-"));
    api = createApi({
      store: new TableStore(dataDir, seedDir),
      dataDragon: { get: () => Promise.resolve(staticData) },
    });
  });

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
    await rm(seedDir, { recursive: true, force: true });
  });

  it("serves static data", async () => {
    const response = await api.request("/static");
    expect(await response.json()).toEqual(staticData);
  });

  it("returns an empty table when there is no file or seed", async () => {
    const response = await api.request("/tables/itemSets");
    expect(await response.json()).toEqual([]);
  });

  it("copies seed data on first read", async () => {
    await writeFile(
      path.join(seedDir, "championTags.json"),
      JSON.stringify([{ champion: "Zed", tags: ["assassin"] }]),
    );
    const response = await api.request("/tables/championTags");
    expect(await response.json()).toMatchObject([
      { champion: "Zed", tags: ["assassin"], notes: "" },
    ]);
    expect(await readFile(path.join(dataDir, "championTags.json"), "utf8")).toContain("Zed");
  });

  it("saves a valid table, applying defaults", async () => {
    const put = await api.request("/tables/buildRules", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify([{ id: "r1", condition: "enemy.has(Zed)", itemSet: "Anti-dive" }]),
    });
    expect(put.status).toBe(200);

    const saved: unknown = await (await api.request("/tables/buildRules")).json();
    expect(saved).toEqual([
      {
        id: "r1",
        champion: "",
        condition: "enemy.has(Zed)",
        itemSet: "Anti-dive",
        priority: 0,
        enabled: true,
      },
    ]);
  });

  it("rejects invalid rows with 400 and keeps the old data", async () => {
    const put = await api.request("/tables/championTags", {
      method: "PUT",
      body: JSON.stringify([{ champion: "Zed", tags: ["mage"] }]),
    });
    expect(put.status).toBe(400);
    expect(await (await api.request("/tables/championTags")).json()).toEqual([]);
  });

  it("returns 404 for unknown tables", async () => {
    expect((await api.request("/tables/nope")).status).toBe(404);
  });
});
