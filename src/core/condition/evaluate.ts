import { type ChampionKey, championKey } from "../champions";
import type { CompTag } from "../tags";
import type { ComparisonOp, Condition, Side, Slot } from "./ast";

/** Everything a condition can ask about. Built from the matchup screen. */
export interface EvaluationContext {
  slots: Partial<Record<Slot, ChampionKey>>;
  teams: Record<Side, readonly ChampionKey[]>;
  tagsOf: (champion: ChampionKey) => ReadonlySet<CompTag>;
  /** Maps a name typed in a condition to a champion key. Defaults to plain normalization. */
  resolve?: (name: string) => ChampionKey | undefined;
}

export function evaluateCondition(condition: Condition, ctx: EvaluationContext): boolean {
  const resolve = (name: string) => ctx.resolve?.(name) ?? championKey(name);

  switch (condition.type) {
    case "always":
      return true;
    case "and":
      return evaluateCondition(condition.left, ctx) && evaluateCondition(condition.right, ctx);
    case "or":
      return evaluateCondition(condition.left, ctx) || evaluateCondition(condition.right, ctx);
    case "not":
      return !evaluateCondition(condition.operand, ctx);
    case "count": {
      const count = ctx.teams[condition.side].filter((c) =>
        ctx.tagsOf(c).has(condition.tag),
      ).length;
      return compare(count, condition.op, condition.value);
    }
    case "has":
      return ctx.teams[condition.side].includes(resolve(condition.champion));
    case "slot": {
      const current = ctx.slots[condition.slot];
      const inList = current !== undefined && condition.champions.map(resolve).includes(current);
      return condition.negate ? !inList : inList;
    }
  }
}

function compare(left: number, op: ComparisonOp, right: number): boolean {
  switch (op) {
    case ">=":
      return left >= right;
    case ">":
      return left > right;
    case "<=":
      return left <= right;
    case "<":
      return left < right;
    case "==":
      return left === right;
    case "!=":
      return left !== right;
  }
}

/** Champion names a condition mentions, so the editor can flag typos. */
export function championsIn(condition: Condition): string[] {
  switch (condition.type) {
    case "and":
    case "or":
      return [...championsIn(condition.left), ...championsIn(condition.right)];
    case "not":
      return championsIn(condition.operand);
    case "has":
      return [condition.champion];
    case "slot":
      return condition.champions;
    case "always":
    case "count":
      return [];
  }
}
