import { championKey } from "./champions";
import { parseCondition } from "./condition";
import { itemKind } from "./items";
import { itemSetFromSummary, proBotChampions, summarizeProBuilds } from "./proBuilds";
import { matchupFor, nextProSyncAt, perspectivesFor, type ProPerspective } from "./proGames";
import { proTimelineSchema, type ProTimelines, type TimelineParticipant } from "./proTimelines";
import { testFindItem, testItems, testProGame, testRegistry } from "./testing";

const registry = testRegistry();
const kaisa = championKey("Kaisa");

// Game 1 and 2: Kai'Sa into a ranged bot lane (Caitlyn + Karma). Game 3: into dive (Leona).
const games = [
  testProGame("g1", {
    blue: ["Malphite", "Zed", "Xerath", "Kai'Sa", "Lulu"],
    red: ["Soraka", "Draven", "Ezreal", "Caitlyn", "Karma"],
    items: {
      "Kai'Sa": ["Kraken Slayer", "Berserker's Greaves", "Nashor's Tooth", "Health Potion"],
    },
  }),
  testProGame("g2", {
    blue: ["Soraka", "Draven", "Ezreal", "Caitlyn", "Karma"],
    red: ["Malphite", "Zed", "Xerath", "Kai'Sa", "Thresh"],
    blueWon: true,
    items: { "Kai'Sa": ["Kraken Slayer", "Berserker's Greaves", "Guardian Angel"] },
  }),
  testProGame("g3", {
    blue: ["Malphite", "Zed", "Xerath", "Kai'Sa", "Lulu"],
    red: ["Soraka", "Draven", "Thresh", "Miss Fortune", "Leona"],
    items: { "Kai'Sa": ["Kraken Slayer", "Infinity Edge", "Berserker's Greaves"] },
  }),
];

describe("matchupFor", () => {
  it("lays a pro game out from the bot laner's side, like the matchup screen", () => {
    const [blue, red] = perspectivesFor(games.slice(0, 1), "bot") as [
      ProPerspective,
      ProPerspective,
    ];
    expect(matchupFor(blue)).toEqual({
      side: "blue",
      myChampion: "Kai'Sa",
      mySupport: "Lulu",
      enemyAdc: "Caitlyn",
      enemySupport: "Karma",
      otherAllies: ["Malphite", "Zed", "Xerath"],
      otherEnemies: ["Soraka", "Draven", "Ezreal"],
    });
    expect(matchupFor(red)).toMatchObject({ side: "red", myChampion: "Caitlyn" });
  });
});

describe("itemKind", () => {
  it.each([
    ["Infinity Edge", "completed"],
    ["Berserker's Greaves", "boots"],
    ["Boots", "other"],
    ["B. F. Sword", "other"],
    ["Doran's Blade", "other"],
    ["Health Potion", "other"],
    ["Not An Item", "other"],
  ])("%s is %s", (name, kind) => {
    expect(itemKind(testFindItem(name))).toBe(kind);
  });
});

/** Item stats from games without a timeline: no sales or order known. */
const noTimeline = { sold: 0, averageSoldAt: undefined, order: undefined };

describe("summarizeProBuilds", () => {
  const summarize = (condition: string) =>
    summarizeProBuilds(
      games,
      { champion: kaisa, condition: parseCondition(condition) },
      registry,
      testItems,
    );

  it("counts every game the champion played in bot lane, on either side", () => {
    const summary = summarize("always");
    expect(summary.games.map((g) => g.game.id)).toEqual(["g1", "g2", "g3"]);
    expect(summary.wins).toBe(2); // g2 was won by the blue side, Kai'Sa was red
  });

  it("filters games with a build rule condition, from the pro's side", () => {
    expect(summarize('enemy_adc == "Caitlyn"').games.map((g) => g.game.id)).toEqual(["g1", "g2"]);
    expect(summarize("enemy.has(Leona)").games.map((g) => g.game.id)).toEqual(["g3"]);
  });

  it("ranks items by how many games ended with them and splits them by kind", () => {
    const { items } = summarize("always");
    expect(items.slice(0, 2)).toEqual([
      { name: "Berserker's Greaves", kind: "boots", known: true, games: 3, wins: 2, ...noTimeline },
      { name: "Kraken Slayer", kind: "completed", known: true, games: 3, wins: 2, ...noTimeline },
    ]);
  });

  it("suggests boots, popular finished items as core and the rest as situational", () => {
    const { suggestion } = summarize("always");
    expect(suggestion.boots).toBe("Berserker's Greaves");
    // IE, Nashor's and Guardian Angel each show up once (33%, above the core bar);
    // ties go to the item with more wins, then by name.
    expect(suggestion.core).toEqual(["Kraken Slayer", "Infinity Edge", "Nashor's Tooth"]);
    // Seen once each, below the two-game minimum for situational picks.
    expect(suggestion.situational).toEqual([]);
  });

  it("keeps items Data Dragon does not know, flagged", () => {
    const odd = [
      testProGame("g4", {
        blue: ["Malphite", "Zed", "Xerath", "Kai'Sa", "Lulu"],
        red: ["Soraka", "Draven", "Ezreal", "Caitlyn", "Karma"],
        items: { "Kai'Sa": ["Mystery Blade"] },
      }),
    ];
    const summary = summarizeProBuilds(
      odd,
      { champion: kaisa, condition: parseCondition("always") },
      registry,
      testItems,
    );
    expect(summary.items).toEqual([
      { name: "Mystery Blade", kind: "other", known: false, games: 1, wins: 1, ...noTimeline },
    ]);
  });
});

describe("summarizeProBuilds with timelines", () => {
  const min = (m: number, s = 0) => (m * 60 + s) * 1000;
  const buy = (itemId: string, at: number) => ({ itemId, at });
  const kaisa = (
    side: "blue" | "red",
    shopping: Pick<TimelineParticipant, "purchases" | "sales">,
  ) =>
    proTimelineSchema.parse({
      participants: [
        // Another player on the same side, to show the pro is found by champion.
        { side, index: 0, champion: "Malphite", purchases: [buy("3031", min(1))], sales: [] },
        { side, index: 3, champion: "Kaisa", ...shopping },
      ],
    });
  const timelines: ProTimelines = {
    g1: kaisa("blue", {
      purchases: [
        buy("1055", min(0, 5)), // Doran's Blade
        buy("2003", min(0, 6)), // Health Potion
        buy("6672", min(9)), // Kraken Slayer
        buy("1001", min(9, 1)), // Boots: a component, not part of the build order
        buy("3006", min(13)), // Berserker's Greaves
        buy("3115", min(20)), // Nashor's Tooth
      ],
      sales: [buy("1055", min(20))],
    }),
    // Kai'Sa was on red in g2.
    g2: kaisa("red", {
      purchases: [
        buy("1083", min(0, 10)), // Cull
        buy("2003", min(0, 11)),
        buy("3006", min(8)),
        buy("3026", min(9)), // Guardian Angel
        buy("6672", min(11)),
      ],
      sales: [buy("1083", min(15))],
    }),
  };
  const summary = summarizeProBuilds(
    games,
    { champion: championKey("Kaisa"), condition: parseCondition("always") },
    registry,
    testItems,
    timelines,
  );

  it("lists each game's finished items and boots in the order they were bought", () => {
    const [g1, g2, g3] = summary.games;
    expect(g1?.buildOrder).toEqual([
      { name: "Kraken Slayer", at: min(9) },
      { name: "Berserker's Greaves", at: min(13) },
      { name: "Nashor's Tooth", at: min(20) },
    ]);
    expect(g2?.buildOrder.map((b) => b.name)).toEqual([
      "Berserker's Greaves",
      "Guardian Angel",
      "Kraken Slayer",
    ]);
    expect(g3?.shopping).toBeUndefined();
    expect(summary.gamesWithTimeline).toBe(2);
  });

  it("counts items that were sold, such as starters and Cull", () => {
    expect(summary.games[0]?.sold).toEqual([{ name: "Doran's Blade", at: min(20) }]);
    const doransBlade = summary.items.find((i) => i.name === "Doran's Blade");
    expect(doransBlade).toMatchObject({ games: 1, sold: 1, averageSoldAt: min(20) });
    expect(summary.items.find((i) => i.name === "Cull")).toMatchObject({ games: 1, sold: 1 });
    // Used up in a recipe, never sold or kept: not counted.
    expect(summary.items.find((i) => i.name === "Boots")).toBeUndefined();
  });

  it("averages where each item falls in the build", () => {
    const kraken = summary.items.find((i) => i.name === "Kraken Slayer");
    expect(kraken?.order).toEqual({ games: 2, averageSlot: 2, averageAt: min(10) });
    expect(summary.items.find((i) => i.name === "Infinity Edge")?.order).toBeUndefined();
  });

  it("orders the suggested build by usual slot and picks the most common start", () => {
    expect(summary.suggestion).toMatchObject({
      ordered: true,
      // Greaves averages slot 1.5, Kraken 2, Nashor's 3; IE has no timeline data and goes last.
      buildOrder: ["Berserker's Greaves", "Kraken Slayer", "Nashor's Tooth", "Infinity Edge"],
      starter: ["Doran's Blade", "Health Potion"],
    });
    const set = itemSetFromSummary(summary, {
      champion: "Kai'Sa",
      condition: "always",
      source: "x",
    });
    expect(set.starter).toEqual(["Doran's Blade", "Health Potion"]);
    expect(set.core).toEqual(summary.suggestion.buildOrder);
    expect(set.notes).toContain("usual buy order");
  });
});

describe("proBotChampions", () => {
  it("lists bot lane champions, most played first", () => {
    expect(proBotChampions(games)).toEqual([
      { champion: "Kai'Sa", games: 3 },
      { champion: "Caitlyn", games: 2 },
      { champion: "Miss Fortune", games: 1 },
    ]);
  });
});

describe("itemSetFromSummary", () => {
  it("drafts an item set with boots first and a note about where it came from", () => {
    const summary = summarizeProBuilds(
      games,
      { champion: kaisa, condition: parseCondition('enemy_adc == "Caitlyn"') },
      registry,
      testItems,
    );
    const set = itemSetFromSummary(summary, {
      champion: "Kai'Sa",
      condition: 'enemy_adc == "Caitlyn"',
      source: "Worlds 2026",
    });
    expect(set).toMatchObject({
      name: 'Pro Kai\'Sa when enemy_adc == "Caitlyn"',
      champion: "Kai'Sa",
      starter: [],
      core: ["Berserker's Greaves", "Kraken Slayer", "Nashor's Tooth", "Guardian Angel"],
      situational: [],
    });
    expect(set.notes).toMatch(/^Suggested from 2 Worlds 2026 games \(1 won\)/);
    expect(set.id).toBeTruthy();
  });

  it("leaves the condition out of the name for 'always'", () => {
    const summary = summarizeProBuilds(
      games,
      { champion: kaisa, condition: parseCondition("always") },
      registry,
      testItems,
    );
    expect(
      itemSetFromSummary(summary, { champion: "Kai'Sa", condition: "always", source: "x" }).name,
    ).toBe("Pro Kai'Sa");
  });
});

describe("nextProSyncAt", () => {
  const now = new Date("2026-12-09T12:00:00.000Z");
  it("allows a sync when there has never been one", () => {
    expect(nextProSyncAt(undefined, now)).toBeUndefined();
  });
  it("waits one cooldown after the last sync", () => {
    expect(nextProSyncAt("2026-12-09T11:59:30.000Z", now)?.toISOString()).toBe(
      "2026-12-09T12:00:30.000Z",
    );
    expect(nextProSyncAt("2026-12-09T11:59:00.000Z", now)).toBeUndefined();
  });
});
