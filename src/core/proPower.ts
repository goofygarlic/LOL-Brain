import type { ChampionKey, ChampionRegistry } from "./champions";
import { MAP_SIDES } from "./matchup";
import { POSITIONS } from "./positions";
import { findParticipant } from "./proBuilds";
import type { ProGame } from "./proGames";
import type { ProTimelines } from "./proTimelines";

/**
 * What pro games say about a champion's power, to set beside your own scores
 * in the Champion power table. It never changes your scores.
 *
 * - Gold difference at 15 minutes against the lane opponent: how well the
 *   champion's lane went. Needs the game's timeline.
 * - Win rate in games under and over 30 minutes: whether the champion wins
 *   short games or long ones. Needs the game length from the timeline.
 *
 * Worlds is around a hundred games, so most champions have a handful at most.
 * Every figure comes with its game count so a thin sample is obvious.
 */

export const GOLD_MINUTE = 15;
export const LONG_GAME_MS = 30 * 60 * 1000;

export interface WinRecord {
  games: number;
  wins: number;
}

export interface ProPowerStats {
  games: number;
  /** Games with gold at 15 for both the champion and its lane opponent. */
  goldGames: number;
  /** Average of (own gold - opponent gold) at 15:00; undefined with no gold data. */
  goldDiffAt15: number | undefined;
  /** Games under 30 minutes, and 30 minutes or longer. Only games with a known length count. */
  short: WinRecord;
  long: WinRecord;
}

export function proPowerStats(
  games: readonly ProGame[],
  timelines: ProTimelines,
  registry: ChampionRegistry,
): Map<ChampionKey, ProPowerStats> {
  const totals = new Map<ChampionKey, ProPowerStats & { goldSum: number }>();
  const entry = (key: ChampionKey) => {
    let t = totals.get(key);
    if (!t) {
      t = {
        games: 0,
        goldGames: 0,
        goldSum: 0,
        goldDiffAt15: undefined,
        short: { games: 0, wins: 0 },
        long: { games: 0, wins: 0 },
      };
      totals.set(key, t);
    }
    return t;
  };

  for (const game of games) {
    const timeline = timelines[game.id];
    const length = timeline?.durationMs ?? 0;
    for (const side of MAP_SIDES) {
      const team = game[side];
      const enemySide = side === "blue" ? "red" : "blue";
      for (const player of team.players) {
        const key = registry.keyOf(player.champion);
        if (!key) continue;
        const t = entry(key);
        t.games += 1;

        if (length > 0) {
          const bucket = length >= LONG_GAME_MS ? t.long : t.short;
          bucket.games += 1;
          if (team.won) bucket.wins += 1;
        }

        const opponent = game[enemySide].players.find((p) => p.position === player.position);
        if (!opponent) continue;
        const mine = goldAt(timeline, side, player.champion, player.position, registry);
        const theirs = goldAt(timeline, enemySide, opponent.champion, opponent.position, registry);
        if (mine !== undefined && theirs !== undefined) {
          t.goldGames += 1;
          t.goldSum += mine - theirs;
        }
      }
    }
  }

  return new Map(
    [...totals].map(([key, { goldSum, ...t }]) => [
      key,
      { ...t, goldDiffAt15: t.goldGames > 0 ? goldSum / t.goldGames : undefined },
    ]),
  );
}

function goldAt(
  timeline: ProTimelines[string] | undefined,
  side: (typeof MAP_SIDES)[number],
  champion: string,
  position: (typeof POSITIONS)[number],
  registry: ChampionRegistry,
): number | undefined {
  return findParticipant(timeline, side, champion, position, registry)?.goldByMinute[GOLD_MINUTE];
}
