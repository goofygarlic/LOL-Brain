import { z } from "zod";
import type { Matchup } from "./matchup";
import { MAP_SIDES, type MapSide } from "./matchup";
import { POSITIONS, type Position } from "./positions";

/**
 * Pro games as the app stores them after a Leaguepedia sync. One game holds
 * both teams, so any player's view of the game (their allies, their lane
 * opponents, the whole enemy comp) can be rebuilt from it.
 *
 * Items are each player's final inventory at the end of the game, as
 * Leaguepedia records it. That is not the order they were bought in.
 */

/** A pro event to sync, named the way Leaguepedia names its pages. */
export interface ProEvent {
  /** Shown in the app, e.g. "Worlds 2026 Main Event". */
  label: string;
  /** Leaguepedia's OverviewPage for the event, e.g. "2026 Season World Championship/Main Event". */
  overviewPage: string;
}

/** The events synced when none are named. Add more here to widen the sample. */
export const DEFAULT_PRO_EVENTS: readonly ProEvent[] = [
  {
    label: "Worlds 2026 Main Event",
    overviewPage: "2026 Season World Championship/Main Event",
  },
];

/**
 * The shortest time between two Leaguepedia syncs, so repeated presses of
 * Sync never hammer a free community service. One minute while we test;
 * raise it once the data settles, since a finished event never changes.
 */
export const PRO_SYNC_COOLDOWN_MS = 60 * 1000;

/** When the next sync is allowed, or undefined if it is allowed now. */
export function nextProSyncAt(
  lastSyncedAt: string | undefined,
  now: Date = new Date(),
): Date | undefined {
  if (!lastSyncedAt) return undefined;
  const last = new Date(lastSyncedAt).getTime();
  if (Number.isNaN(last)) return undefined;
  const next = new Date(last + PRO_SYNC_COOLDOWN_MS);
  return next > now ? next : undefined;
}

export const proPlayerSchema = z.object({
  /** Player name, e.g. "Gumayusi". */
  name: z.string(),
  position: z.enum(POSITIONS),
  champion: z.string(),
  /** Final inventory, without the trinket. */
  items: z.array(z.string()),
});

export const proTeamSchema = z.object({
  name: z.string(),
  won: z.boolean(),
  /** Always ordered top, jungle, mid, bot, support. */
  players: z.array(proPlayerSchema),
});

export const proGameSchema = z.object({
  /** Leaguepedia's game id, stable across syncs. */
  id: z.string(),
  event: z.string(),
  /** e.g. "25.20". Empty if Leaguepedia has not filled it in. */
  patch: z.string(),
  /** ISO 8601, UTC. */
  playedAt: z.string(),
  /** Leaguepedia pages holding Riot's stats and timeline for the game; "" when there are none. */
  statsPage: z.string().default(""),
  timelinePage: z.string().default(""),
  blue: proTeamSchema,
  red: proTeamSchema,
});

export const proSnapshotSchema = z.object({
  syncedAt: z.string(),
  events: z.array(z.object({ label: z.string(), overviewPage: z.string() })),
  games: z.array(proGameSchema),
});

export type ProPlayer = z.infer<typeof proPlayerSchema>;
export type ProTeam = z.infer<typeof proTeamSchema>;
export type ProGame = z.infer<typeof proGameSchema>;
export type ProSnapshot = z.infer<typeof proSnapshotSchema>;

/** One player in one game, seen from their own side of the map. */
export interface ProPerspective {
  game: ProGame;
  side: MapSide;
  player: ProPlayer;
  team: ProTeam;
  opponents: ProTeam;
}

/** Every player who played `position` in the given games, one entry per game and side. */
export function perspectivesFor(games: readonly ProGame[], position: Position): ProPerspective[] {
  const result: ProPerspective[] = [];
  for (const game of games) {
    for (const side of MAP_SIDES) {
      const team = game[side];
      const player = team.players.find((p) => p.position === position);
      if (!player) continue;
      const opponents = game[side === "blue" ? "red" : "blue"];
      result.push({ game, side, player, team, opponents });
    }
  }
  return result;
}

/**
 * The game as a bot laner saw it, in the same shape as the matchup screen.
 * This is what lets your own build rule conditions run against pro games.
 */
export function matchupFor(view: ProPerspective): Matchup {
  const champion = (team: ProTeam, position: Position) =>
    team.players.find((p) => p.position === position)?.champion ?? "";
  const others = (team: ProTeam) =>
    (["top", "jungle", "mid"] as const).map((position) => champion(team, position));

  return {
    side: view.side,
    myChampion: champion(view.team, "bot"),
    mySupport: champion(view.team, "support"),
    enemyAdc: champion(view.opponents, "bot"),
    enemySupport: champion(view.opponents, "support"),
    otherAllies: others(view.team),
    otherEnemies: others(view.opponents),
  };
}
