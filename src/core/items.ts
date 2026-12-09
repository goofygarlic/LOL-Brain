import type { StaticItem } from "./champions";

/**
 * How an item counts when summarizing a build:
 * - `completed`: a finished item that builds into nothing else (Infinity Edge).
 * - `boots`: upgraded boots (Berserker's Greaves). Plain Boots count as `other`.
 * - `other`: components, starters, consumables and anything unrecognized.
 */
export type ItemKind = "completed" | "boots" | "other";

/** Finished items below this price are cheap leftovers (Dark Seal, Tear), not build choices. */
export const COMPLETED_ITEM_MIN_GOLD = 2000;

const BASIC_BOOTS_GOLD = 300;

export function itemKind(item: StaticItem | undefined): ItemKind {
  if (!item) return "other";
  const has = (tag: string) => item.tags.includes(tag);
  if (has("Boots")) return item.gold > BASIC_BOOTS_GOLD ? "boots" : "other";
  if (has("Consumable") || has("Trinket")) return "other";
  if (item.into.length === 0 && item.gold >= COMPLETED_ITEM_MIN_GOLD) return "completed";
  return "other";
}
