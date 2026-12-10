import { championKey } from "./champions";
import { proPowerStats } from "./proPower";
import { type ProTimeline, proTimelineSchema } from "./proTimelines";
import { testProGame, testRegistry } from "./testing";

const MIN = 60_000;

/** Gold of 100 per minute times `rate`, so gold at 15 is 1500 x rate. */
const gold = (rate: number) => Array.from({ length: 20 }, (_, m) => m * 100 * rate);

function timeline(durationMs: number, blueBotRate: number, redBotRate: number): ProTimeline {
  return proTimelineSchema.parse({
    format: 2,
    durationMs,
    participants: [
      { side: "blue", index: 3, champion: "Kaisa", purchases: [], goldByMinute: gold(blueBotRate) },
      { side: "red", index: 3, champion: "Caitlyn", purchases: [], goldByMinute: gold(redBotRate) },
    ],
  });
}

describe("proPowerStats", () => {
  const teams = {
    blue: ["Malphite", "Zed", "Xerath", "Kai'Sa", "Lulu"],
    red: ["Leona", "Draven", "Ezreal", "Caitlyn", "Karma"],
  } as const;
  const games = [
    testProGame("short", { blue: [...teams.blue], red: [...teams.red], blueWon: false }),
    testProGame("long", { blue: [...teams.blue], red: [...teams.red], blueWon: true }),
    testProGame("no-timeline", { blue: [...teams.blue], red: [...teams.red] }),
  ];
  const stats = proPowerStats(
    games,
    { short: timeline(25 * MIN, 1, 2), long: timeline(40 * MIN, 2, 1) },
    testRegistry(),
  );

  it("averages gold difference at 15 against the lane opponent", () => {
    // Kai'Sa: 1500 - 3000 in one game, 3000 - 1500 in the other.
    expect(stats.get(championKey("Kai'Sa"))).toMatchObject({
      games: 3,
      goldGames: 2,
      goldDiffAt15: 0,
    });
  });

  it("splits wins by game length, skipping games with no known length", () => {
    expect(stats.get(championKey("Kai'Sa"))).toMatchObject({
      short: { games: 1, wins: 0 },
      long: { games: 1, wins: 1 },
    });
    expect(stats.get(championKey("Caitlyn"))).toMatchObject({
      short: { games: 1, wins: 1 },
      long: { games: 1, wins: 0 },
    });
  });

  it("leaves gold unset for champions whose timeline has no entry", () => {
    expect(stats.get(championKey("Zed"))).toMatchObject({ games: 3, goldDiffAt15: undefined });
  });
});
