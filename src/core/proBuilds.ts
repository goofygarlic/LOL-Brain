import type { ChampionKey, ChampionRegistry, StaticItem } from "./champions";
import { type Condition, evaluateCondition } from "./condition";
import { type ItemKind, itemKind } from "./items";
import { buildEvaluationContext, type Matchup } from "./matchup";
import { matchupFor, perspectivesFor, type ProGame, type ProPerspective } from "./proGames";
import { type ItemSet, itemSetSchema } from "./schema";

/**
 * Turns pro games into build suggestions for one champion in bot lane.
 *
 * The filter is a normal build rule condition, checked against each pro game
 * from the pro ADC's side, so "what do pros build on Kai'Sa when
 * enemy.count(ranged) >= 3" uses exactly the logic your own rules use.
 *
 * Leaguepedia only records final inventories, so suggestions rank items by
 * how many games ended with them, not by when they were bought.
 */

/** Core: up to this many finished items... */
export const CORE_ITEM_COUNT = 3;
/** ...each built in at least this share of games. */
export const CORE_MIN_SHARE = 0.3;
/** Situational: other finished items seen in at least this share of games, and at least twice. */
export const SITUATIONAL_MIN_SHARE = 0.1;
export const SITUATIONAL_MIN_GAMES = 2;
export const SITUATIONAL_ITEM_COUNT = 6;

export interface ProItemStat {
  /** Data Dragon's spelling when the item is known, else Leaguepedia's. */
  name: string;
  kind: ItemKind;
  /** Whether Data Dragon knows the item. Unknown items still count, but are flagged. */
  known: boolean;
  games: number;
  wins: number;
}

export interface ProBuildGame {
  game: ProGame;
  view: ProPerspective;
  matchup: Matchup;
  /** Final items, in Data Dragon spelling where known. */
  items: string[];
}

export interface ProBuildSummary {
  games: ProBuildGame[];
  wins: number;
  /** Every item seen, most-built first. */
  items: ProItemStat[];
  suggestion: { boots: string | undefined; core: string[]; situational: string[] };
}

export interface ProBuildQuery {
  champion: ChampionKey;
  /** Only games where this holds from the pro ADC's side. */
  condition: Condition;
}

export function summarizeProBuilds(
  games: readonly ProGame[],
  query: ProBuildQuery,
  registry: ChampionRegistry,
  findItem: (name: string) => StaticItem | undefined,
): ProBuildSummary {
  const matched: ProBuildGame[] = [];
  for (const view of perspectivesFor(games, "bot")) {
    if (registry.keyOf(view.player.champion) !== query.champion) continue;
    const matchup = matchupFor(view);
    if (!evaluateCondition(query.condition, buildEvaluationContext(matchup, registry))) continue;
    const items = view.player.items.map((name) => findItem(name)?.name ?? name);
    matched.push({ game: view.game, view, matchup, items });
  }

  const stats = new Map<string, ProItemStat>();
  for (const { view, items } of matched) {
    // A game counts once per item, even with two copies in the inventory.
    for (const name of new Set(items)) {
      const item = findItem(name);
      const stat = stats.get(name) ?? {
        name,
        kind: itemKind(item),
        known: item !== undefined,
        games: 0,
        wins: 0,
      };
      stat.games += 1;
      if (view.team.won) stat.wins += 1;
      stats.set(name, stat);
    }
  }

  const items = [...stats.values()].sort(
    (a, b) => b.games - a.games || b.wins - a.wins || a.name.localeCompare(b.name),
  );
  return {
    games: matched,
    wins: matched.filter((g) => g.view.team.won).length,
    items,
    suggestion: suggest(items, matched.length),
  };
}

function suggest(items: readonly ProItemStat[], gameCount: number): ProBuildSummary["suggestion"] {
  const share = (stat: ProItemStat) => (gameCount === 0 ? 0 : stat.games / gameCount);
  const finished = items.filter((i) => i.kind === "completed");

  const core = finished
    .filter((i) => share(i) >= CORE_MIN_SHARE)
    .slice(0, CORE_ITEM_COUNT)
    .map((i) => i.name);
  const situational = finished
    .filter(
      (i) =>
        !core.includes(i.name) &&
        share(i) >= SITUATIONAL_MIN_SHARE &&
        i.games >= SITUATIONAL_MIN_GAMES,
    )
    .slice(0, SITUATIONAL_ITEM_COUNT)
    .map((i) => i.name);
  const boots = items.find((i) => i.kind === "boots")?.name;
  return { boots, core, situational };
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
 * Item sets grid. Boots lead the core list since they are usually bought
 * second; the rest is most-built first.
 */
export function itemSetFromSummary(
  summary: ProBuildSummary,
  { champion, condition, source }: { champion: string; condition: string; source: string },
): ItemSet {
  const { boots, core, situational } = summary.suggestion;
  const games = summary.games.length;
  const scope =
    condition.trim() && condition.trim() !== "always" ? ` when ${condition.trim()}` : "";
  return itemSetSchema.parse({
    name: `Pro ${champion}${scope}`,
    champion,
    starter: [],
    core: boots ? [boots, ...core] : core,
    situational,
    notes:
      `Suggested from ${games} ${source} game${games === 1 ? "" : "s"} ` +
      `(${summary.wins} won). Ranked by how often pros finished with each item, ` +
      `not buy order. Review before using.`,
  });
}
