import { peakPhase, powerIndex, readLane, readLanes, teamCurve } from "./power";
import type { ChampionPower } from "./schema";

const power = (champion: string, lanePriority: number, early: number, mid: number, late: number) =>
  ({ id: champion, champion, lanePriority, early, mid, late, notes: "" }) satisfies ChampionPower;

const powerOf = powerIndex([
  power("Kayle", 1, 1, 3, 5),
  power("Darius", 4, 5, 4, 2),
  power("Caitlyn", 5, 5, 4, 3),
  power("Jinx", 2, 2, 4, 5),
  power("Orianna", 3, 3, 4, 4),
  power("Syndra", 4, 3, 4, 4),
]);

describe("powerIndex", () => {
  it("finds champions however the name is typed", () => {
    expect(powerOf("kayle")?.late).toBe(5);
    expect(powerOf("")).toBeUndefined();
    expect(powerOf("Teemo")).toBeUndefined();
  });
});

describe("readLane", () => {
  it("calls out Kayle into Darius from both phase gaps and the swing between them", () => {
    const lane = readLane("top", "Kayle", "Darius", powerOf);
    expect(lane.gaps).toEqual({ lanePriority: -3, early: -4, mid: -1, late: 3 });
    expect(lane.callouts).toEqual([
      "Darius has lane priority (4 vs 1)",
      "Darius much stronger early (5 vs 1)",
      "Kayle much stronger late (5 vs 2)",
      "Darius must win before late; Kayle plays safe and scales",
    ]);
  });

  it("says nothing about an even lane", () => {
    expect(readLane("mid", "Orianna", "Syndra", powerOf).callouts).toEqual([]);
  });

  it("leaves gaps unset until both champions have scores", () => {
    const lane = readLane("top", "Kayle", "", powerOf);
    expect(lane.bluePower).toBeDefined();
    expect(lane.gaps).toBeUndefined();
    expect(lane.callouts).toEqual([]);
  });
});

describe("readLanes", () => {
  it("reads every lane in board order", () => {
    const lanes = readLanes(
      { blue: ["Kayle", "", "Orianna", "Caitlyn", ""], red: ["Darius", "", "Syndra", "Jinx", ""] },
      powerOf,
    );
    expect(lanes.map((l) => l.position)).toEqual(["top", "jungle", "mid", "bot", "support"]);
    expect(lanes[3]?.callouts).toContain("Caitlyn much stronger early (5 vs 2)");
  });
});

describe("teamCurve and peakPhase", () => {
  it("averages the champions with scores and finds the peak", () => {
    const curve = teamCurve(["Caitlyn", "Darius", "", "Teemo"], powerOf);
    expect(curve).toEqual({ scores: { early: 5, mid: 4, late: 2.5 }, counted: 2 });
    expect(peakPhase(curve)).toBe("early");
  });

  it("has no peak when the curve is flat or empty", () => {
    expect(peakPhase(teamCurve(["Orianna"], powerOf))).toBeUndefined();
    expect(peakPhase(teamCurve([], powerOf))).toBeUndefined();
  });
});
