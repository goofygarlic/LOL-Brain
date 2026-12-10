import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApi } from "./app";
import { PRO_TIMELINE_FORMAT, type ProSnapshot, type StaticData } from "../core";
import { testProGame } from "../core/testing";
import type { Leaguepedia } from "./leaguepedia";
import { ProGameStore, ProTimelineStore } from "./proGameStore";
import { TableStore } from "./tableStore";

const emptyTimeline = { format: PRO_TIMELINE_FORMAT, durationMs: 0, participants: [] };

const staticData: StaticData = { version: "1.0.1", champions: [], items: [] };

const snapshot: ProSnapshot = {
  syncedAt: "2026-12-09T00:00:00.000Z",
  events: [{ label: "Test", overviewPage: "Test/Main Event" }],
  games: [
    testProGame("g1", {
      blue: ["Malphite", "Zed", "Xerath", "Kai'Sa", "Lulu"],
      red: ["Soraka", "Draven", "Ezreal", "Caitlyn", "Karma"],
    }),
  ],
};

describe("API", () => {
  let dataDir: string;
  let seedDir: string;
  let api: ReturnType<typeof createApi>;
  let sync: Leaguepedia["sync"];
  let timelines: Leaguepedia["timelines"];
  let clock: Date;

  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "lol-brain-data-"));
    seedDir = await mkdtemp(path.join(tmpdir(), "lol-brain-seed-"));
    clock = new Date("2026-12-09T00:00:00.000Z"); // the moment the test snapshot was synced
    sync = () => Promise.resolve({ snapshot, skippedGames: [] });
    timelines = async (games, onBatch) => {
      const found = Object.fromEntries(games.map((g) => [g.id, emptyTimeline]));
      await onBatch?.(found);
      return { timelines: found, missing: [] };
    };
    api = createApi({
      store: new TableStore(dataDir, seedDir),
      dataDragon: { get: () => Promise.resolve(staticData) },
      proGames: new ProGameStore(path.join(dataDir, "proGames.json")),
      proTimelines: new ProTimelineStore(path.join(dataDir, "proTimelines.json")),
      leaguepedia: {
        sync: (...args) => sync(...args),
        timelines: (...args) => timelines(...args),
      },
      now: () => clock,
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

  describe("pro games", () => {
    it("returns null before the first sync", async () => {
      expect(await (await api.request("/pro")).json()).toBeNull();
    });

    it("syncs from Leaguepedia, saves the games and serves them", async () => {
      const response = await api.request("/pro/sync", { method: "POST" });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ snapshot, skippedGames: [], missingBuildOrders: [] });
      expect(await (await api.request("/pro")).json()).toEqual(snapshot);
      expect(await readFile(path.join(dataDir, "proGames.json"), "utf8")).toContain("Kai'Sa");
    });

    it("refuses to sync again within the cooldown, without calling Leaguepedia", async () => {
      await api.request("/pro/sync", { method: "POST" });
      let calls = 0;
      sync = () => {
        calls++;
        return Promise.resolve({ snapshot, skippedGames: [] });
      };

      clock = new Date("2026-12-09T00:00:59.000Z");
      const refused = await api.request("/pro/sync", { method: "POST" });
      expect(refused.status).toBe(429);
      expect(await refused.json()).toMatchObject({ nextSyncAt: "2026-12-09T00:01:00.000Z" });
      expect(calls).toBe(0);

      clock = new Date("2026-12-09T00:01:00.000Z");
      expect((await api.request("/pro/sync", { method: "POST" })).status).toBe(200);
      expect(calls).toBe(1);
    });

    it("downloads each game's build order once and keeps it across syncs", async () => {
      const asked: string[][] = [];
      const inner = timelines;
      timelines = (games, onBatch) => {
        asked.push(games.map((g) => g.id));
        return inner(games, onBatch);
      };
      await api.request("/pro/sync", { method: "POST" });
      expect(await (await api.request("/pro/timelines")).json()).toEqual({ g1: emptyTimeline });

      clock = new Date("2026-12-09T00:01:00.000Z");
      await api.request("/pro/sync", { method: "POST" });
      expect(asked).toEqual([["g1"], []]);
    });

    it("downloads a timeline again once when it was saved in an older format", async () => {
      // A timeline from before gold per minute was kept: no format recorded.
      await writeFile(
        path.join(dataDir, "proTimelines.json"),
        JSON.stringify({ timelines: { g1: { participants: [] } } }),
      );
      const asked: string[][] = [];
      const inner = timelines;
      timelines = (games, onBatch) => {
        asked.push(games.map((g) => g.id));
        return inner(games, onBatch);
      };
      await api.request("/pro/sync", { method: "POST" });
      expect(asked).toEqual([["g1"]]);
      expect(await (await api.request("/pro/timelines")).json()).toEqual({ g1: emptyTimeline });
    });

    it("keeps the last good sync when Leaguepedia fails", async () => {
      await api.request("/pro/sync", { method: "POST" });
      clock = new Date("2026-12-09T00:01:00.000Z");
      sync = () => Promise.reject(new Error("Leaguepedia answered 500"));
      const response = await api.request("/pro/sync", { method: "POST" });
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ error: "Leaguepedia answered 500" });
      expect(await (await api.request("/pro")).json()).toEqual(snapshot);
    });

    it("refuses a second sync while one is running", async () => {
      type SyncResult = Awaited<ReturnType<Leaguepedia["sync"]>>;
      let markStarted: () => void = () => undefined;
      let finish: (value: SyncResult) => void = () => undefined;
      const started = new Promise<void>((resolve) => (markStarted = resolve));
      sync = () => {
        markStarted();
        return new Promise<SyncResult>((resolve) => (finish = resolve));
      };
      const first = api.request("/pro/sync", { method: "POST" });
      await started; // the first sync is now talking to Leaguepedia
      const second = await api.request("/pro/sync", { method: "POST" });
      expect(second.status).toBe(409);
      finish({ snapshot, skippedGames: [] });
      expect((await first).status).toBe(200);
    });
  });
});
