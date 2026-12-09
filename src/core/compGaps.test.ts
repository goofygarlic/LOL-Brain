import {
  compGaps,
  proMinimum,
  proPickCounts,
  proTargetStats,
  shareAtLeast,
  suggestPicks,
  targetCount,
  targetsFromPro,
} from "./compGaps";
import { championKey } from "./champions";
import { compTargetSchema, type CompTarget } from "./schema";
import { testProGame, testRegistry } from "./testing";
import type { Position } from "./positions";

const registry = testRegistry();
const tagsOf = (name: string) => registry.tagsOf(name);

const target = (name: string, tags: CompTarget["tags"], min: number): CompTarget =>
  compTargetSchema.parse({ id: name, name, tags, min });

const heavyCc = target("Heavy CC", ["heavy_cc"], 2);
const magic = target("Magic damage", ["ap", "hybrid"], 1);
const assassin = target("Assassin", ["assassin"], 1);

// Lanes for the test champions, standing in for the real lane list.
const LANES: Record<string, Position[]> = {
  Malphite: ["top"],
  Zed: ["mid"],
  Xerath: ["mid", "support"],
  "Kai'Sa": ["bot"],
  Caitlyn: ["bot"],
  Leona: ["support"],
  Nautilus: ["support"],
  Karma: ["support", "mid"],
};
const positionsOf = (name: string) => LANES[name] ?? [];

describe("targetCount", () => {
  it("counts champions with any of the target's tags, skipping empty slots", () => {
    expect(targetCount(["Malphite", "", "Zed", "Kai'Sa", "Leona"], magic, tagsOf)).toBe(3);
    expect(targetCount(["", "", "", "", ""], magic, tagsOf)).toBe(0);
  });
});

describe("compGaps", () => {
  it("lists only the targets the team falls short of", () => {
    const gaps = compGaps(["", "", "Zed", "Caitlyn", "Leona"], [heavyCc, magic, assassin], tagsOf);
    expect(gaps.map((g) => [g.target.name, g.have, g.need])).toEqual([["Heavy CC", 1, 2]]);
  });

  it("ignores switched-off, empty and zero targets", () => {
    const off = { ...heavyCc, enabled: false };
    const noTags = target("Nothing", [], 1);
    const zero = target("Zero", ["poke"], 0);
    expect(compGaps(["", "", "", "", ""], [off, noTags, zero], tagsOf)).toEqual([]);
  });
});

describe("suggestPicks", () => {
  const team = ["", "", "", "Caitlyn", ""];
  const gaps = compGaps(team, [heavyCc, magic], tagsOf);
  const suggest = (picked: string[] = [], proPicks = new Map<string, number>()) =>
    suggestPicks({
      team,
      gaps,
      candidates: Object.keys(LANES),
      picked: new Set(picked.map(championKey)),
      tagsOf,
      positionsOf,
      proPicks,
    });

  it("suggests champions for open lanes only, best fit first", () => {
    const result = suggest();
    expect(result.has("bot")).toBe(false);
    expect(result.get("top")?.map((s) => s.champion)).toEqual(["Malphite"]);
    // Leona and Nautilus fill both gaps; Karma and Xerath only magic damage.
    expect(result.get("support")?.map((s) => [s.champion, s.fills.length])).toEqual([
      ["Leona", 2],
      ["Nautilus", 2],
      ["Karma", 1],
      ["Xerath", 1],
    ]);
  });

  it("breaks ties by pro picks in that lane", () => {
    const result = suggest([], new Map([[`${championKey("Nautilus")}|support`, 3]]));
    expect(result.get("support")?.[0]?.champion).toBe("Nautilus");
  });

  it("never suggests a champion already on the board", () => {
    expect(
      suggest(["Leona"])
        .get("support")
        ?.map((s) => s.champion),
    ).not.toContain("Leona");
  });

  it("suggests nothing when there are no gaps", () => {
    const none = suggestPicks({
      team,
      gaps: [],
      candidates: Object.keys(LANES),
      picked: new Set(),
      tagsOf,
      positionsOf,
    });
    expect(none.size).toBe(0);
  });
});

describe("pro comps", () => {
  // Blue wins every game; its comps carry 2 Heavy CC twice and 1 once.
  const games = [
    testProGame("1", {
      blue: ["Malphite", "", "Zed", "Caitlyn", "Leona"],
      red: ["", "", "Zed", "Caitlyn", "Karma"],
    }),
    testProGame("2", {
      blue: ["Malphite", "", "Xerath", "Kai'Sa", "Nautilus"],
      red: ["", "", "Xerath", "Caitlyn", "Karma"],
    }),
    testProGame("3", {
      blue: ["", "", "Zed", "Caitlyn", "Leona"],
      red: ["Malphite", "", "Zed", "Caitlyn", "Karma"],
    }),
  ];

  it("splits each target's counts by winners and losers", () => {
    const [stats] = proTargetStats(games, [heavyCc], tagsOf);
    expect(stats?.winners).toEqual([0, 1, 2, 0, 0, 0]);
    expect(stats?.losers).toEqual([2, 1, 0, 0, 0, 0]);
  });

  it("measures the share of comps at or above a count", () => {
    expect(shareAtLeast([0, 1, 2, 0, 0, 0], 2)).toBeCloseTo(2 / 3);
    expect(shareAtLeast([0, 0, 0, 0, 0, 0], 1)).toBe(0);
  });

  it("sets each minimum to what most winning comps reached", () => {
    const [stats] = proTargetStats(games, [heavyCc], tagsOf);
    if (!stats) throw new Error("no stats");
    expect(proMinimum(stats, 0.6)).toBe(2);
    expect(proMinimum(stats, 0.9)).toBe(1);
  });

  it("keeps names, tags and switches when filling from pro comps", () => {
    const off = { ...magic, enabled: false, notes: "mine" };
    const [filled] = targetsFromPro([off], games, tagsOf);
    expect(filled).toMatchObject({ name: "Magic damage", enabled: false, notes: "mine" });
  });

  it("leaves targets alone with no games", () => {
    expect(targetsFromPro([heavyCc], [], tagsOf)).toEqual([heavyCc]);
  });

  it("counts pro picks by champion and lane", () => {
    const counts = proPickCounts(games);
    expect(counts.get(`${championKey("Caitlyn")}|bot`)).toBe(5);
    expect(counts.get(`${championKey("Karma")}|support`)).toBe(3);
  });
});
