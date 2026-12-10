import { useEffect, useMemo, useState } from "react";
import {
  type ChampionPower,
  boardFromMatchup,
  championKey,
  clearSlot,
  clickSlot,
  type CompTag,
  type CompTarget,
  DAMAGE_TAGS,
  isDamageTag,
  type MapSide,
  MAP_SIDES,
  type Matchup,
  matchupFromBoard,
  placeChampion,
  POSITION_LABELS,
  type ProPickCounts,
  positionOf,
  sameSlot,
  type Selection,
  type SlotRef,
  slotLabel,
  TAG_LABELS,
  tagCounts,
  TEAM_SIZE,
} from "../../core";
import { championIconUrl } from "../api";
import type { GameData } from "../gameData";
import { ChampionGrid } from "./ChampionGrid";
import { CompGapsPanel } from "./CompGapsPanel";
import { Icon } from "./Icon";
import { LanePowerPanel } from "./LanePowerPanel";
import { RoleIcon } from "./RoleIcon";

interface Props {
  matchup: Matchup;
  onChange: (matchup: Matchup) => void;
  gameData: GameData;
  compTargets: readonly CompTarget[];
  championPower: readonly ChampionPower[];
  proPicks: ProPickCounts;
}

const MAP_SIDE_NAMES: Record<MapSide, string> = { blue: "Blue side", red: "Red side" };

/** Slot indexes 0-2 are the solo lanes and the jungle; 3-4 are the bot lane duo. */
const SOLO_SLOTS = [0, 1, 2];
const BOT_SLOTS = [3, 4];

/**
 * Both teams around a champion pool. Click a champion, then a slot, to place
 * it. Click two placed champions to swap them. Right-click a slot to clear it.
 */
export function DraftBoard({
  matchup,
  onChange,
  gameData,
  compTargets,
  championPower,
  proPicks,
}: Props) {
  const [selection, setSelection] = useState<Selection>();
  const board = useMemo(() => boardFromMatchup(matchup), [matchup]);

  // Escape cancels a pending pick or swap, wherever focus is.
  useEffect(() => {
    if (!selection) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelection(undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [selection]);

  const commit = (next: typeof board) => {
    onChange(matchupFromBoard(next, matchup.side));
  };

  const onSlotClick = (slot: SlotRef) => {
    const result = clickSlot(board, selection, slot);
    if (result.board !== board) commit(result.board);
    setSelection(result.selection);
  };

  const onSlotClear = (slot: SlotRef) => {
    commit(clearSlot(board, slot));
    setSelection(undefined);
  };

  const champions = useMemo(() => gameData.registry.all(), [gameData]);
  const picked = useMemo(
    () => new Set(MAP_SIDES.flatMap((side) => board[side].filter(Boolean).map(championKey))),
    [board],
  );

  const tagsBySide = useMemo(() => {
    const countsFor = (team: readonly string[]) => {
      const keys = team.map((name) => gameData.registry.keyOf(name)).filter((k) => k !== undefined);
      return tagCounts(keys, (c) => gameData.registry.tagsOf(c));
    };
    return { blue: countsFor(board.blue), red: countsFor(board.red) };
  }, [board, gameData]);

  const teamColumn = (side: MapSide) => (
    <TeamColumn
      side={side}
      team={board[side]}
      isMine={matchup.side === side}
      selection={selection}
      gameData={gameData}
      onSlotClick={onSlotClick}
      onSlotClear={onSlotClear}
    />
  );

  return (
    <div className="draft-board">
      <div className="draft-body">
        {teamColumn("blue")}

        <div className="draft-center">
          <div className="side-switch" role="group" aria-label="Your side">
            <span className="side-switch-label">You play</span>
            {MAP_SIDES.map((side) => (
              <button
                key={side}
                type="button"
                className={`side-option ${side}`}
                aria-pressed={matchup.side === side}
                onClick={() => {
                  // Same champions, same slots; only which team is "yours" changes.
                  if (side !== matchup.side) onChange(matchupFromBoard(board, side));
                }}
              >
                {MAP_SIDE_NAMES[side]}
              </button>
            ))}
          </div>

          <ChampionGrid
            champions={champions}
            version={gameData.version}
            picked={picked}
            selected={selection?.kind === "champion" ? selection.name : undefined}
            onSelect={(name) => {
              setSelection(name ? { kind: "champion", name } : undefined);
            }}
          />

          <CompComparison blue={tagsBySide.blue} red={tagsBySide.red} />

          <CompGapsPanel
            board={board}
            mySide={matchup.side}
            targets={compTargets}
            picked={picked}
            proPicks={proPicks}
            gameData={gameData}
            onPick={(side, index, champion) => {
              commit(placeChampion(board, { side, index }, champion));
              setSelection(undefined);
            }}
          />

          <LanePowerPanel board={board} mySide={matchup.side} championPower={championPower} />
        </div>

        {teamColumn("red")}
      </div>
    </div>
  );
}

/**
 * Each tag as a pair of bars growing out from the middle: blue's count to the
 * left, red's to the right, so each team's comp reads on its own side.
 */
function CompComparison({
  blue,
  red,
}: {
  blue: ReadonlyMap<CompTag, number>;
  red: ReadonlyMap<CompTag, number>;
}) {
  const row = (tag: CompTag) => ({ tag, blue: blue.get(tag) ?? 0, red: red.get(tag) ?? 0 });
  // Damage types lead in a fixed AP, AD, Hybrid order; the rest follow, most common first.
  const damageRows = DAMAGE_TAGS.map(row).filter((r) => r.blue + r.red > 0);
  const otherRows = [...new Set([...blue.keys(), ...red.keys()])]
    .filter((tag) => !isDamageTag(tag))
    .map(row)
    .sort((a, b) => b.blue + b.red - (a.blue + a.red));
  const rows = [...damageRows, ...otherRows];

  return (
    <section className="comp-compare" aria-label="Team comps">
      <h3 className="comp-compare-title">Team comps</h3>
      {rows.length === 0 ? (
        <p className="muted comp-empty">Tags for each team show here as you pick.</p>
      ) : (
        <table>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.tag}
                className={
                  row === damageRows.at(-1) && otherRows.length > 0 ? "comp-damage-last" : undefined
                }
                data-damage={isDamageTag(row.tag) || undefined}
              >
                <td className="comp-bar blue">
                  <span className="comp-count">{row.blue || ""}</span>
                  <span
                    className="comp-fill"
                    style={{ width: `${(row.blue / TEAM_SIZE) * 100}%` }}
                  />
                </td>
                <th scope="row">{TAG_LABELS[row.tag]}</th>
                <td className="comp-bar red">
                  <span
                    className="comp-fill"
                    style={{ width: `${(row.red / TEAM_SIZE) * 100}%` }}
                  />
                  <span className="comp-count">{row.red || ""}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

interface TeamColumnProps {
  side: MapSide;
  team: readonly string[];
  isMine: boolean;
  selection: Selection;
  gameData: GameData;
  onSlotClick: (slot: SlotRef) => void;
  onSlotClear: (slot: SlotRef) => void;
}

function TeamColumn({
  side,
  team,
  isMine,
  selection,
  gameData,
  onSlotClick,
  onSlotClear,
}: TeamColumnProps) {
  const renderSlot = (index: number) => {
    const slot: SlotRef = { side, index };
    return (
      <li key={index}>
        <DraftSlot
          slot={slot}
          name={team[index] ?? ""}
          you={isMine && positionOf(slot) === "bot"}
          selected={selection?.kind === "slot" && sameSlot(selection.slot, slot)}
          awaitingPick={selection !== undefined}
          gameData={gameData}
          onClick={onSlotClick}
          onClear={onSlotClear}
        />
      </li>
    );
  };

  return (
    <section className={`team ${side}`} aria-label={MAP_SIDE_NAMES[side]}>
      <header className="team-header">
        <span className="team-side">{MAP_SIDE_NAMES[side]}</span>
        <span className={isMine ? "team-role mine" : "team-role"}>
          {isMine ? "Your team" : "Enemy team"}
        </span>
      </header>

      <ol className="slots">{SOLO_SLOTS.map(renderSlot)}</ol>

      <div className={isMine ? "bot-duo mine" : "bot-duo"}>
        <span className="bot-duo-label">{isMine ? "Your bot lane" : "Enemy bot lane"}</span>
        <ol className="slots" start={4}>
          {BOT_SLOTS.map(renderSlot)}
        </ol>
      </div>
    </section>
  );
}

interface DraftSlotProps {
  slot: SlotRef;
  name: string;
  you: boolean;
  selected: boolean;
  awaitingPick: boolean;
  gameData: GameData;
  onClick: (slot: SlotRef) => void;
  onClear: (slot: SlotRef) => void;
}

function DraftSlot({
  slot,
  name,
  you,
  selected,
  awaitingPick,
  gameData,
  onClick,
  onClear,
}: DraftSlotProps) {
  const champion = name ? gameData.registry.find(name) : undefined;
  const position = positionOf(slot);
  const lane = POSITION_LABELS[position];
  const label = `${slotLabel(slot)} ${lane}${you ? " (you)" : ""}: ${champion?.name ?? (name || "empty")}`;
  // The damage type as a headline, then a few other tags, so each card doubles as a scouting note.
  const tags = champion
    ? [...gameData.registry.tagsOf(champion.id)].filter((t) => t !== "ranged" && t !== "melee")
    : [];
  const damage = tags.find(isDamageTag);
  const otherTags = tags.filter((t) => !isDamageTag(t));

  return (
    <button
      type="button"
      className="slot"
      aria-label={label}
      aria-pressed={selected}
      data-empty={name === "" || undefined}
      data-target={awaitingPick || undefined}
      onClick={() => {
        onClick(slot);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (name) onClear(slot);
      }}
      onKeyDown={(e) => {
        if ((e.key === "Delete" || e.key === "Backspace") && name) onClear(slot);
      }}
    >
      <span className="slot-portrait">
        {name ? (
          <Icon
            className="slot-icon"
            src={champion && championIconUrl(gameData.version, champion.image)}
          />
        ) : (
          <RoleIcon position={position} className="slot-empty-icon" />
        )}
      </span>
      <span className="slot-text">
        <span className="slot-meta">
          <RoleIcon position={position} />
          {lane}
          {you && <span className="slot-you">You</span>}
        </span>
        <span className="slot-name">{champion?.name ?? (name || "Empty")}</span>
        {tags.length > 0 && (
          <span className="slot-tags">
            {damage && (
              <span className="damage-badge" data-damage={damage}>
                {TAG_LABELS[damage]}
              </span>
            )}
            {otherTags
              .slice(0, 2)
              .map((t) => TAG_LABELS[t])
              .join(" · ")}
          </span>
        )}
      </span>
    </button>
  );
}
