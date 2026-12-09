import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { StaticData, StaticItem } from "../core";

/**
 * Downloads champion and item data from Riot's Data Dragon once per patch
 * and caches it in the data folder, so the app starts instantly and still
 * works offline.
 */

const DDRAGON = "https://ddragon.leagueoflegends.com";
const SUMMONERS_RIFT = "11";

// Only the fields we use are validated; Data Dragon sends many more.
const versionsSchema = z.array(z.string()).min(1);
const championFileSchema = z.object({
  data: z.record(
    z.string(),
    z.object({
      id: z.string(),
      name: z.string(),
      stats: z.object({ attackrange: z.number() }),
      image: z.object({ full: z.string() }),
    }),
  ),
});
const itemFileSchema = z.object({
  data: z.record(
    z.string(),
    z.object({
      name: z.string(),
      gold: z.object({ total: z.number(), purchasable: z.boolean() }),
      maps: z.record(z.string(), z.boolean()),
      image: z.object({ full: z.string() }),
      tags: z.array(z.string()).default([]),
      into: z.array(z.string()).default([]),
      inStore: z.boolean().optional(),
      requiredChampion: z.string().optional(),
      requiredAlly: z.string().optional(),
    }),
  ),
});
/**
 * Bumped whenever the cached shape changes. A cache in an older format is
 * downloaded again when online, and still used (with defaults) when offline.
 */
export const CACHE_FORMAT = 2;

const staticDataSchema = z.object({
  format: z.number().default(1),
  version: z.string(),
  champions: z.array(
    z.object({ id: z.string(), name: z.string(), attackRange: z.number(), image: z.string() }),
  ),
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      image: z.string(),
      gold: z.number(),
      tags: z.array(z.string()).default([]),
      into: z.array(z.string()).default([]),
    }),
  ),
});

type Fetch = typeof globalThis.fetch;

export class DataDragon {
  #current: Promise<StaticData> | undefined;

  constructor(
    private readonly cacheDir: string,
    private readonly fetchImpl: Fetch = globalThis.fetch,
    private readonly log: (message: string) => void = console.log,
  ) {}

  /** The latest static data. Loaded once and shared by every request. */
  get(): Promise<StaticData> {
    this.#current ??= this.#load().catch((error: unknown) => {
      this.#current = undefined; // let the next request retry
      throw error;
    });
    return this.#current;
  }

  async #load(): Promise<StaticData> {
    let latest: string;
    try {
      latest = versionsSchema.parse(await this.#json(`${DDRAGON}/api/versions.json`))[0] as string;
    } catch (error) {
      const cached = await this.#newestCached();
      if (cached) {
        this.log(`Data Dragon unreachable, using cached patch ${cached.version}`);
        return cached;
      }
      throw new Error("Data Dragon is unreachable and nothing is cached yet", { cause: error });
    }

    const cached = await this.#readCache(latest);
    if (cached?.format === CACHE_FORMAT) return toStaticData(cached);

    this.log(`Downloading Data Dragon patch ${latest}`);
    const data = await this.#download(latest);
    await mkdir(this.cacheDir, { recursive: true });
    const file: CachedData = { format: CACHE_FORMAT, ...data };
    await writeFile(this.#cacheFile(latest), JSON.stringify(file), "utf8");
    return data;
  }

  async #download(version: string): Promise<StaticData> {
    const base = `${DDRAGON}/cdn/${version}/data/en_US`;
    const [championFile, itemFile] = await Promise.all([
      this.#json(`${base}/champion.json`).then((json) => championFileSchema.parse(json)),
      this.#json(`${base}/item.json`).then((json) => itemFileSchema.parse(json)),
    ]);

    const champions = Object.values(championFile.data)
      .map((c) => ({
        id: c.id,
        name: c.name,
        attackRange: c.stats.attackrange,
        image: c.image.full,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    // Keep items you can buy on Summoner's Rift; skip champion-only and duplicate entries.
    const seen = new Set<string>();
    const items: StaticItem[] = [];
    for (const [id, item] of Object.entries(itemFile.data)) {
      const buyable =
        item.maps[SUMMONERS_RIFT] === true &&
        item.gold.purchasable &&
        item.inStore !== false &&
        !item.requiredChampion &&
        !item.requiredAlly;
      if (!buyable || seen.has(item.name)) continue;
      seen.add(item.name);
      items.push({
        id,
        name: item.name,
        image: item.image.full,
        gold: item.gold.total,
        tags: item.tags,
        into: item.into,
      });
    }
    items.sort((a, b) => a.name.localeCompare(b.name));

    return { version, champions, items };
  }

  async #json(url: string): Promise<unknown> {
    const response = await this.fetchImpl(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`GET ${url} failed with ${response.status}`);
    return response.json();
  }

  #cacheFile(version: string): string {
    return path.join(this.cacheDir, `${version}.json`);
  }

  async #readCache(version: string): Promise<CachedData | undefined> {
    try {
      return staticDataSchema.parse(JSON.parse(await readFile(this.#cacheFile(version), "utf8")));
    } catch {
      return undefined; // missing or corrupt cache: download again
    }
  }

  async #newestCached(): Promise<StaticData | undefined> {
    const files = await readdir(this.cacheDir).catch(() => [] as string[]);
    const versions = files
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -".json".length))
      .sort(compareVersions)
      .reverse();
    for (const version of versions) {
      const data = await this.#readCache(version);
      if (data) return toStaticData(data);
    }
    return undefined;
  }
}

type CachedData = z.infer<typeof staticDataSchema>;

/** Drops the cache-only format marker so the API serves plain StaticData. */
function toStaticData({ version, champions, items }: CachedData): StaticData {
  return { version, champions, items };
}

/** Compares patch strings numerically, so "15.10.1" sorts after "15.9.1". */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
