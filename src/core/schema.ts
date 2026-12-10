import { z } from "zod";
import { MANUAL_TAGS } from "./tags";

/**
 * Schemas for the tables you edit. Every table is a list of flat rows so it
 * maps cleanly to a spreadsheet grid and to CSV. Champion and item names are
 * stored as you type them and resolved against Data Dragon when displayed.
 */

/**
 * Text cells may be blank, like in a spreadsheet: half-filled rows save fine
 * and are simply skipped by the rule engine and note lookup until complete.
 */
const id = z
  .string()
  .min(1)
  .default(() => crypto.randomUUID());
const text = z.string().default("");
const nameList = z.array(z.string().min(1)).default([]);

export const championTagRowSchema = z.object({
  id,
  champion: text,
  tags: z.array(z.enum(MANUAL_TAGS)).default([]),
  notes: text,
});

export const itemSetSchema = z.object({
  id,
  name: text,
  champion: text,
  starter: nameList,
  core: nameList,
  situational: nameList,
  notes: text,
});

export const buildRuleSchema = z.object({
  id,
  /** Champion this rule applies to. Empty means any champion. */
  champion: text,
  /** A condition in the rule language, e.g. `enemy.count(ranged) >= 3`. */
  condition: text,
  /** Name of the item set to show when the condition matches. */
  itemSet: text,
  priority: z.number().int().default(0),
  enabled: z.boolean().default(true),
});

export const NOTE_KEY_FIELDS = ["myChampion", "mySupport", "enemyAdc", "enemySupport"] as const;
export type NoteKeyField = (typeof NOTE_KEY_FIELDS)[number];

export const matchupNoteSchema = z.object({
  id,
  /** Key fields: empty means "any", so a note with only enemyAdc set covers every lane vs that ADC. */
  myChampion: text,
  mySupport: text,
  enemyAdc: text,
  enemySupport: text,
  levelOneTwo: text,
  allInWindows: text,
  dangerAbilities: text,
  recallTiming: text,
  waveGoal: text,
  difficulty: z.number().int().min(1).max(5).nullable().default(null),
  status: z.enum(["mine", "draft"]).default("mine"),
});

/**
 * What a complete team comp needs, e.g. "Heavy CC: at least 2". A champion
 * counts toward a target if it has any of the target's tags.
 */
export const compTargetSchema = z.object({
  id,
  enabled: z.boolean().default(true),
  name: text,
  tags: z.array(z.enum(MANUAL_TAGS)).default([]),
  /** 0 means the target is never a gap. */
  min: z.number().int().min(0).max(5).default(1),
  notes: text,
});

/** A 1-5 score, 1 weak and 5 strong. New rows start at an even 3. */
const score = z.number().int().min(1).max(5).default(3);

/**
 * How strong a champion is in lane and at each point of the game. Used to
 * read lane matchups on the draft board, e.g. Kayle (early 1) into Darius (early 5).
 */
export const championPowerSchema = z.object({
  id,
  champion: text,
  /** Can push the wave and move first: to river, to dragon, to a skirmish. */
  lanePriority: score,
  /** Levels 1-6, up to about 14 minutes. */
  early: score,
  /** About 14 to 25 minutes: first objectives and grouped fights. */
  mid: score,
  /** 25 minutes on, full build. */
  late: score,
  notes: text,
});

export type ChampionTagRow = z.infer<typeof championTagRowSchema>;
export type ItemSet = z.infer<typeof itemSetSchema>;
export type BuildRule = z.infer<typeof buildRuleSchema>;
export type MatchupNote = z.infer<typeof matchupNoteSchema>;
export type CompTarget = z.infer<typeof compTargetSchema>;
export type ChampionPower = z.infer<typeof championPowerSchema>;

/** Registry of every editable table. Adding a table starts here. */
export const TABLES = {
  championTags: z.array(championTagRowSchema),
  itemSets: z.array(itemSetSchema),
  buildRules: z.array(buildRuleSchema),
  matchupNotes: z.array(matchupNoteSchema),
  compTargets: z.array(compTargetSchema),
  championPower: z.array(championPowerSchema),
} as const;

export type TableName = keyof typeof TABLES;
export type TableRows = { [K in TableName]: z.infer<(typeof TABLES)[K]> };

export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

export function isTableName(value: string): value is TableName {
  return Object.hasOwn(TABLES, value);
}
