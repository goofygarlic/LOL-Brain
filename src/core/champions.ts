import { type CompTag, type ManualTag, rangeTagFor } from "./tags";

/**
 * A normalized champion key: lowercase letters and digits only.
 * "Kai'Sa", "kaisa" and "Kaisa" all become "kaisa", so you can type names
 * however you like in tables and rule conditions.
 */
export type ChampionKey = string & { readonly __brand: "ChampionKey" };

export function championKey(name: string): ChampionKey {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "") as ChampionKey;
}

/** The subset of Data Dragon champion data the app needs. */
export interface StaticChampion {
  /** Data Dragon id, e.g. "MissFortune". Used for icon URLs. */
  id: string;
  /** Display name, e.g. "Miss Fortune". */
  name: string;
  attackRange: number;
  /** Icon file name, e.g. "MissFortune.png". */
  image: string;
}

/**
 * Looks champions up by any spelling of their id or display name and
 * combines Data Dragon's attack range with your manual tags.
 */
export class ChampionRegistry {
  readonly #byKey = new Map<ChampionKey, StaticChampion>();
  readonly #manualTags = new Map<ChampionKey, readonly ManualTag[]>();

  constructor(
    champions: readonly StaticChampion[],
    manualTags: readonly { champion: string; tags: readonly ManualTag[] }[] = [],
  ) {
    for (const champion of champions) {
      this.#byKey.set(championKey(champion.id), champion);
      this.#byKey.set(championKey(champion.name), champion);
    }
    for (const row of manualTags) {
      const found = this.find(row.champion);
      if (found) this.#manualTags.set(championKey(found.id), row.tags);
    }
  }

  find(nameOrId: string): StaticChampion | undefined {
    return this.#byKey.get(championKey(nameOrId));
  }

  /** The canonical key for a champion, or undefined if the name is unknown. */
  keyOf(nameOrId: string): ChampionKey | undefined {
    const found = this.find(nameOrId);
    return found ? championKey(found.id) : undefined;
  }

  tagsOf(nameOrId: string): ReadonlySet<CompTag> {
    const found = this.find(nameOrId);
    if (!found) return new Set();
    const manual = this.#manualTags.get(championKey(found.id)) ?? [];
    return new Set<CompTag>([...manual, rangeTagFor(found.attackRange)]);
  }

  all(): StaticChampion[] {
    return [...new Set(this.#byKey.values())].sort((a, b) => a.name.localeCompare(b.name));
  }
}

/** The subset of Data Dragon item data the app needs. */
export interface StaticItem {
  id: string;
  name: string;
  /** Icon file name, e.g. "6672.png". */
  image: string;
  gold: number;
  /** Data Dragon stat tags, e.g. "CriticalStrike", "Boots", "Consumable". */
  tags: string[];
  /** Ids of the items this one builds into. Empty for finished items. */
  into: string[];
}

/** Champions and items for one patch, as served by the local API. */
export interface StaticData {
  version: string;
  champions: StaticChampion[];
  items: StaticItem[];
}
