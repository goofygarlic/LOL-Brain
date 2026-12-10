import { timelineFromRiotData } from "./riotGameData";

const participants = Array.from({ length: 10 }, (_, i) => ({
  participantId: i + 1,
  teamId: i < 5 ? 100 : 200,
  championName: i === 3 ? "Kaisa" : `Champ${i + 1}`,
  kills: 3, // extra fields are ignored
}));

const frames = [
  {
    timestamp: 0,
    events: [
      { type: "ITEM_PURCHASED", participantId: 4, itemId: 1055, timestamp: 2_000 },
      { type: "WARD_PLACED", creatorId: 4, timestamp: 3_000 },
      { type: "ITEM_PURCHASED", participantId: 9, itemId: 1083, timestamp: 2_500 },
    ],
  },
  {
    timestamp: 60_000,
    events: [{ type: "ITEM_SOLD", participantId: 4, itemId: 1055, timestamp: 900_000 }],
    participantFrames: { "4": { totalGold: 900 }, "9": { totalGold: 700, level: 2 } },
  },
];

describe("timelineFromRiotData", () => {
  it.each([
    ["flat", { participants }, { frames }],
    ["wrapped in info", { info: { participants } }, { info: { frames } }],
  ])("reads purchases, sales and gold per player (%s)", (_, stats, timeline) => {
    const { format, durationMs, participants: result } = timelineFromRiotData(stats, timeline);
    expect(format).toBe(2);
    expect(durationMs).toBe(60_000);
    expect(result).toHaveLength(10);
    expect(result[3]).toEqual({
      side: "blue",
      index: 3,
      champion: "Kaisa",
      purchases: [{ itemId: "1055", at: 2_000 }],
      sales: [{ itemId: "1055", at: 900_000 }],
      goldByMinute: [0, 900],
    });
    expect(result[8]).toMatchObject({
      side: "red",
      index: 3,
      purchases: [{ itemId: "1083", at: 2_500 }],
      goldByMinute: [0, 700],
    });
  });

  it("rejects data in an unknown shape", () => {
    expect(() => timelineFromRiotData({ players: [] }, { frames })).toThrow();
  });
});
