import { useMemo } from "react";
import {
  type ChampionKey,
  compGaps,
  type CompTarget,
  type MapSide,
  POSITION_LABELS,
  POSITIONS,
  type ProPickCounts,
  positionsOf,
  suggestPicks,
} from "../../core";
import { championIconUrl } from "../api";
import type { GameData } from "../gameData";
import { Icon } from "./Icon";
import { RoleIcon } from "./RoleIcon";

interface Props {
  board: Readonly<Record<MapSide, readonly string[]>>;
  mySide: MapSide;
  targets: readonly CompTarget[];
  picked: ReadonlySet<ChampionKey>;
  proPicks: ProPickCounts;
  gameData: GameData;
  /** Places a suggested champion in your open slot for that lane. */
  onPick: (side: MapSide, index: number, champion: string) => void;
}

/**
 * What each team's comp still lacks against your Comp targets, and for your
 * team, champions in the open lanes that would cover it.
 */
export function CompGapsPanel({
  board,
  mySide,
  targets,
  picked,
  proPicks,
  gameData,
  onPick,
}: Props) {
  const enemySide: MapSide = mySide === "blue" ? "red" : "blue";
  const mine = board[mySide];

  const { myGaps, enemyGaps, suggestions } = useMemo(() => {
    const tags = (name: string) => gameData.registry.tagsOf(name);
    const myGaps = compGaps(mine, targets, tags);
    return {
      myGaps,
      enemyGaps: compGaps(board[enemySide], targets, tags),
      suggestions: suggestPicks({
        team: mine,
        gaps: myGaps,
        candidates: gameData.registry.all().map((c) => c.name),
        picked,
        tagsOf: tags,
        positionsOf,
        proPicks,
      }),
    };
  }, [board, mine, enemySide, targets, picked, proPicks, gameData]);

  if (targets.length === 0) {
    return (
      <section className="comp-gaps" aria-label="Comp gaps">
        <h3 className="comp-compare-title">Comp gaps</h3>
        <p className="muted comp-empty">Add targets under Comp targets to see what a comp lacks.</p>
      </section>
    );
  }

  return (
    <section className="comp-gaps" aria-label="Comp gaps">
      <h3 className="comp-compare-title">Comp gaps</h3>
      <div className="gap-teams">
        <GapList title="Your team" side={mySide} gaps={myGaps} />
        <GapList title="Enemy team" side={enemySide} gaps={enemyGaps} />
      </div>

      {suggestions.size > 0 && (
        <div className="gap-suggestions">
          <h4 className="subhead">Picks that fill your gaps</h4>
          {[...suggestions].map(([position, list]) => (
            <div key={position} className="gap-lane">
              <span className="gap-lane-label">
                <RoleIcon position={position} />
                {POSITION_LABELS[position]}
              </span>
              {list.length === 0 ? (
                <span className="muted">No champion in this lane fills a gap.</span>
              ) : (
                <ul className="gap-picks">
                  {list.map((s) => {
                    const champion = gameData.registry.find(s.champion);
                    const fills = s.fills.map((t) => t.name).join(", ");
                    const pros = s.proPicks > 0 ? ` · ${s.proPicks} pro picks` : "";
                    return (
                      <li key={s.champion}>
                        <button
                          type="button"
                          className="gap-pick"
                          title={`Fills ${fills}${pros}. Click to place.`}
                          onClick={() => {
                            onPick(mySide, POSITIONS.indexOf(position), s.champion);
                          }}
                        >
                          <Icon
                            className="gap-pick-icon"
                            src={champion && championIconUrl(gameData.version, champion.image)}
                          />
                          <span className="gap-pick-name">{s.champion}</span>
                          <span className="gap-pick-fills">{fills}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function GapList({
  title,
  side,
  gaps,
}: {
  title: string;
  side: MapSide;
  gaps: ReturnType<typeof compGaps>;
}) {
  return (
    <div className={`gap-team ${side}`}>
      <span className="gap-team-title">{title}</span>
      {gaps.length === 0 ? (
        <span className="gap-met">All targets met</span>
      ) : (
        <ul className="gap-list">
          {gaps.map((gap) => (
            <li key={gap.target.id} title={gap.target.notes || undefined}>
              {gap.target.name}{" "}
              <span className="gap-count">
                {gap.have}/{gap.need}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
