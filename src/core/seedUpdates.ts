import { championKey } from "./champions";
import type { ChampionTagRow, CompTarget } from "./schema";
import { MANUAL_TAGS, type ManualTag } from "./tags";

/**
 * Seed updates carry new example data into tables you already have.
 *
 * Seed files are only copied into data/ on first run, so when a release adds
 * a tag or a comp target, your own tables would never see it. Each update
 * here runs once, adds only what it names, and never removes or changes
 * anything you set. If you later delete what it added, it stays deleted.
 */
export interface SeedUpdate {
  /** Stable id, recorded in data/ once the update has run. Never reuse one. */
  id: string;
  /** Copy these tags from seed rows onto your rows, optionally for some champions only. */
  tags?: readonly { tags: readonly ManualTag[]; champions?: readonly string[] }[];
  /** Comp target rows to add from the seed, by id, unless you already have that id. */
  compTargets?: readonly string[];
}

/** Every seed update, oldest first. Append new ones at the end. */
export const SEED_UPDATES: readonly SeedUpdate[] = [
  {
    id: "2026-12-consistent-peel",
    tags: [{ tags: ["consistent", "peel"] }, { tags: ["burst"], champions: ["Varus"] }],
    compTargets: ["target-006"],
  },
];

/** Keeps tags in the order they are listed in MANUAL_TAGS, so rows read the same way. */
function inTagOrder(tags: Iterable<ManualTag>): ManualTag[] {
  return [...new Set(tags)].sort((a, b) => MANUAL_TAGS.indexOf(a) - MANUAL_TAGS.indexOf(b));
}

/**
 * Adds the named tags from the seed to your champion rows. A champion missing
 * from your table gets nothing: rows are never created, only extended.
 */
export function addSeedTags(
  rows: readonly ChampionTagRow[],
  seed: readonly ChampionTagRow[],
  tags: readonly ManualTag[],
  champions?: readonly string[],
): ChampionTagRow[] {
  const only = champions && new Set(champions.map(championKey));
  const seedTags = new Map(seed.map((row) => [championKey(row.champion), row.tags]));
  return rows.map((row) => {
    const key = championKey(row.champion);
    if (only && !only.has(key)) return row;
    const toAdd = (seedTags.get(key) ?? []).filter(
      (t) => tags.includes(t) && !row.tags.includes(t),
    );
    return toAdd.length === 0 ? row : { ...row, tags: inTagOrder([...row.tags, ...toAdd]) };
  });
}

/** Appends seed comp targets whose ids you don't have yet. */
export function addSeedTargets(
  rows: readonly CompTarget[],
  seed: readonly CompTarget[],
  ids: readonly string[],
): CompTarget[] {
  const have = new Set(rows.map((row) => row.id));
  return [...rows, ...seed.filter((row) => ids.includes(row.id) && !have.has(row.id))];
}

/** One update applied to both tables. Pure, so it is easy to test. */
export function applySeedUpdate(
  update: SeedUpdate,
  tables: { championTags: readonly ChampionTagRow[]; compTargets: readonly CompTarget[] },
  seed: { championTags: readonly ChampionTagRow[]; compTargets: readonly CompTarget[] },
): { championTags: ChampionTagRow[]; compTargets: CompTarget[] } {
  let championTags = [...tables.championTags];
  for (const step of update.tags ?? []) {
    championTags = addSeedTags(championTags, seed.championTags, step.tags, step.champions);
  }
  const compTargets = addSeedTargets(
    tables.compTargets,
    seed.compTargets,
    update.compTargets ?? [],
  );
  return { championTags, compTargets };
}
