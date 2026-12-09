import { type ChampionKey, championKey } from "./champions";
import type { ProGame, ProTeam } from "./proGames";
import { POSITIONS, type Position } from "./positions";
import type { CompTarget } from "./schema";
import type { CompTag } from "./tags";

/**
 * Team comp gap analysis: what a comp still needs, and which champions in
 * the open roles would cover it.
 *
 * A comp target is a row in the Comp targets table, such as "Heavy CC: at
 * least 2". A champion counts toward a target if it has any of the target's
 * tags, so "Magic damage: AP or Hybrid, at least 1" is one row.
 */

export type TagsOf = (champion: string) => ReadonlySet<CompTag>;

/** How many champions in a team count toward a target. Empty slots ("") are skipped. */
export function targetCount(
  team: readonly string[],
  target: Pick<CompTarget, "tags">,
  tagsOf: TagsOf,
): number {
  return team.filter((name) => name !== "" && countsToward(tagsOf(name), target)).length;
}

function countsToward(tags: ReadonlySet<CompTag>, target: Pick<CompTarget, "tags">): boolean {
  return target.tags.some((tag) => tags.has(tag));
}

/** A target a team has not met yet. */
export interface CompGap {
  target: CompTarget;
  have: number;
  need: number;
}

/** Every switched-on target the team falls short of, in table order. */
export function compGaps(
  team: readonly string[],
  targets: readonly CompTarget[],
  tagsOf: TagsOf,
): CompGap[] {
  return targets
    .filter((t) => t.enabled && t.tags.length > 0 && t.min > 0)
    .map((target) => ({ target, have: targetCount(team, target, tagsOf), need: target.min }))
    .filter((gap) => gap.have < gap.need);
}

export interface PickSuggestion {
  champion: string;
  /** The gaps this champion would close or shrink, in table order. */
  fills: CompTarget[];
  /** Times pros played this champion in this lane, for breaking ties. */
  proPicks: number;
}

export interface SuggestOptions {
  /** One team, in lane order; "" marks an open slot. */
  team: readonly string[];
  gaps: readonly CompGap[];
  /** Every champion that could be suggested (display names). */
  candidates: readonly string[];
  /** Champions already on either team, which can't be picked again. */
  picked: ReadonlySet<ChampionKey>;
  tagsOf: TagsOf;
  positionsOf: (champion: string) => readonly Position[];
  proPicks?: ProPickCounts;
  /** Most suggestions per open slot. */
  limit?: number;
}

/**
 * For each open slot, the champions that play that lane and fill the most
 * gaps. Ties go to the champion pros picked more in that lane, then by name.
 * Champions that fill no gap are left out.
 */
export function suggestPicks({
  team,
  gaps,
  candidates,
  picked,
  tagsOf,
  positionsOf,
  proPicks = new Map(),
  limit = 6,
}: SuggestOptions): Map<Position, PickSuggestion[]> {
  const result = new Map<Position, PickSuggestion[]>();
  if (gaps.length === 0) return result;

  POSITIONS.forEach((position, index) => {
    if (team[index] !== "") return;
    const suggestions = candidates
      .filter((name) => !picked.has(championKey(name)) && positionsOf(name).includes(position))
      .map((champion) => {
        const tags = tagsOf(champion);
        return {
          champion,
          fills: gaps.filter((gap) => countsToward(tags, gap.target)).map((gap) => gap.target),
          proPicks: proPicks.get(proPickKey(champion, position)) ?? 0,
        };
      })
      .filter((s) => s.fills.length > 0)
      .sort(
        (a, b) =>
          b.fills.length - a.fills.length ||
          b.proPicks - a.proPicks ||
          a.champion.localeCompare(b.champion),
      )
      .slice(0, limit);
    result.set(position, suggestions);
  });
  return result;
}

/** Pro picks keyed by champion and lane, e.g. "kaisa|bot". */
export type ProPickCounts = ReadonlyMap<string, number>;

function proPickKey(champion: string, position: Position): string {
  return `${championKey(champion)}|${position}`;
}

export function proPickCounts(games: readonly ProGame[]): ProPickCounts {
  const counts = new Map<string, number>();
  for (const team of games.flatMap((g) => [g.blue, g.red])) {
    for (const player of team.players) {
      const key = proPickKey(player.champion, player.position);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

/** How pro comps measured up to one target. */
export interface ProTargetStats {
  target: CompTarget;
  /** byCount[n] = comps with exactly n champions toward the target (0 to 5). */
  winners: number[];
  losers: number[];
}

function championsOf(team: ProTeam): string[] {
  return team.players.map((p) => p.champion);
}

export function proTargetStats(
  games: readonly ProGame[],
  targets: readonly CompTarget[],
  tagsOf: TagsOf,
): ProTargetStats[] {
  const teams = games.flatMap((g) => [g.blue, g.red]);
  return targets.map((target) => {
    const winners = new Array<number>(POSITIONS.length + 1).fill(0);
    const losers = new Array<number>(POSITIONS.length + 1).fill(0);
    for (const team of teams) {
      const count = targetCount(championsOf(team), target, tagsOf);
      const bucket = team.won ? winners : losers;
      bucket[count] = (bucket[count] ?? 0) + 1;
    }
    return { target, winners, losers };
  });
}

/** Share of comps in a histogram with at least `n` champions toward the target. */
export function shareAtLeast(byCount: readonly number[], n: number): number {
  const total = byCount.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  return byCount.slice(n).reduce((a, b) => a + b, 0) / total;
}

/**
 * The default share of winning pro comps a minimum must cover: a minimum of
 * 2 Heavy CC is suggested only if at least this share of winners had 2+.
 */
export const PRO_TARGET_SHARE = 0.6;

/** The highest minimum that at least `share` of winning comps reached. */
export function proMinimum(stats: ProTargetStats, share = PRO_TARGET_SHARE): number {
  let min = 0;
  for (let n = 1; n < stats.winners.length; n++) {
    if (shareAtLeast(stats.winners, n) >= share) min = n;
  }
  return min;
}

/**
 * The targets with each minimum replaced by what winning pro comps reached.
 * Names, tags, notes and on/off switches are left as you set them.
 * With no games, targets come back unchanged.
 */
export function targetsFromPro(
  targets: readonly CompTarget[],
  games: readonly ProGame[],
  tagsOf: TagsOf,
  share = PRO_TARGET_SHARE,
): CompTarget[] {
  if (games.length === 0) return [...targets];
  return proTargetStats(games, targets, tagsOf).map((stats) => ({
    ...stats.target,
    min: proMinimum(stats, share),
  }));
}
