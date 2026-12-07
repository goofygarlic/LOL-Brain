import { championKey } from "./champions";
import { type EvaluationContext, evaluateCondition, tryParseCondition } from "./condition";
import type { BuildRule, ItemSet } from "./schema";

export interface RuleMatch {
  rule: BuildRule;
  /** Undefined when the rule names an item set that does not exist. */
  itemSet: ItemSet | undefined;
}

export interface RuleProblem {
  rule: BuildRule;
  message: string;
}

export interface RuleOutcome {
  /** The highest-priority match, or undefined if nothing matched. */
  best: RuleMatch | undefined;
  /** Every other match, highest priority first. */
  alternatives: RuleMatch[];
  /** Rules that could not be checked, e.g. because the condition has a typo. */
  problems: RuleProblem[];
}

/**
 * Runs your build rules against a matchup. Rules for other champions,
 * disabled rules and half-filled rows are skipped. A broken rule is reported, never thrown, so one
 * typo cannot hide every other suggestion.
 */
export function selectItemSets(
  rules: readonly BuildRule[],
  itemSets: readonly ItemSet[],
  ctx: EvaluationContext,
): RuleOutcome {
  const myChampion = ctx.slots.my_champion;
  const setsByName = new Map(itemSets.map((set) => [set.name.trim().toLowerCase(), set]));
  const matches: RuleMatch[] = [];
  const problems: RuleProblem[] = [];

  for (const rule of rules) {
    if (!rule.enabled || !rule.condition.trim() || !rule.itemSet.trim()) continue;
    if (rule.champion.trim()) {
      const ruleChampion = ctx.resolve?.(rule.champion) ?? championKey(rule.champion);
      if (ruleChampion !== myChampion) continue;
    }

    const parsed = tryParseCondition(rule.condition);
    if (!parsed.ok) {
      problems.push({ rule, message: parsed.error.message });
      continue;
    }
    if (evaluateCondition(parsed.condition, ctx)) {
      matches.push({ rule, itemSet: setsByName.get(rule.itemSet.trim().toLowerCase()) });
    }
  }

  // Stable sort: equal priorities keep table order, so row order is a tiebreaker you control.
  matches.sort((a, b) => b.rule.priority - a.rule.priority);
  const [best, ...alternatives] = matches;
  return { best, alternatives, problems };
}
