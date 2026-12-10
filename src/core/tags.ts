/**
 * Comp tags describe what a champion brings to a team composition.
 *
 * Manual tags are set by you in the Champion tags table. Range tags are
 * derived automatically from each champion's attack range in Data Dragon.
 *
 * Burst and Consistent describe how damage lands: all at once (Syndra) or
 * steadily over a fight (Caitlyn). Most champions have one or neither; a few
 * with two builds, such as Kai'Sa and Varus, have both. Peel marks champions
 * who keep a carry alive against divers (Janna, Braum, Lulu).
 *
 * Damage tags record which stat a champion builds: `ap`, `ad`, or `hybrid`
 * for champions such as Kai'Sa who can build either way. Each champion gets
 * exactly one of the three.
 */
export const DAMAGE_TAGS = ["ap", "ad", "hybrid"] as const;

export const MANUAL_TAGS = [
  "assassin",
  "tank",
  "heavy_cc",
  "poke",
  "engage",
  "healing",
  "shielding",
  "peel",
  "burst",
  "consistent",
  ...DAMAGE_TAGS,
] as const;

export const RANGE_TAGS = ["ranged", "melee"] as const;

export const ALL_TAGS = [...MANUAL_TAGS, ...RANGE_TAGS] as const;

export type ManualTag = (typeof MANUAL_TAGS)[number];
export type DamageTag = (typeof DAMAGE_TAGS)[number];
export type RangeTag = (typeof RANGE_TAGS)[number];
export type CompTag = (typeof ALL_TAGS)[number];

/** How each tag is written on screen. */
export const TAG_LABELS: Record<CompTag, string> = {
  assassin: "Assassin",
  tank: "Tank",
  heavy_cc: "Heavy CC",
  poke: "Poke",
  engage: "Engage",
  healing: "Healing",
  shielding: "Shielding",
  peel: "Peel",
  burst: "Burst damage",
  consistent: "Consistent damage",
  ap: "AP",
  ad: "AD",
  hybrid: "Hybrid",
  ranged: "Ranged",
  melee: "Melee",
};

/** Attack range at or above this counts as ranged. Melee champions sit at 125-175. */
export const RANGED_THRESHOLD = 250;

export function rangeTagFor(attackRange: number): RangeTag {
  return attackRange >= RANGED_THRESHOLD ? "ranged" : "melee";
}

export function isCompTag(value: string): value is CompTag {
  return (ALL_TAGS as readonly string[]).includes(value);
}

export function isManualTag(value: string): value is ManualTag {
  return (MANUAL_TAGS as readonly string[]).includes(value);
}

export function isDamageTag(value: string): value is DamageTag {
  return (DAMAGE_TAGS as readonly string[]).includes(value);
}

/**
 * Orders tags for display with the damage type first, since it is the first
 * thing to check when deciding what to build. Other tags keep their order.
 */
export function damageFirst<T extends string>(tags: Iterable<T>): T[] {
  const list = [...tags];
  return [...list.filter((t) => isDamageTag(t)), ...list.filter((t) => !isDamageTag(t))];
}
