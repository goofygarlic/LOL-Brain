import { useId } from "react";
import { championIconUrl } from "../api";
import type { GameData } from "../gameData";
import { Icon } from "./Icon";

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  gameData: GameData;
}

/** A text box with champion autocomplete that shows the icon once the name is recognized. */
export function ChampionPicker({ label, value, onChange, gameData }: Props) {
  const inputId = useId();
  const champion = value.trim() ? gameData.registry.find(value) : undefined;
  const unknown = value.trim() !== "" && !champion;

  return (
    <div className="picker">
      <label htmlFor={inputId}>{label}</label>
      <div className="picker-row">
        <Icon src={champion && championIconUrl(gameData.version, champion.image)} />
        <input
          id={inputId}
          list="champion-names"
          value={value}
          aria-invalid={unknown}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          placeholder="Any"
        />
      </div>
    </div>
  );
}

/** Rendered once per page; every picker's input points at it through list="champion-names". */
export function ChampionNameList({ gameData }: { gameData: GameData }) {
  return (
    <datalist id="champion-names">
      {gameData.registry.all().map((c) => (
        <option key={c.id} value={c.name} />
      ))}
    </datalist>
  );
}
