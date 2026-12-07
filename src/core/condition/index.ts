export type { Condition, Side, Slot } from "./ast";
export { ConditionError } from "./errors";
export { championsIn, evaluateCondition, type EvaluationContext } from "./evaluate";
export { parseCondition } from "./parser";

import type { Condition } from "./ast";
import { ConditionError } from "./errors";
import { parseCondition } from "./parser";

export type ParseResult =
  { ok: true; condition: Condition } | { ok: false; error: { message: string; offset: number } };

/** Parses without throwing, for showing errors inline while you type. */
export function tryParseCondition(source: string): ParseResult {
  try {
    return { ok: true, condition: parseCondition(source) };
  } catch (error) {
    if (error instanceof ConditionError) {
      return { ok: false, error: { message: error.message, offset: error.offset } };
    }
    throw error;
  }
}
