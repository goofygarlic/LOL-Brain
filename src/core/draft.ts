import { championKey } from "./champions";
import { type Matchup, matchupSchema, type MapSide, MAP_SIDES } from "./matchup";
import { POSITIONS, type Position } from "./positions";

/**
 * The draft board: two teams of five slots. It is a different view of the
 * same Matchup the rule engine reads, so build rules and matchup notes work
 * unchanged.
 *
 * Slot order is lane order (1 top, 2 jungle, 3 mid, 4 bot, 5 support). On
 * your side, slot 4 is you and slot 5 is your support; on the other side,
 * slot 4 is the enemy ADC and slot 5 the enemy support.
 */

export const TEAM_SIZE = POSITIONS.length;

/** Champion names per slot; "" is an empty slot. Always TEAM_SIZE long. */
export type Team = readonly string[];
export type Board = Readonly<Record<MapSide, Team>>;

export interface SlotRef {
  side: MapSide;
  /** 0-based; the slot's lane is POSITIONS[index]. */
  index: number;
}

export const EMPTY_BOARD: Board = { blue: emptyTeam(), red: emptyTeam() };

function emptyTeam(): string[] {
  return Array.from({ length: TEAM_SIZE }, () => "");
}

export function otherSide(side: MapSide): MapSide {
  return side === "blue" ? "red" : "blue";
}

export function positionOf(slot: SlotRef): Position {
  return POSITIONS[slot.index] as Position;
}

export function slotLabel(slot: SlotRef): string {
  return `${slot.side === "blue" ? "B" : "R"}${slot.index + 1}`;
}

export function sameSlot(a: SlotRef, b: SlotRef): boolean {
  return a.side === b.side && a.index === b.index;
}

/** Lays a matchup out on the board, with your team on `matchup.side`. */
export function boardFromMatchup(matchup: Matchup): Board {
  const pad = (names: readonly string[]) => emptyTeam().map((_, i) => names[i] ?? "");
  const mine = pad([...matchup.otherAllies.slice(0, 3), matchup.myChampion, matchup.mySupport]);
  const theirs = pad([...matchup.otherEnemies.slice(0, 3), matchup.enemyAdc, matchup.enemySupport]);
  return matchup.side === "blue" ? { blue: mine, red: theirs } : { blue: theirs, red: mine };
}

/** The inverse of boardFromMatchup: reads the lane fields back out of the slots. */
export function matchupFromBoard(board: Board, side: MapSide): Matchup {
  const mine = board[side];
  const theirs = board[otherSide(side)];
  return matchupSchema.parse({
    side,
    myChampion: mine[3],
    mySupport: mine[4],
    otherAllies: mine.slice(0, 3),
    enemyAdc: theirs[3],
    enemySupport: theirs[4],
    otherEnemies: theirs.slice(0, 3),
  });
}

function withSlot(board: Board, slot: SlotRef, name: string): Board {
  const team = [...board[slot.side]];
  team[slot.index] = name;
  return { ...board, [slot.side]: team };
}

export function championAt(board: Board, slot: SlotRef): string {
  return board[slot.side][slot.index] ?? "";
}

/** Where a champion already sits on the board, if anywhere. */
export function findChampion(board: Board, name: string): SlotRef | undefined {
  const key = championKey(name);
  for (const side of MAP_SIDES) {
    const index = board[side].findIndex((n) => n !== "" && championKey(n) === key);
    if (index !== -1) return { side, index };
  }
  return undefined;
}

/**
 * Puts a champion in a slot. A champion can only be picked once per game, so
 * if it is already elsewhere on the board it moves rather than duplicates.
 */
export function placeChampion(board: Board, slot: SlotRef, name: string): Board {
  const existing = findChampion(board, name);
  const cleared = existing ? withSlot(board, existing, "") : board;
  return withSlot(cleared, slot, name);
}

export function clearSlot(board: Board, slot: SlotRef): Board {
  return withSlot(board, slot, "");
}

/** Swaps two slots' contents; works within a team and across teams. */
export function swapSlots(board: Board, a: SlotRef, b: SlotRef): Board {
  const atA = championAt(board, a);
  const atB = championAt(board, b);
  return withSlot(withSlot(board, a, atB), b, atA);
}

/** What the next click on a slot will act on. */
export type Selection =
  { kind: "champion"; name: string } | { kind: "slot"; slot: SlotRef } | undefined;

/**
 * The click flow for a slot, as one pure function so it is easy to test:
 * - a champion is selected in the grid: place it here.
 * - another filled slot is selected: swap the two.
 * - nothing is selected and this slot is filled: select it, ready to swap.
 * - clicking the selected slot again deselects it.
 */
export function clickSlot(
  board: Board,
  selection: Selection,
  slot: SlotRef,
): { board: Board; selection: Selection } {
  if (selection?.kind === "champion") {
    return { board: placeChampion(board, slot, selection.name), selection: undefined };
  }
  if (selection?.kind === "slot") {
    if (sameSlot(selection.slot, slot)) return { board, selection: undefined };
    return { board: swapSlots(board, selection.slot, slot), selection: undefined };
  }
  if (championAt(board, slot) !== "") return { board, selection: { kind: "slot", slot } };
  return { board, selection: undefined };
}
