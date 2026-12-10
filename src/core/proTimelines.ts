import { z } from "zod";
import { MAP_SIDES } from "./matchup";

/**
 * Item purchases and sales from Riot's game timelines, which Leaguepedia
 * keeps for pro games, plus each player's gold minute by minute and the game
 * length. Only those are stored: a full timeline is over a megabyte, what we
 * keep of one game is a few kilobytes.
 *
 * A game's timeline never changes, so each one is downloaded once and kept,
 * unless the app starts keeping more of it (see PRO_TIMELINE_FORMAT).
 */

/**
 * What the app keeps from each timeline. Raise it when a new field is read
 * from Riot's data, and the next sync downloads older timelines once more.
 * 1: purchases and sales. 2: adds gold per minute and game length.
 */
export const PRO_TIMELINE_FORMAT = 2;

/** One item bought or sold. */
export const purchaseSchema = z.object({
  /** Data Dragon item id, e.g. "3006". */
  itemId: z.string(),
  /** Game time in milliseconds. */
  at: z.number(),
});

export const timelineParticipantSchema = z.object({
  side: z.enum(MAP_SIDES),
  /** 0-4 within the team, in the order Riot lists players (normally top to support). */
  index: z.number().int().min(0).max(4),
  /** Riot's champion id, e.g. "Kaisa" or "MonkeyKing". Empty if the stats page had none. */
  champion: z.string(),
  purchases: z.array(purchaseSchema),
  /** Items sold back to the shop, e.g. a starter item or Cull late in lane. */
  sales: z.array(purchaseSchema).default([]),
  /** Total gold earned at each minute: goldByMinute[15] is gold at 15:00. Empty before format 2. */
  goldByMinute: z.array(z.number()).default([]),
});

export const proTimelineSchema = z.object({
  /** Timelines saved before formats were recorded are format 1. */
  format: z.number().int().default(1),
  /** Game length in milliseconds, from the last timeline frame. 0 when unknown. */
  durationMs: z.number().default(0),
  participants: z.array(timelineParticipantSchema),
});

export const proTimelinesFileSchema = z.object({
  /** Keyed by Leaguepedia game id, the same id as ProGame.id. */
  timelines: z.record(z.string(), proTimelineSchema),
});

export type Purchase = z.infer<typeof purchaseSchema>;
export type TimelineParticipant = z.infer<typeof timelineParticipantSchema>;
export type ProTimeline = z.infer<typeof proTimelineSchema>;
export type ProTimelines = Record<string, ProTimeline>;

/** True when a saved timeline has everything this version of the app reads. */
export function isTimelineCurrent(timeline: ProTimeline | undefined): boolean {
  return timeline !== undefined && timeline.format >= PRO_TIMELINE_FORMAT;
}

/** The timeline events that matter for purchases. Riot sends many more kinds. */
export type ItemEvent =
  | {
      type: "ITEM_PURCHASED" | "ITEM_SOLD";
      participantId: number;
      itemId: number;
      timestamp: number;
    }
  | {
      type: "ITEM_UNDO";
      participantId: number;
      beforeId: number;
      afterId: number;
      timestamp: number;
    };

export interface Shopping {
  purchases: Purchase[];
  sales: Purchase[];
}

/**
 * Each participant's purchases and sales, with undone ones removed. Riot logs
 * an undone purchase as ITEM_UNDO with the item in `beforeId` and 0 in
 * `afterId`, and an undone sale the other way round.
 */
export function shoppingByParticipant(events: readonly ItemEvent[]): Map<number, Shopping> {
  const result = new Map<number, Shopping>();
  const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp);
  for (const event of sorted) {
    const shopping = result.get(event.participantId) ?? { purchases: [], sales: [] };
    result.set(event.participantId, shopping);
    switch (event.type) {
      case "ITEM_PURCHASED":
        shopping.purchases.push({ itemId: String(event.itemId), at: event.timestamp });
        break;
      case "ITEM_SOLD":
        shopping.sales.push({ itemId: String(event.itemId), at: event.timestamp });
        break;
      case "ITEM_UNDO":
        if (event.beforeId !== 0) removeLast(shopping.purchases, event.beforeId);
        else if (event.afterId !== 0) removeLast(shopping.sales, event.afterId);
        break;
    }
  }
  return result;
}

function removeLast(list: Purchase[], itemId: number): void {
  const index = list.findLastIndex((p) => p.itemId === String(itemId));
  if (index !== -1) list.splice(index, 1);
}

/** Purchases this close together count as one visit to the shop. */
export const SHOP_VISIT_GAP_MS = 30_000;

export interface ShopVisit {
  /** Game time of the first purchase or sale in the visit. */
  at: number;
  bought: string[];
  sold: string[];
}

/** Groups shopping into visits to the shop: the starting items, then each recall. */
export function shopVisits({ purchases, sales }: Shopping): ShopVisit[] {
  const events = [
    ...purchases.map((p) => ({ ...p, sold: false })),
    ...sales.map((p) => ({ ...p, sold: true })),
  ].sort((a, b) => a.at - b.at);

  const visits: ShopVisit[] = [];
  let lastAt = -Infinity;
  for (const event of events) {
    let visit = visits.at(-1);
    if (!visit || event.at - lastAt > SHOP_VISIT_GAP_MS) {
      visit = { at: event.at, bought: [], sold: [] };
      visits.push(visit);
    }
    (event.sold ? visit.sold : visit.bought).push(event.itemId);
    lastAt = event.at;
  }
  return visits;
}

/** "14:05" from milliseconds of game time. */
export function formatGameTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
