import { z } from "zod";
import {
  type Position,
  type ProEvent,
  type ProGame,
  type ProPlayer,
  type ProSnapshot,
  type ProTimelines,
  POSITIONS,
} from "../core";
import { participantsFromRiotData } from "./riotGameData";

/**
 * Reads pro games from Leaguepedia (lol.fandom.com), the community wiki that
 * records every pro game's picks, players and final items. It exposes them
 * through a public, read-only query API called Cargo, so no key or scraping
 * is needed.
 *
 * One request returns at most 500 rows (one row per player per game), so a
 * whole event takes a few pages. Pages are fetched one at a time with a
 * pause between them, to be polite to a free community service.
 */

const API = "https://lol.fandom.com/api.php";
const PAGE_SIZE = 500;
const USER_AGENT = "lol-brain/0.1 (personal League of Legends build tool)";

/** The columns we ask for, as `table.field=alias`. Aliases are the keys in each result row. */
const FIELDS = [
  "SG.GameId=GameId",
  "SG.Patch=Patch",
  "SG.DateTime_UTC=PlayedAt",
  "SP.Team=Team",
  "SP.Side=Side",
  "SP.PlayerWin=PlayerWin",
  "SP.Link=Player",
  "SP.Role=Role",
  "SP.Champion=Champion",
  "SP.Items=Items",
  "PJM.StatsPage=StatsPage",
  "PJM.TimelinePage=TimelinePage",
].join(",");

// Cargo sends every value as a string, and null for empty cells.
const cell = z
  .string()
  .nullish()
  .transform((v) => v ?? "");

const rowSchema = z.object({
  GameId: z.string().min(1),
  Patch: cell,
  PlayedAt: cell,
  Team: cell,
  Side: z.enum(["1", "2"]),
  PlayerWin: cell,
  Player: cell,
  Role: cell,
  Champion: cell,
  Items: cell,
  StatsPage: cell,
  TimelinePage: cell,
});
type Row = z.infer<typeof rowSchema>;

const cargoResponseSchema = z.object({
  cargoquery: z.array(z.object({ title: z.unknown() })),
});
const errorResponseSchema = z.object({
  error: z.object({ code: z.string(), info: z.string() }),
});
const pagesResponseSchema = z.object({
  /**
   * Present when the wiki stopped early because the answer grew too large
   * (it caps one answer at a few megabytes). Send these values back to get the rest.
   */
  continue: z.record(z.string(), z.string()).optional(),
  query: z.object({
    normalized: z.array(z.object({ from: z.string(), to: z.string() })).default([]),
    pages: z.array(
      z.object({
        title: z.string(),
        missing: z.boolean().optional(),
        revisions: z
          .array(z.object({ slots: z.object({ main: z.object({ content: z.string() }) }) }))
          .optional(),
      }),
    ),
  }),
});

/** Games whose timelines are fetched in one request. Each timeline is about a megabyte. */
const TIMELINE_BATCH = 4;

const ROLE_TO_POSITION: Record<string, Position> = {
  top: "top",
  jungle: "jungle",
  mid: "mid",
  bot: "bot",
  adc: "bot",
  support: "support",
};

type Fetch = typeof globalThis.fetch;

export interface LeaguepediaOptions {
  fetchImpl?: Fetch;
  /** Pause between page requests. Tests pass 0. */
  pauseMs?: number;
  /** Tries per page before giving up when Leaguepedia is busy. */
  attempts?: number;
  log?: (message: string) => void;
}

export interface TimelineResult {
  timelines: ProTimelines;
  /** Games whose stats or timeline page is missing or could not be read. */
  missing: string[];
}

export interface SyncResult {
  snapshot: ProSnapshot;
  /** Games left out because Leaguepedia had not filled in all ten players yet. */
  skippedGames: string[];
}

export class Leaguepedia {
  readonly #fetch: Fetch;
  readonly #pauseMs: number;
  readonly #attempts: number;
  readonly #log: (message: string) => void;

  constructor({
    fetchImpl = globalThis.fetch,
    pauseMs = 1500,
    attempts = 4,
    log = console.log,
  }: LeaguepediaOptions = {}) {
    this.#fetch = fetchImpl;
    this.#pauseMs = pauseMs;
    this.#attempts = attempts;
    this.#log = log;
  }

  /** Downloads every game of the given events. */
  async sync(events: readonly ProEvent[], now = new Date()): Promise<SyncResult> {
    const games: ProGame[] = [];
    const skippedGames: string[] = [];
    for (const event of events) {
      const rows = await this.#allRows(event);
      const result = gamesFromRows(rows, event.label);
      this.#log(`${event.label}: ${result.games.length} games`);
      games.push(...result.games);
      skippedGames.push(...result.skipped);
    }
    return {
      snapshot: { syncedAt: now.toISOString(), events: [...events], games },
      skippedGames,
    };
  }

  async #allRows(event: ProEvent): Promise<Row[]> {
    const rows: Row[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      if (offset > 0) await sleep(this.#pauseMs);
      const page = await this.#page(event, offset);
      rows.push(...page);
      if (page.length < PAGE_SIZE) return rows;
    }
  }

  async #page(event: ProEvent, offset: number): Promise<Row[]> {
    const params = new URLSearchParams({
      action: "cargoquery",
      format: "json",
      // PostgameJsonMetadata names the pages holding Riot's stats and timeline for each game.
      // Cargo joins are left joins, so games without those pages still come back.
      tables: "ScoreboardGames=SG,ScoreboardPlayers=SP,PostgameJsonMetadata=PJM",
      join_on: "SG.GameId=SP.GameId,SG.RiotPlatformGameId=PJM.RiotPlatformGameId",
      fields: FIELDS,
      where: `SG.OverviewPage="${event.overviewPage.replaceAll('"', '\\"')}"`,
      order_by: "SG.DateTime_UTC,SG.GameId",
      limit: String(PAGE_SIZE),
      offset: String(offset),
    });
    const body = cargoResponseSchema.parse(await this.#getWithRetry(params));
    return body.cargoquery.map((entry) => rowSchema.parse(entry.title));
  }

  /**
   * Downloads the purchases and sales of each game from Riot's stats and
   * timeline pages, a few games per request. `onBatch` runs after every
   * request so progress is saved even if a later request fails.
   */
  async timelines(
    games: readonly ProGame[],
    onBatch: (batch: ProTimelines) => Promise<void> = () => Promise.resolve(),
  ): Promise<TimelineResult> {
    const timelines: ProTimelines = {};
    const missing = games.filter((g) => !g.statsPage || !g.timelinePage).map((g) => g.id);
    const withPages = games.filter((g) => g.statsPage && g.timelinePage);

    for (let start = 0; start < withPages.length; start += TIMELINE_BATCH) {
      if (start > 0) await sleep(this.#pauseMs);
      const batch = withPages.slice(start, start + TIMELINE_BATCH);
      const pages = await this.#pageContents(batch.flatMap((g) => [g.statsPage, g.timelinePage]));
      const found: ProTimelines = {};
      for (const game of batch) {
        const stats = pages.get(game.statsPage);
        const timeline = pages.get(game.timelinePage);
        try {
          if (stats === undefined || timeline === undefined) throw new Error("page missing");
          found[game.id] = {
            participants: participantsFromRiotData(JSON.parse(stats), JSON.parse(timeline)),
          };
        } catch (error) {
          this.#log(`No build order for ${game.id}: ${(error as Error).message}`);
          missing.push(game.id);
        }
      }
      Object.assign(timelines, found);
      await onBatch(found);
      this.#log(
        `Build orders: ${Math.min(start + TIMELINE_BATCH, withPages.length)}/${withPages.length} games`,
      );
    }
    return { timelines, missing };
  }

  /** The text of each wiki page, by the title asked for. Missing pages are left out. */
  async #pageContents(titles: readonly string[]): Promise<Map<string, string>> {
    const base = {
      action: "query",
      format: "json",
      formatversion: "2",
      prop: "revisions",
      rvprop: "content",
      rvslots: "main",
      titles: titles.join("|"),
    };
    const contents = new Map<string, string>();
    let next: Record<string, string> | undefined = {};
    // Each continuation returns at least one more page, so this always ends; the cap is a backstop.
    for (let request = 0; next && request <= titles.length; request++) {
      if (request > 0) await sleep(this.#pauseMs);
      const answer = pagesResponseSchema.parse(
        await this.#getWithRetry(new URLSearchParams({ ...base, ...next })),
      );
      // The wiki may rename a title (e.g. underscores to spaces); map answers back to what we asked.
      const asked = new Map(answer.query.normalized.map((n) => [n.to, n.from]));
      for (const page of answer.query.pages) {
        const content = page.revisions?.[0]?.slots.main.content;
        if (page.missing || content === undefined) continue;
        contents.set(asked.get(page.title) ?? page.title, content);
      }
      next = answer.continue;
    }
    return contents;
  }

  /** GETs one API answer, waiting longer after each "too many requests" answer. */
  async #getWithRetry(params: URLSearchParams): Promise<unknown> {
    const url = `${API}?${params.toString()}`;
    for (let attempt = 1; ; attempt++) {
      const response = await this.#fetch(url, {
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      const busy = response.status === 429 || response.status === 503;
      if (!busy && !response.ok) {
        throw new Error(`Leaguepedia answered ${response.status} ${response.statusText}`);
      }
      const json: unknown = busy ? undefined : await response.json();
      const failure = busy ? undefined : errorResponseSchema.safeParse(json);
      if (failure && !failure.success) return json;

      const error = failure?.data.error;
      const rateLimited = busy || error?.code === "ratelimited";
      if (!rateLimited || attempt >= this.#attempts) {
        const reason = error ? `${error.code}: ${error.info}` : `HTTP ${response.status}`;
        throw new Error(`Leaguepedia query failed (${reason})`);
      }
      const wait = this.#pauseMs * 2 ** attempt;
      this.#log(`Leaguepedia is busy, retrying in ${Math.round(wait / 1000)}s`);
      await sleep(wait);
    }
  }
}

/**
 * Groups player rows into games. A game is kept only when both sides have
 * all five positions, so every pro game in the app has complete comps.
 */
export function gamesFromRows(
  rows: readonly Row[],
  event: string,
): { games: ProGame[]; skipped: string[] } {
  const byGame = new Map<string, Row[]>();
  for (const row of rows) byGame.set(row.GameId, [...(byGame.get(row.GameId) ?? []), row]);
  const games: ProGame[] = [];
  const skipped: string[] = [];

  for (const [id, gameRows] of byGame) {
    const first = gameRows[0] as Row;
    const blue = teamFrom(gameRows.filter((r) => r.Side === "1"));
    const red = teamFrom(gameRows.filter((r) => r.Side === "2"));
    if (!blue || !red) {
      skipped.push(id);
      continue;
    }
    games.push({
      id,
      event,
      patch: first.Patch,
      playedAt: toIsoUtc(first.PlayedAt),
      statsPage: first.StatsPage,
      timelinePage: first.TimelinePage,
      blue,
      red,
    });
  }
  return { games, skipped };
}

function teamFrom(rows: readonly Row[]): ProGame["blue"] | undefined {
  const players = POSITIONS.map((position): ProPlayer | undefined => {
    const row = rows.find((r) => ROLE_TO_POSITION[r.Role.trim().toLowerCase()] === position);
    if (!row?.Champion) return undefined;
    return {
      name: row.Player,
      position,
      champion: row.Champion,
      items: splitList(row.Items),
    };
  });
  if (players.some((p) => p === undefined)) return undefined;
  const first = rows[0] as Row;
  return {
    name: first.Team,
    won: first.PlayerWin.toLowerCase() === "yes",
    players: players as ProPlayer[],
  };
}

/** Leaguepedia stores lists as "Infinity Edge;Kraken Slayer;". */
function splitList(value: string): string[] {
  return value
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** "2026-10-16 08:00:00" (UTC, as Cargo sends it) to ISO 8601. Unparseable dates stay as sent. */
function toIsoUtc(value: string): string {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

export type { Row as LeaguepediaRow };
