import { useMemo, useState } from "react";
import {
  championKey,
  type Position,
  POSITION_LABELS,
  POSITIONS,
  positionsOf,
  type StaticChampion,
} from "../../core";
import { championIconUrl } from "../api";
import { Icon } from "./Icon";
import { RoleIcon } from "./RoleIcon";

interface Props {
  champions: readonly StaticChampion[];
  version: string;
  /** Keys of champions already on the board; shown greyed out. */
  picked: ReadonlySet<string>;
  /** The champion waiting to be placed, if any. */
  selected: string | undefined;
  onSelect: (name: string | undefined) => void;
}

/** The searchable, lane-filterable champion pool in the middle of the draft board. */
export function ChampionGrid({ champions, version, picked, selected, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<Position>();

  const visible = useMemo(() => {
    const q = championKey(query);
    return champions.filter(
      (c) =>
        (q === "" || championKey(c.name).includes(q)) &&
        (!position || positionsOf(c.name).includes(position)),
    );
  }, [champions, query, position]);

  return (
    <section className="champion-pool" aria-label="Champions">
      <div className="pool-toolbar">
        <input
          type="search"
          className="pool-search"
          placeholder="Search"
          aria-label="Search champions"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
        <div className="role-filters" role="group" aria-label="Filter by lane">
          {POSITIONS.map((p) => (
            <button
              key={p}
              type="button"
              className="role-filter"
              aria-pressed={position === p}
              aria-label={POSITION_LABELS[p]}
              title={POSITION_LABELS[p]}
              onClick={() => {
                setPosition(position === p ? undefined : p);
              }}
            >
              <RoleIcon position={p} />
            </button>
          ))}
        </div>
      </div>

      <ul className="pool-grid">
        {visible.map((c) => {
          const isPicked = picked.has(championKey(c.name));
          const isSelected = selected === c.name;
          return (
            <li key={c.id}>
              <button
                type="button"
                className="pool-champion"
                aria-pressed={isSelected}
                disabled={isPicked}
                title={isPicked ? `${c.name} is already picked` : `Pick ${c.name}`}
                onClick={() => {
                  onSelect(isSelected ? undefined : c.name);
                }}
              >
                <Icon className="pool-icon" src={championIconUrl(version, c.image)} />
                <span className="pool-name">{c.name}</span>
              </button>
            </li>
          );
        })}
        {visible.length === 0 && <li className="muted pool-empty">No champions match.</li>}
      </ul>
    </section>
  );
}
