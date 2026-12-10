import { championKey } from "./champions";
import type { MapSide } from "./matchup";
import { POSITIONS, type Position } from "./positions";
import type { ChampionPower } from "./schema";

/**
 * Champion power: how strong a champion is in lane and at each point of the
 * game, scored 1 (weak) to 5 (strong) in the Champion power table. Used to
 * read lane matchups such as Kayle (weak early) into Darius (strong early).
 */

export const PHASES = ["early", "mid", "late"] as const;
export type Phase = (typeof PHASES)[number];

export const PHASE_LABELS: Record<Phase, string> = {
  early: "Early",
  mid: "Mid",
  late: "Late",
};

export type PowerScores = Pick<ChampionPower, "lanePriority" | Phase>;

/**
 * A score gap of at least this much is worth calling out. A gap of 1 is
 * within the noise of a 1-5 scale; 2 means one side is clearly stronger.
 */
export const POWER_GAP = 2;

export type PowerOf = (champion: string) => PowerScores | undefined;

/** Looks up a champion's scores by name, forgiving case and punctuation like the rest of the app. */
export function powerIndex(rows: readonly ChampionPower[]): PowerOf {
  const byKey = new Map(rows.map((row) => [championKey(row.champion), row]));
  return (champion) => (champion.trim() ? byKey.get(championKey(champion)) : undefined);
}

/** One lane, both champions, and what their scores say about it. */
export interface LaneRead {
  position: Position;
  blue: string;
  red: string;
  /** Undefined when a champion is not picked yet or has no row in the table. */
  bluePower?: PowerScores | undefined;
  redPower?: PowerScores | undefined;
  /** Blue minus red, per score. Positive favours blue. Only set when both have scores. */
  gaps?: Record<"lanePriority" | Phase, number>;
  /** Plain-language callouts, strongest first. Empty when the lane is even. */
  callouts: string[];
}

export function readLane(
  position: Position,
  blue: string,
  red: string,
  powerOf: PowerOf,
): LaneRead {
  const bluePower = powerOf(blue);
  const redPower = powerOf(red);
  const lane: LaneRead = { position, blue, red, bluePower, redPower, callouts: [] };
  if (!bluePower || !redPower) return lane;

  const gaps = {
    lanePriority: bluePower.lanePriority - redPower.lanePriority,
    early: bluePower.early - redPower.early,
    mid: bluePower.mid - redPower.mid,
    late: bluePower.late - redPower.late,
  };
  return { ...lane, gaps, callouts: callouts(blue, red, bluePower, redPower, gaps) };
}

function callouts(
  blue: string,
  red: string,
  bluePower: PowerScores,
  redPower: PowerScores,
  gaps: Record<"lanePriority" | Phase, number>,
): string[] {
  const lines: string[] = [];
  const who = (gap: number) => (gap > 0 ? blue : red);
  const pair = (key: keyof PowerScores, gap: number) =>
    gap > 0 ? `${bluePower[key]} vs ${redPower[key]}` : `${redPower[key]} vs ${bluePower[key]}`;

  if (Math.abs(gaps.lanePriority) >= POWER_GAP) {
    lines.push(
      `${who(gaps.lanePriority)} has lane priority (${pair("lanePriority", gaps.lanePriority)})`,
    );
  }
  for (const phase of PHASES) {
    const gap = gaps[phase];
    if (Math.abs(gap) >= POWER_GAP) {
      lines.push(`${who(gap)} much stronger ${phase} (${pair(phase, gap)})`);
    }
  }
  // Early and late favouring opposite sides is the Kayle into Darius story.
  if (gaps.early * gaps.late < 0 && Math.abs(gaps.early - gaps.late) >= 2 * POWER_GAP) {
    const early = who(gaps.early);
    const late = who(gaps.late);
    lines.push(`${early} must win before late; ${late} plays safe and scales`);
  }
  return lines;
}

/** Every lane on the board, top to support. Teams are in lane order; "" marks an empty slot. */
export function readLanes(
  board: Readonly<Record<MapSide, readonly string[]>>,
  powerOf: PowerOf,
): LaneRead[] {
  return POSITIONS.map((position, i) =>
    readLane(position, board.blue[i] ?? "", board.red[i] ?? "", powerOf),
  );
}

/** A team's average score per phase, over the champions that have scores. */
export interface TeamCurve {
  /** Undefined for a phase when no picked champion has scores yet. */
  scores: Partial<Record<Phase, number>>;
  /** How many picked champions had scores. */
  counted: number;
}

export function teamCurve(team: readonly string[], powerOf: PowerOf): TeamCurve {
  const known = team.map(powerOf).filter((p): p is PowerScores => p !== undefined);
  if (known.length === 0) return { scores: {}, counted: 0 };
  const average = (phase: Phase) => known.reduce((sum, p) => sum + p[phase], 0) / known.length;
  return {
    scores: Object.fromEntries(PHASES.map((phase) => [phase, average(phase)])),
    counted: known.length,
  };
}

/** The phase a team is strongest in, or undefined when its curve is flat or unknown. */
export function peakPhase(curve: TeamCurve): Phase | undefined {
  const scored = PHASES.filter((p) => curve.scores[p] !== undefined);
  if (scored.length === 0) return undefined;
  const best = Math.max(...scored.map((p) => curve.scores[p] ?? 0));
  const peaks = scored.filter((p) => curve.scores[p] === best);
  return peaks.length === 1 ? peaks[0] : undefined;
}
