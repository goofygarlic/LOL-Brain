import { championKey } from "./champions";
import { parseCondition } from "./condition";
import { itemKind } from "./items";
import { itemSetFromSummary, proBotChampions, summarizeProBuilds } from "./proBuilds";
import { matchupFor, nextProSyncAt, perspectivesFor, type ProPerspective } from "./proGames";
import { testFindItem, testProGame, testRegistry } from "./testing";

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

describe("summarizeProBuilds", () => {
  const summarize = (condition: string) =>
    summarizeProBuilds(
      games,
      { champion: kaisa, condition: parseCondition(condition) },
      registry,
      testFindItem,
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
      { name: "Berserker's Greaves", kind: "boots", known: true, games: 3, wins: 2 },
      { name: "Kraken Slayer", kind: "completed", known: true, games: 3, wins: 2 },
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
      testFindItem,
    );
    expect(summary.items).toEqual([
      { name: "Mystery Blade", kind: "other", known: false, games: 1, wins: 1 },
    ]);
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
      testFindItem,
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
      testFindItem,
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
