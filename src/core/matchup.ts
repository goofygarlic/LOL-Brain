import { z } from "zod";
import { type ChampionKey, type ChampionRegistry } from "./champions";
import type { EvaluationContext } from "./condition";
import type { CompTag } from "./tags";

/**
 * Blue side picks first and sits bottom-left on the map; red is top-right.
 * (Not the same as a rule condition's Side, which is "ally" or "enemy".)
 */
export const MAP_SIDES = ["blue", "red"] as const;
export type MapSide = (typeof MAP_SIDES)[number];

/** What you enter on the matchup screen (later: what champ select detects). */
export const matchupSchema = z.object({
  /** Which side your team is on. Saved matchups from before the draft board default to blue. */
  side: z.enum(MAP_SIDES).default("blue"),
  myChampion: z.string().default(""),
  mySupport: z.string().default(""),
  enemyAdc: z.string().default(""),
  enemySupport: z.string().default(""),
  /** The other three enemies (top, jungle, mid). */
  otherEnemies: z.array(z.string()).default([]),
  /** Your other three teammates. */
  otherAllies: z.array(z.string()).default([]),
});

export type Matchup = z.infer<typeof matchupSchema>;

export const EMPTY_MATCHUP: Matchup = matchupSchema.parse({});

/** Turns the names on the matchup screen into the context rule conditions are checked against. */
export function buildEvaluationContext(
  matchup: Matchup,
  registry: ChampionRegistry,
): EvaluationContext {
  const key = (name: string) => (name.trim() ? registry.keyOf(name) : undefined);
  const keys = (names: readonly string[]) =>
    names.map(key).filter((k): k is ChampionKey => k !== undefined);

  const slots: EvaluationContext["slots"] = {};
  const assign = (slot: keyof EvaluationContext["slots"], name: string) => {
    const k = key(name);
    if (k) slots[slot] = k;
  };
  assign("my_champion", matchup.myChampion);
  assign("my_support", matchup.mySupport);
  assign("enemy_adc", matchup.enemyAdc);
  assign("enemy_support", matchup.enemySupport);

  return {
    slots,
    teams: {
      enemy: keys([matchup.enemyAdc, matchup.enemySupport, ...matchup.otherEnemies]),
      ally: keys([matchup.myChampion, matchup.mySupport, ...matchup.otherAllies]),
    },
    tagsOf: (champion) => registry.tagsOf(champion),
    resolve: (name) => registry.keyOf(name),
  };
}

/** How many enemies carry each tag, for the comp summary on the matchup screen. */
export function tagCounts(
  champions: readonly ChampionKey[],
  tagsOf: (c: ChampionKey) => ReadonlySet<CompTag>,
): Map<CompTag, number> {
  const counts = new Map<CompTag, number>();
  for (const champion of champions) {
    for (const tag of tagsOf(champion)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return counts;
}
