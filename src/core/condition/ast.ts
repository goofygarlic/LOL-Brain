import type { CompTag } from "../tags";

/** Which team a team query looks at. */
export type Side = "enemy" | "ally";

/** A single-champion slot in the matchup. */
export type Slot = "my_champion" | "my_support" | "enemy_adc" | "enemy_support";

export type ComparisonOp = ">=" | ">" | "<=" | "<" | "==" | "!=";

export type Condition =
  /** always: matches every game, for a champion's default build */
  | { type: "always" }
  | { type: "and"; left: Condition; right: Condition }
  | { type: "or"; left: Condition; right: Condition }
  | { type: "not"; operand: Condition }
  /** enemy.count(ranged) >= 3 */
  | { type: "count"; side: Side; tag: CompTag; op: ComparisonOp; value: number }
  /** enemy.has(Malphite) */
  | { type: "has"; side: Side; champion: string }
  /** my_support in (Lulu, Milio), my_support == Lulu, my_support != Lulu */
  | { type: "slot"; slot: Slot; champions: string[]; negate: boolean };

export const SIDES: readonly Side[] = ["enemy", "ally"];
export const SLOTS: readonly Slot[] = ["my_champion", "my_support", "enemy_adc", "enemy_support"];
