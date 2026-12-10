import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SeedUpdate } from "../core";
import { TableStore } from "./tableStore";

describe("TableStore.applySeedUpdates", () => {
  let dataDir: string;
  let seedDir: string;
  const update: SeedUpdate = {
    id: "test-update",
    tags: [{ tags: ["consistent"] }],
    compTargets: ["target-006"],
  };
  const writeJson = (dir: string, name: string, value: unknown) =>
    writeFile(path.join(dir, `${name}.json`), JSON.stringify(value));

  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "lol-brain-data-"));
    seedDir = await mkdtemp(path.join(tmpdir(), "lol-brain-seed-"));
    await writeJson(seedDir, "championTags", [
      { id: "tag-1", champion: "Caitlyn", tags: ["poke", "consistent", "ad"] },
    ]);
    await writeJson(seedDir, "compTargets", [
      { id: "target-006", name: "Consistent damage", tags: ["consistent"], min: 1 },
    ]);
    // Your data, from before the update: Caitlyn without the new tag, no target yet.
    await writeJson(dataDir, "championTags", [
      { id: "tag-1", champion: "Caitlyn", tags: ["ad"], notes: "mine" },
    ]);
    await writeJson(dataDir, "compTargets", []);
  });

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
    await rm(seedDir, { recursive: true, force: true });
  });

  it("applies an update once, then records it so it never runs again", async () => {
    const store = new TableStore(dataDir, seedDir);
    expect(await store.applySeedUpdates([update])).toEqual(["test-update"]);
    expect(await store.read("championTags")).toMatchObject([
      { champion: "Caitlyn", tags: ["consistent", "ad"], notes: "mine" },
    ]);
    expect(await store.read("compTargets")).toMatchObject([{ id: "target-006" }]);

    // You remove the tag afterwards: a restart must not put it back.
    await store.write("championTags", [{ id: "tag-1", champion: "Caitlyn", tags: ["ad"] }]);
    expect(await store.applySeedUpdates([update])).toEqual([]);
    expect(await store.read("championTags")).toMatchObject([{ tags: ["ad"] }]);
    expect(JSON.parse(await readFile(path.join(dataDir, "seedUpdates.json"), "utf8"))).toEqual({
      applied: ["test-update"],
    });
  });
});
