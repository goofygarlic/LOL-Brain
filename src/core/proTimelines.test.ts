import { formatGameTime, type ItemEvent, shopVisits, shoppingByParticipant } from "./proTimelines";

const bought = (participantId: number, itemId: number, timestamp: number): ItemEvent => ({
  type: "ITEM_PURCHASED",
  participantId,
  itemId,
  timestamp,
});
const sold = (participantId: number, itemId: number, timestamp: number): ItemEvent => ({
  type: "ITEM_SOLD",
  participantId,
  itemId,
  timestamp,
});
const undo = (participantId: number, beforeId: number, afterId: number, timestamp: number) =>
  ({ type: "ITEM_UNDO", participantId, beforeId, afterId, timestamp }) as const;

describe("shoppingByParticipant", () => {
  it("keeps each player's purchases and sales in time order", () => {
    const result = shoppingByParticipant([
      sold(4, 1055, 900_000),
      bought(4, 1055, 5_000),
      bought(9, 1083, 6_000),
    ]);
    expect(result.get(4)).toEqual({
      purchases: [{ itemId: "1055", at: 5_000 }],
      sales: [{ itemId: "1055", at: 900_000 }],
    });
    expect(result.get(9)?.purchases).toEqual([{ itemId: "1083", at: 6_000 }]);
  });

  it("drops undone purchases and undone sales", () => {
    const result = shoppingByParticipant([
      bought(4, 1055, 1_000),
      bought(4, 1036, 2_000),
      undo(4, 1036, 0, 3_000), // bought a Long Sword by mistake
      sold(4, 1055, 4_000),
      undo(4, 0, 1055, 5_000), // and sold the Doran's Blade by mistake
    ]);
    expect(result.get(4)).toEqual({ purchases: [{ itemId: "1055", at: 1_000 }], sales: [] });
  });
});

describe("shopVisits", () => {
  it("groups purchases and sales made close together into one visit", () => {
    expect(
      shopVisits({
        purchases: [
          { itemId: "1055", at: 0 },
          { itemId: "2003", at: 1_000 },
          { itemId: "6672", at: 540_000 },
        ],
        sales: [{ itemId: "1055", at: 545_000 }],
      }),
    ).toEqual([
      { at: 0, bought: ["1055", "2003"], sold: [] },
      { at: 540_000, bought: ["6672"], sold: ["1055"] },
    ]);
  });
});

describe("formatGameTime", () => {
  it.each([
    [0, "0:00"],
    [65_400, "1:05"],
    [1_234_000, "20:34"],
  ])("%d ms is %s", (ms, text) => {
    expect(formatGameTime(ms)).toBe(text);
  });
});
