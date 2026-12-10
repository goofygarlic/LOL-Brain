import type { ChampionKey, ChampionRegistry, StaticItem } from "./champions";
import { type Condition, evaluateCondition } from "./condition";
import { type ItemKind, itemKind } from "./items";
import { buildEvaluationContext, type MapSide, type Matchup } from "./matchup";
import { POSITIONS, type Position } from "./positions";
import { matchupFor, perspectivesFor, type ProGame, type ProPerspective } from "./proGames";
import type {
  ProTimeline,
  ProTimelines,
  Purchase,
  Shopping,
  TimelineParticipant,
} from "./proTimelines";
import { type ItemSet, itemSetSchema } from "./schema";

/**
 * Turns pro games into build suggestions for one champion in bot lane.
 *
 * The filter is a normal build rule condition, checked against each pro game
 * from the pro ADC's side, so "what do pros build on Kai'Sa when
 * enemy.count(ranged) >= 3" uses exactly the logic your own rules use.
 *
 * Final items come from Leaguepedia's scoreboards. Purchase order and sales
 * come from Riot's game timelines when Leaguepedia has them; without one, a
 * game still counts toward item popularity but not toward build order.
 */

/** Core: up to this many finished items... */
export const CORE_ITEM_COUNT = 3;
/** ...each built in at least this share of games. */
export const CORE_MIN_SHARE = 0.3;
/** Situational: other finished items seen in at least this share of games, and at least twice. */
export const SITUATIONAL_MIN_SHARE = 0.1;
export const SITUATIONAL_MIN_GAMES = 2;
export const SITUATIONAL_ITEM_COUNT = 6;
/** Purchases before this game time are the starting items. */
export const STARTING_ITEMS_BEFORE_MS = 90_000;

export interface ItemLookup {
  byName: (name: string) => StaticItem | undefined;
  byId: (id: string) => StaticItem | undefined;
}

export interface ProItemStat {
  /** Data Dragon's spelling when the item is known, else Leaguepedia's. */
  name: string;
  kind: ItemKind;
  /** Whether Data Dragon knows the item. Unknown items still count, but are flagged. */
  known: boolean;
  /** Games where the pro ended with the item, sold it, or bought it as a finished item. */
  games: number;
  wins: number;
  /** Games where the pro sold it, e.g. a starter item or Cull. */
  sold: number;
  /** Average game time of the sale, in milliseconds. Undefined if never sold. */
  averageSoldAt: number | undefined;
  /** Where it falls among finished items and boots, from games with a timeline. */
  order: { games: number; averageSlot: number; averageAt: number } | undefined;
}

/** An item bought or sold at a game time, by name. */
export interface TimedItem {
  name: string;
  at: number;
}

export interface ProBuildGame {
  game: ProGame;
  view: ProPerspective;
  matchup: Matchup;
  /** Final items, in Data Dragon spelling where known. */
  items: string[];
  /** Every purchase and sale, or undefined when the game has no timeline. */
  shopping: Shopping | undefined;
  /** Finished items and boots in the order they were first bought. Empty without a timeline. */
  buildOrder: TimedItem[];
  /** Items sold back to the shop, in order. */
  sold: TimedItem[];
}

export interface ProBuildSuggestion {
  /** The most common set of starting items. Empty without timelines. */
  starter: string[];
  boots: string | undefined;
  core: string[];
  /** Boots and core in the order pros usually buy them (boots first without timelines). */
  buildOrder: string[];
  /** Whether buildOrder comes from timelines rather than the fallback. */
  ordered: boolean;
  situational: string[];
}

export interface ProBuildSummary {
  games: ProBuildGame[];
  wins: number;
  /** Games that had a timeline, so build order and sales are known. */
  gamesWithTimeline: number;
  /** Every item seen, most-built first. */
  items: ProItemStat[];
  suggestion: ProBuildSuggestion;
}

export interface ProBuildQuery {
  champion: ChampionKey;
  /** Only games where this holds from the pro ADC's side. */
  condition: Condition;
}

interface StatTotals {
  stat: ProItemStat;
  soldAtTotal: number;
  slots: number[];
  ats: number[];
}

export function summarizeProBuilds(
  games: readonly ProGame[],
  query: ProBuildQuery,
  registry: ChampionRegistry,
  items: ItemLookup,
  timelines: ProTimelines = {},
): ProBuildSummary {
  const nameOf = (id: string) => items.byId(id)?.name ?? `Item ${id}`;
  const isBuildItem = (id: string) => {
    const kind = itemKind(items.byId(id));
    return kind === "completed" || kind === "boots";
  };

  const matched: ProBuildGame[] = [];
  for (const view of perspectivesFor(games, "bot")) {
    if (registry.keyOf(view.player.champion) !== query.champion) continue;
    const matchup = matchupFor(view);
    if (!evaluateCondition(query.condition, buildEvaluationContext(matchup, registry))) continue;

    const shopping = shoppingFor(view, timelines, registry);
    matched.push({
      game: view.game,
      view,
      matchup,
      items: view.player.items.map((name) => items.byName(name)?.name ?? name),
      shopping,
      buildOrder: shopping ? firstPurchases(shopping.purchases, isBuildItem, nameOf) : [],
      sold: shopping ? shopping.sales.map((s) => ({ name: nameOf(s.itemId), at: s.at })) : [],
    });
  }

  const totals = new Map<string, StatTotals>();
  const totalsFor = (name: string): StatTotals => {
    const existing = totals.get(name);
    if (existing) return existing;
    const item = items.byName(name);
    const created: StatTotals = {
      stat: {
        name,
        kind: itemKind(item),
        known: item !== undefined,
        games: 0,
        wins: 0,
        sold: 0,
        averageSoldAt: undefined,
        order: undefined,
      },
      soldAtTotal: 0,
      slots: [],
      ats: [],
    };
    totals.set(name, created);
    return created;
  };

  for (const game of matched) {
    // Each item counts once per game: kept to the end, sold along the way, or a finished item
    // bought and later replaced. Components used up in a recipe do not count.
    const firstSale = new Map<string, number>();
    for (const s of game.sold) if (!firstSale.has(s.name)) firstSale.set(s.name, s.at);
    const names = new Set([
      ...game.items,
      ...firstSale.keys(),
      ...game.buildOrder.map((b) => b.name),
    ]);

    for (const name of names) {
      const t = totalsFor(name);
      t.stat.games += 1;
      if (game.view.team.won) t.stat.wins += 1;
      const soldAt = firstSale.get(name);
      if (soldAt !== undefined) {
        t.stat.sold += 1;
        t.soldAtTotal += soldAt;
      }
    }
    game.buildOrder.forEach((entry, index) => {
      const t = totalsFor(entry.name);
      t.slots.push(index + 1);
      t.ats.push(entry.at);
    });
  }

  const list = [...totals.values()].map(({ stat, soldAtTotal, slots, ats }): ProItemStat => ({
    ...stat,
    averageSoldAt: stat.sold > 0 ? soldAtTotal / stat.sold : undefined,
    order:
      slots.length > 0
        ? { games: slots.length, averageSlot: average(slots), averageAt: average(ats) }
        : undefined,
  }));
  list.sort((a, b) => b.games - a.games || b.wins - a.wins || a.name.localeCompare(b.name));

  const withTimeline = matched.filter((g) => g.shopping !== undefined);
  return {
    games: matched,
    wins: matched.filter((g) => g.view.team.won).length,
    gamesWithTimeline: withTimeline.length,
    items: list,
    suggestion: suggest(list, matched.length, startingItems(withTimeline, nameOf)),
  };
}

/** The pro's purchases and sales, if the game's timeline was downloaded. */
function shoppingFor(
  view: ProPerspective,
  timelines: ProTimelines,
  registry: ChampionRegistry,
): Shopping | undefined {
  const found = findParticipant(
    timelines[view.game.id],
    view.side,
    view.player.champion,
    view.player.position,
    registry,
  );
  return found && { purchases: found.purchases, sales: found.sales };
}

/**
 * A pro player's entry in a game's timeline. Matched by champion (Riot writes
 * "MonkeyKing" where Leaguepedia writes "Wukong"), falling back to Riot's
 * player order when the stats page had no champion names.
 */
export function findParticipant(
  timeline: ProTimeline | undefined,
  side: MapSide,
  champion: string,
  position: Position,
  registry: ChampionRegistry,
): TimelineParticipant | undefined {
  const participants = timeline?.participants.filter((p) => p.side === side);
  if (!participants) return undefined;
  const key = registry.keyOf(champion);
  return (
    participants.find((p) => p.champion !== "" && registry.keyOf(p.champion) === key) ??
    participants.find((p) => p.champion === "" && p.index === POSITIONS.indexOf(position))
  );
}

function firstPurchases(
  purchases: readonly Purchase[],
  include: (id: string) => boolean,
  nameOf: (id: string) => string,
): TimedItem[] {
  const seen = new Set<string>();
  const result: TimedItem[] = [];
  for (const p of purchases) {
    if (!include(p.itemId) || seen.has(p.itemId)) continue;
    seen.add(p.itemId);
    result.push({ name: nameOf(p.itemId), at: p.at });
  }
  return result;
}

/** The most common set of starting items, in the order the first pro with that set bought them. */
function startingItems(games: readonly ProBuildGame[], nameOf: (id: string) => string): string[] {
  const counts = new Map<string, { count: number; names: string[] }>();
  for (const game of games) {
    const names = (game.shopping?.purchases ?? [])
      .filter((p) => p.at < STARTING_ITEMS_BEFORE_MS)
      .map((p) => nameOf(p.itemId));
    if (names.length === 0) continue;
    const key = [...names].sort().join("|");
    const entry = counts.get(key) ?? { count: 0, names };
    entry.count += 1;
    counts.set(key, entry);
  }
  let best: { count: number; names: string[] } | undefined;
  for (const entry of counts.values()) if (!best || entry.count > best.count) best = entry;
  return best?.names ?? [];
}

function suggest(
  items: readonly ProItemStat[],
  gameCount: number,
  starter: string[],
): ProBuildSuggestion {
  const share = (stat: ProItemStat) => (gameCount === 0 ? 0 : stat.games / gameCount);
  const finished = items.filter((i) => i.kind === "completed");

  const coreStats = finished.filter((i) => share(i) >= CORE_MIN_SHARE).slice(0, CORE_ITEM_COUNT);
  const core = coreStats.map((i) => i.name);
  const situational = finished
    .filter(
      (i) =>
        !core.includes(i.name) &&
        share(i) >= SITUATIONAL_MIN_SHARE &&
        i.games >= SITUATIONAL_MIN_GAMES,
    )
    .slice(0, SITUATIONAL_ITEM_COUNT)
    .map((i) => i.name);
  const bootsStat = items.find((i) => i.kind === "boots");

  const buildStats = bootsStat ? [bootsStat, ...coreStats] : coreStats;
  const ordered = buildStats.some((s) => s.order !== undefined);
  // Items with no order data keep their place after the ones that have it (the sort is stable).
  const slot = (s: ProItemStat) => s.order?.averageSlot ?? Number.POSITIVE_INFINITY;
  const buildOrder = (ordered ? [...buildStats].sort((a, b) => slot(a) - slot(b)) : buildStats).map(
    (s) => s.name,
  );

  return { starter, boots: bootsStat?.name, core, buildOrder, ordered, situational };
}

function average(values: readonly number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Champions played in bot lane across the games, most-played first. */
export function proBotChampions(games: readonly ProGame[]): { champion: string; games: number }[] {
  const counts = new Map<string, number>();
  for (const view of perspectivesFor(games, "bot")) {
    counts.set(view.player.champion, (counts.get(view.player.champion) ?? 0) + 1);
  }
  return [...counts]
    .map(([champion, count]) => ({ champion, games: count }))
    .sort((a, b) => b.games - a.games || a.champion.localeCompare(b.champion));
}

/**
 * A new item set built from a summary, for you to review and edit in the
 * Item sets grid. Core lists boots and core items in their usual buy order.
 */
export function itemSetFromSummary(
  summary: ProBuildSummary,
  { champion, condition, source }: { champion: string; condition: string; source: string },
): ItemSet {
  const { starter, buildOrder, ordered, situational } = summary.suggestion;
  const games = summary.games.length;
  const scope =
    condition.trim() && condition.trim() !== "always" ? ` when ${condition.trim()}` : "";
  const how = ordered
    ? "Core is in the usual buy order."
    : "Ranked by how often pros finished with each item, not buy order.";
  return itemSetSchema.parse({
    name: `Pro ${champion}${scope}`,
    champion,
    starter,
    core: buildOrder,
    situational,
    notes:
      `Suggested from ${games} ${source} game${games === 1 ? "" : "s"} ` +
      `(${summary.wins} won). ${how} Review before using.`,
  });
}
