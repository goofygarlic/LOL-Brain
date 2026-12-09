import type { ProGame } from "../core";
import { gamesFromRows, Leaguepedia, type LeaguepediaRow } from "./leaguepedia";

const EVENT = {
  label: "Worlds 2026 Main Event",
  overviewPage: "2026 Season World Championship/Main Event",
};
const ROLES = ["Top", "Jungle", "Mid", "Bot", "Support"];

/** Ten rows for one game, shaped like Cargo's answer. */
function gameRows(gameId: string, blueWon = true) {
  return (["1", "2"] as const).flatMap((side) =>
    ROLES.map((role) => ({
      GameId: gameId,
      Patch: "26.20",
      PlayedAt: "2026-10-20 08:15:00",
      Team: side === "1" ? "Blue Team" : "Red Team",
      Side: side,
      PlayerWin: (side === "1") === blueWon ? "Yes" : "No",
      Player: `${side}-${role}`,
      Role: role,
      Champion: role === "Bot" ? (side === "1" ? "Kai'Sa" : "Caitlyn") : `${role} Champ ${side}`,
      // Cargo sends null for empty cells.
      Items: role === "Bot" ? "Kraken Slayer;Berserker's Greaves;Infinity Edge" : null,
    })),
  );
}

const cargo = (rows: object[]) => Response.json({ cargoquery: rows.map((title) => ({ title })) });

function fakeFetch(answers: (() => Response)[], urls: string[] = [], agents: string[] = []) {
  const fetchImpl: typeof fetch = (input, init) => {
    urls.push(input instanceof Request ? input.url : input.toString());
    agents.push(new Headers(init?.headers).get("user-agent") ?? "");
    const next = answers.shift();
    if (!next) throw new Error("unexpected request");
    return Promise.resolve(next());
  };
  return fetchImpl;
}

const quiet = { pauseMs: 0, log: () => undefined };

describe("Leaguepedia", () => {
  it("downloads an event and groups player rows into games", async () => {
    const urls: string[] = [];
    const agents: string[] = [];
    const client = new Leaguepedia({
      ...quiet,
      fetchImpl: fakeFetch([() => cargo(gameRows("G1"))], urls, agents),
    });

    const { snapshot, skippedGames } = await client.sync([EVENT], new Date("2026-12-09T00:00:00Z"));

    expect(skippedGames).toEqual([]);
    expect(snapshot.syncedAt).toBe("2026-12-09T00:00:00.000Z");
    expect(snapshot.games).toHaveLength(1);
    const game = snapshot.games[0] as ProGame;
    expect(game).toMatchObject({
      id: "G1",
      event: "Worlds 2026 Main Event",
      patch: "26.20",
      playedAt: "2026-10-20T08:15:00.000Z",
    });
    expect(game.blue.won).toBe(true);
    expect(game.red.won).toBe(false);
    expect(game.blue.players[3]).toEqual({
      name: "1-Bot",
      position: "bot",
      champion: "Kai'Sa",
      items: ["Kraken Slayer", "Berserker's Greaves", "Infinity Edge"],
    });
    expect(game.red.players.map((p) => p.position)).toEqual([
      "top",
      "jungle",
      "mid",
      "bot",
      "support",
    ]);

    const params = new URL(urls[0] as string).searchParams;
    expect(params.get("action")).toBe("cargoquery");
    expect(params.get("where")).toBe('SG.OverviewPage="2026 Season World Championship/Main Event"');
    expect(agents[0]).toMatch(/^lol-brain\//);
  });

  it("pages through results 500 rows at a time", async () => {
    const all = Array.from({ length: 51 }, (_, i) => gameRows(`G${i}`)).flat(); // 510 rows
    const urls: string[] = [];
    const client = new Leaguepedia({
      ...quiet,
      fetchImpl: fakeFetch([() => cargo(all.slice(0, 500)), () => cargo(all.slice(500))], urls),
    });
    const { snapshot } = await client.sync([EVENT]);
    expect(snapshot.games).toHaveLength(51);
    expect(urls.map((u) => new URL(u).searchParams.get("offset"))).toEqual(["0", "500"]);
  });

  it("waits and retries when Leaguepedia says it is busy", async () => {
    const client = new Leaguepedia({
      ...quiet,
      fetchImpl: fakeFetch([
        () => Response.json({ error: { code: "ratelimited", info: "slow down" } }),
        () => new Response("busy", { status: 429 }),
        () => cargo(gameRows("G1")),
      ]),
    });
    const { snapshot } = await client.sync([EVENT]);
    expect(snapshot.games).toHaveLength(1);
  });

  it("gives up after the last attempt and explains why", async () => {
    const busy = () => Response.json({ error: { code: "ratelimited", info: "slow down" } });
    const client = new Leaguepedia({ ...quiet, attempts: 2, fetchImpl: fakeFetch([busy, busy]) });
    await expect(client.sync([EVENT])).rejects.toThrow(
      "Leaguepedia query failed (ratelimited: slow down)",
    );
  });

  it("does not retry other errors", async () => {
    const client = new Leaguepedia({
      ...quiet,
      fetchImpl: fakeFetch([() => Response.json({ error: { code: "badquery", info: "nope" } })]),
    });
    await expect(client.sync([EVENT])).rejects.toThrow("badquery: nope");
  });
});

describe("gamesFromRows", () => {
  it("skips games that do not have all ten players yet", () => {
    const rows: LeaguepediaRow[] = [...gameRows("full"), ...gameRows("partial").slice(0, 7)].map(
      (r) => ({ ...r, Items: r.Items ?? "" }),
    );
    const { games, skipped } = gamesFromRows(rows, "x");
    expect(games.map((g) => g.id)).toEqual(["full"]);
    expect(skipped).toEqual(["partial"]);
  });
});
