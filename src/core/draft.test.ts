import {
  boardFromMatchup,
  clickSlot,
  EMPTY_BOARD,
  matchupFromBoard,
  placeChampion,
  type SlotRef,
  swapSlots,
} from "./draft";
import { EMPTY_MATCHUP, type Matchup } from "./matchup";

const blue = (index: number): SlotRef => ({ side: "blue", index });
const red = (index: number): SlotRef => ({ side: "red", index });

const matchup: Matchup = {
  side: "blue",
  myChampion: "Kai'Sa",
  mySupport: "Lulu",
  otherAllies: ["Malphite", "", "Ahri"],
  enemyAdc: "Caitlyn",
  enemySupport: "Leona",
  otherEnemies: ["Darius", "Lee Sin", "Zed"],
};

describe("boardFromMatchup / matchupFromBoard", () => {
  it("puts your bot lane in slots 4 and 5 of your side", () => {
    const board = boardFromMatchup(matchup);
    expect(board.blue).toEqual(["Malphite", "", "Ahri", "Kai'Sa", "Lulu"]);
    expect(board.red).toEqual(["Darius", "Lee Sin", "Zed", "Caitlyn", "Leona"]);
  });

  it("mirrors the teams when you are on red side", () => {
    const board = boardFromMatchup({ ...matchup, side: "red" });
    expect(board.red[3]).toBe("Kai'Sa");
    expect(board.blue[3]).toBe("Caitlyn");
  });

  it("round-trips", () => {
    for (const side of ["blue", "red"] as const) {
      const m = { ...matchup, side };
      expect(matchupFromBoard(boardFromMatchup(m), side)).toEqual(m);
    }
  });

  it("pads short or empty matchups to five slots", () => {
    expect(boardFromMatchup(EMPTY_MATCHUP)).toEqual(EMPTY_BOARD);
  });

  it("switching sides keeps the teams and swaps which one is yours", () => {
    const board = boardFromMatchup(matchup);
    const flipped = matchupFromBoard(board, "red");
    expect(flipped.myChampion).toBe("Caitlyn");
    expect(flipped.enemyAdc).toBe("Kai'Sa");
  });
});

describe("placeChampion", () => {
  it("moves a champion that is already on the board instead of duplicating it", () => {
    const board = placeChampion(placeChampion(EMPTY_BOARD, blue(3), "Kai'Sa"), red(3), "kaisa");
    expect(board.blue[3]).toBe("");
    expect(board.red[3]).toBe("kaisa");
  });
});

describe("swapSlots", () => {
  it("swaps across teams, including into an empty slot", () => {
    const board = placeChampion(EMPTY_BOARD, blue(0), "Zed");
    expect(swapSlots(board, blue(0), red(2))).toMatchObject({
      blue: ["", "", "", "", ""],
      red: ["", "", "Zed", "", ""],
    });
  });
});

describe("clickSlot", () => {
  const filled = placeChampion(placeChampion(EMPTY_BOARD, blue(3), "Jinx"), red(4), "Thresh");

  it("places the selected champion and clears the selection", () => {
    const result = clickSlot(EMPTY_BOARD, { kind: "champion", name: "Jinx" }, blue(3));
    expect(result.board.blue[3]).toBe("Jinx");
    expect(result.selection).toBeUndefined();
  });

  it("selects a filled slot, then swaps it with the next slot clicked", () => {
    const first = clickSlot(filled, undefined, blue(3));
    expect(first.selection).toEqual({ kind: "slot", slot: blue(3) });
    const second = clickSlot(first.board, first.selection, red(4));
    expect(second.board.blue[3]).toBe("Thresh");
    expect(second.board.red[4]).toBe("Jinx");
    expect(second.selection).toBeUndefined();
  });

  it("deselects when the selected slot is clicked again", () => {
    const result = clickSlot(filled, { kind: "slot", slot: blue(3) }, blue(3));
    expect(result).toEqual({ board: filled, selection: undefined });
  });

  it("does nothing on an empty slot with nothing selected", () => {
    expect(clickSlot(filled, undefined, blue(0))).toEqual({ board: filled, selection: undefined });
  });
});
