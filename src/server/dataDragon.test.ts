import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { compareVersions, DataDragon } from "./dataDragon";

const championJson = {
  data: {
    Kaisa: {
      id: "Kaisa",
      name: "Kai'Sa",
      stats: { attackrange: 525 },
      image: { full: "Kaisa.png" },
    },
    Zed: { id: "Zed", name: "Zed", stats: { attackrange: 125 }, image: { full: "Zed.png" } },
  },
};
const item = (name: string, extra: object = {}) => ({
  name,
  gold: { total: 3000, purchasable: true },
  maps: { "11": true, "12": true },
  image: { full: `${name}.png` },
  ...extra,
});
const itemJson = {
  data: {
    "3031": item("Infinity Edge", { tags: ["CriticalStrike", "Damage"] }),
    "6672": item("Kraken Slayer"),
    "226672": item("Kraken Slayer"), // duplicate entry, as Data Dragon sometimes ships
    "3599": item("Kalista's Black Spear", { requiredChampion: "Kalista" }),
    "3340": item("Stealth Ward", { gold: { total: 0, purchasable: false } }),
    "2052": item("Poro-Snax", { maps: { "11": false, "12": true } }),
  },
};

function fakeFetch(routes: Record<string, unknown>, calls: string[] = []): typeof fetch {
  return (input) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push(url);
    const body = Object.entries(routes).find(([suffix]) => url.endsWith(suffix))?.[1];
    return Promise.resolve(
      body === undefined ? new Response("not found", { status: 404 }) : Response.json(body),
    );
  };
}

const offline: typeof fetch = () => Promise.reject(new TypeError("fetch failed"));

describe("DataDragon", () => {
  let cacheDir: string;
  beforeEach(async () => {
    cacheDir = await mkdtemp(path.join(tmpdir(), "lol-brain-ddragon-"));
  });
  afterEach(() => rm(cacheDir, { recursive: true, force: true }));

  const online = (calls?: string[]) =>
    fakeFetch(
      {
        "versions.json": ["15.24.1", "15.23.1"],
        "15.24.1/data/en_US/champion.json": championJson,
        "15.24.1/data/en_US/item.json": itemJson,
      },
      calls,
    );

  it("downloads the latest patch and keeps only buyable Summoner's Rift items", async () => {
    const data = await new DataDragon(cacheDir, online(), () => undefined).get();
    expect(data.version).toBe("15.24.1");
    expect(data.champions.map((c) => [c.name, c.attackRange])).toEqual([
      ["Kai'Sa", 525],
      ["Zed", 125],
    ]);
    expect(data.items.map((i) => i.name)).toEqual(["Infinity Edge", "Kraken Slayer"]);
  });

  it("keeps the tags and build path used to tell finished items from components", async () => {
    const data = await new DataDragon(cacheDir, online(), () => undefined).get();
    expect(data.items[0]).toMatchObject({ tags: ["CriticalStrike", "Damage"], into: [] });
  });

  // A cache written before items had tags, as the first prototype saved it.
  const writeOldCache = () =>
    writeFile(
      path.join(cacheDir, "15.24.1.json"),
      JSON.stringify({
        version: "15.24.1",
        champions: [],
        items: [{ id: "3031", name: "Infinity Edge", image: "3031.png", gold: 3450 }],
      }),
    );

  it("downloads again when the cache is in an older format", async () => {
    await writeOldCache();
    const data = await new DataDragon(cacheDir, online(), () => undefined).get();
    expect(data.items[0]?.tags).toEqual(["CriticalStrike", "Damage"]);
  });

  it("still uses an older-format cache when offline", async () => {
    await writeOldCache();
    const data = await new DataDragon(cacheDir, offline, () => undefined).get();
    expect(data.items[0]).toMatchObject({ name: "Infinity Edge", tags: [], into: [] });
    expect(data).not.toHaveProperty("format");
  });

  it("uses the cache instead of downloading the same patch twice", async () => {
    await new DataDragon(cacheDir, online(), () => undefined).get();
    const calls: string[] = [];
    await new DataDragon(cacheDir, online(calls), () => undefined).get();
    expect(calls).toEqual(["https://ddragon.leagueoflegends.com/api/versions.json"]);
  });

  it("falls back to the newest cached patch when offline", async () => {
    await new DataDragon(cacheDir, online(), () => undefined).get();
    const data = await new DataDragon(cacheDir, offline, () => undefined).get();
    expect(data.version).toBe("15.24.1");
  });

  it("explains the failure when offline with no cache, then retries", async () => {
    const dragon = new DataDragon(cacheDir, offline, () => undefined);
    await expect(dragon.get()).rejects.toThrow(
      "Data Dragon is unreachable and nothing is cached yet",
    );
    await expect(dragon.get()).rejects.toThrow(); // not stuck on a cached rejected promise
  });
});

describe("compareVersions", () => {
  it("compares numerically", () => {
    expect(["15.9.1", "15.10.1", "14.24.1"].sort(compareVersions)).toEqual([
      "14.24.1",
      "15.9.1",
      "15.10.1",
    ]);
  });
});
