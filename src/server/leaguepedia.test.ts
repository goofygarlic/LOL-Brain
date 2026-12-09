import type { ProGame } from "../core";
import { testProGame } from "../core/testing";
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
      StatsPage: `V5 data:${gameId}`,
      TimelinePage: `V5 data:${gameId}/Timeline`,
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

describe("Leaguepedia timelines", () => {
  const game = (id: string, pages = true): ProGame =>
    ({
      ...testProGame(id, {
        blue: ["Malphite", "Zed", "Xerath", "Kai'Sa", "Lulu"],
        red: ["Soraka", "Draven", "Ezreal", "Caitlyn", "Karma"],
      }),
      statsPage: pages ? `V5 data:${id}` : "",
      timelinePage: pages ? `V5 data:${id}/Timeline` : "",
    }) satisfies ProGame;

  const stats = {
    participants: Array.from({ length: 10 }, (_, i) => ({
      participantId: i + 1,
      teamId: i < 5 ? 100 : 200,
      championName: `Champ${i + 1}`,
    })),
  };
  const timeline = {
    frames: [
      { events: [{ type: "ITEM_PURCHASED", participantId: 4, itemId: 1055, timestamp: 2_000 }] },
    ],
  };
  const page = (title: string, content: unknown) => ({
    title,
    revisions: [{ slots: { main: { content: JSON.stringify(content) } } }],
  });

  it("downloads several games per request and saves after each batch", async () => {
    const urls: string[] = [];
    const answer = () =>
      Response.json({
        query: {
          pages: [
            page("V5 data:A", stats),
            page("V5 data:A/Timeline", timeline),
            page("V5 data:B", stats),
            { title: "V5 data:B/Timeline", missing: true },
          ],
        },
      });
    const saved: string[][] = [];
    const client = new Leaguepedia({ ...quiet, fetchImpl: fakeFetch([answer], urls) });

    const result = await client.timelines([game("A"), game("B"), game("C", false)], (batch) => {
      saved.push(Object.keys(batch));
      return Promise.resolve();
    });

    expect(urls).toHaveLength(1);
    expect(new URL(urls[0] as string).searchParams.get("titles")).toBe(
      "V5 data:A|V5 data:A/Timeline|V5 data:B|V5 data:B/Timeline",
    );
    expect(Object.keys(result.timelines)).toEqual(["A"]);
    expect(result.timelines.A?.participants[3]?.purchases).toEqual([{ itemId: "1055", at: 2_000 }]);
    expect(result.missing.sort()).toEqual(["B", "C"]);
    expect(saved).toEqual([["A"]]);
  });

  it("follows the wiki's continuation when an answer is cut short", async () => {
    const urls: string[] = [];
    // A real answer stops sending page text once it passes the wiki's size cap.
    const first = () =>
      Response.json({
        continue: { rvcontinue: "123|456", continue: "||" },
        query: {
          pages: [
            page("V5 data:A", stats),
            page("V5 data:A/Timeline", timeline),
            { title: "V5 data:B" },
            { title: "V5 data:B/Timeline" },
          ],
        },
      });
    const rest = () =>
      Response.json({
        query: {
          pages: [
            { title: "V5 data:A" },
            { title: "V5 data:A/Timeline" },
            page("V5 data:B", stats),
            page("V5 data:B/Timeline", timeline),
          ],
        },
      });
    const client = new Leaguepedia({ ...quiet, fetchImpl: fakeFetch([first, rest], urls) });

    const result = await client.timelines([game("A"), game("B")]);

    expect(Object.keys(result.timelines)).toEqual(["A", "B"]);
    expect(result.missing).toEqual([]);
    expect(new URL(urls[1] as string).searchParams.get("rvcontinue")).toBe("123|456");
  });

  it("maps renamed titles back to the ones asked for", async () => {
    const answer = () =>
      Response.json({
        query: {
          normalized: [{ from: "V5 data:A_1", to: "V5 data:A 1" }],
          pages: [page("V5 data:A 1", stats), page("V5 data:A_1/Timeline", timeline)],
        },
      });
    const client = new Leaguepedia({ ...quiet, fetchImpl: fakeFetch([answer]) });
    const a = { ...game("A"), statsPage: "V5 data:A_1", timelinePage: "V5 data:A_1/Timeline" };
    const result = await client.timelines([a]);
    expect(result.missing).toEqual([]);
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
