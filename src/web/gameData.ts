import {
  ChampionRegistry,
  championKey,
  type ChampionTagRow,
  type StaticData,
  type StaticItem,
} from "../core";

/** Everything screens need to turn names into champions, items and icons. */
export interface GameData {
  version: string;
  registry: ChampionRegistry;
  items: readonly StaticItem[];
  findItem: (name: string) => StaticItem | undefined;
  findItemById: (id: string) => StaticItem | undefined;
}

export function buildGameData(
  staticData: StaticData,
  championTags: readonly ChampionTagRow[],
): GameData {
  const registry = new ChampionRegistry(staticData.champions, championTags);
  const itemsByKey = new Map(staticData.items.map((item) => [championKey(item.name), item]));
  const itemsById = new Map(staticData.items.map((item) => [item.id, item]));
  return {
    version: staticData.version,
    registry,
    items: staticData.items,
    // Same forgiving normalization as champions: "infinity edge" finds "Infinity Edge".
    findItem: (name) => itemsByKey.get(championKey(name)),
    findItemById: (id) => itemsById.get(id),
  };
}
