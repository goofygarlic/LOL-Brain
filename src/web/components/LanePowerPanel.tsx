import { useMemo } from "react";
import {
  type ChampionPower,
  type MapSide,
  PHASE_LABELS,
  PHASES,
  peakPhase,
  type PowerScores,
  powerIndex,
  readLanes,
  teamCurve,
} from "../../core";
import { RoleIcon } from "./RoleIcon";

interface Props {
  board: Readonly<Record<MapSide, readonly string[]>>;
  mySide: MapSide;
  championPower: readonly ChampionPower[];
}

/** Short column names for the score chips: lane Priority, Early, Mid, Late. */
const SCORE_KEYS = [
  { key: "lanePriority", short: "P", label: "Lane priority" },
  { key: "early", short: "E", label: "Early" },
  { key: "mid", short: "M", label: "Mid" },
  { key: "late", short: "L", label: "Late" },
] as const;

/**
 * Lane by lane, how the two champions compare in lane priority and in power
 * early, mid and late, from the Champion power table, plus each team's
 * average curve. Lanes with a big gap get a plain-language callout.
 */
export function LanePowerPanel({ board, mySide, championPower }: Props) {
  const powerOf = useMemo(() => powerIndex(championPower), [championPower]);
  const lanes = useMemo(() => readLanes(board, powerOf), [board, powerOf]);
  const curves = useMemo(
    () => ({ blue: teamCurve(board.blue, powerOf), red: teamCurve(board.red, powerOf) }),
    [board, powerOf],
  );

  if (championPower.length === 0) {
    return (
      <section className="lane-power" aria-label="Lane power">
        <h3 className="comp-compare-title">Lane power</h3>
        <p className="muted comp-empty">Add scores under Champion power to compare lanes.</p>
      </section>
    );
  }

  const label = (side: MapSide) => (side === mySide ? "You" : "Enemy");

  return (
    <section className="lane-power" aria-label="Lane power">
      <h3 className="comp-compare-title">Lane power</h3>
      <ul className="lane-power-list">
        {lanes.map((lane) => (
          <li key={lane.position} className="lane-power-row">
            <div className="lane-power-scores">
              <ScoreSide name={lane.blue} power={lane.bluePower} side="blue" />
              <RoleIcon position={lane.position} />
              <ScoreSide name={lane.red} power={lane.redPower} side="red" />
            </div>
            {lane.callouts.length > 0 && (
              <ul className="lane-callouts">
                {lane.callouts.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <div className="team-curves">
        {(["blue", "red"] as const).map((side) => {
          const curve = curves[side];
          const peak = peakPhase(curve);
          return (
            <div key={side} className={`team-curve ${side}`}>
              <span className="gap-team-title">{label(side)}: team curve</span>
              {curve.counted === 0 ? (
                <span className="muted">No scores yet</span>
              ) : (
                <span className="team-curve-values">
                  {PHASES.map((phase) => (
                    <span key={phase} className={phase === peak ? "peak" : undefined}>
                      {PHASE_LABELS[phase]} {curve.scores[phase]?.toFixed(1)}
                    </span>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ScoreSide({
  name,
  power,
  side,
}: {
  name: string;
  power: PowerScores | undefined;
  side: MapSide;
}) {
  return (
    <div className={`score-side ${side}`}>
      <span className="score-name">{name || "—"}</span>
      {power ? (
        <span className="score-chips">
          {SCORE_KEYS.map(({ key, short, label }) => (
            <span
              key={key}
              className={`score-chip score-${power[key]}`}
              title={`${label}: ${power[key]} of 5`}
            >
              {short}
              {power[key]}
            </span>
          ))}
        </span>
      ) : (
        name && <span className="muted score-missing">no scores</span>
      )}
    </div>
  );
}
