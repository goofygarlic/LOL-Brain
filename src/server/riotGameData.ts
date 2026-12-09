import { z } from "zod";
import {
  type ItemEvent,
  MAP_SIDES,
  shoppingByParticipant,
  type TimelineParticipant,
} from "../core";

/**
 * Reads the two JSON documents Riot publishes for each pro game, as
 * Leaguepedia stores them: the stats (who played what, on which team) and
 * the timeline (every event, including each item bought, sold or undone).
 *
 * Riot's match-v5 format sometimes wraps everything in an `info` object and
 * sometimes not, so both shapes are accepted. Only the fields used here are
 * validated; everything else is ignored.
 */

const participantSchema = z.object({
  participantId: z.number().int(),
  teamId: z.number().int(),
  championName: z.string().default(""),
});
const statsBodySchema = z.object({ participants: z.array(participantSchema) });
const statsSchema = z.union([statsBodySchema, z.object({ info: statsBodySchema })]);

const eventSchema = z.object({
  type: z.string(),
  timestamp: z.number(),
  participantId: z.number().int().optional(),
  itemId: z.number().int().optional(),
  beforeId: z.number().int().optional(),
  afterId: z.number().int().optional(),
});
const timelineBodySchema = z.object({
  frames: z.array(z.object({ events: z.array(eventSchema).default([]) })),
});
const timelineSchema = z.union([timelineBodySchema, z.object({ info: timelineBodySchema })]);

const BLUE_TEAM_ID = 100;

export function participantsFromRiotData(stats: unknown, timeline: unknown): TimelineParticipant[] {
  const parsedStats = statsSchema.parse(stats);
  const participants =
    "info" in parsedStats ? parsedStats.info.participants : parsedStats.participants;
  const parsedTimeline = timelineSchema.parse(timeline);
  const frames = "info" in parsedTimeline ? parsedTimeline.info.frames : parsedTimeline.frames;

  const shopping = shoppingByParticipant(frames.flatMap((f) => f.events.flatMap(toItemEvent)));

  const result: TimelineParticipant[] = [];
  for (const side of MAP_SIDES) {
    const team = participants
      .filter((p) => (p.teamId === BLUE_TEAM_ID) === (side === "blue"))
      .sort((a, b) => a.participantId - b.participantId);
    team.slice(0, 5).forEach((p, index) => {
      const { purchases, sales } = shopping.get(p.participantId) ?? { purchases: [], sales: [] };
      result.push({ side, index, champion: p.championName, purchases, sales });
    });
  }
  return result;
}

function toItemEvent(event: z.infer<typeof eventSchema>): ItemEvent[] {
  const { type, timestamp, participantId, itemId, beforeId, afterId } = event;
  if (participantId === undefined) return [];
  if ((type === "ITEM_PURCHASED" || type === "ITEM_SOLD") && itemId !== undefined) {
    return [{ type, participantId, itemId, timestamp }];
  }
  if (type === "ITEM_UNDO") {
    return [{ type, participantId, beforeId: beforeId ?? 0, afterId: afterId ?? 0, timestamp }];
  }
  return [];
}
