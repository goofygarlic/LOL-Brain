import { itemIconUrl } from "../api";
import type { GameData } from "../gameData";
import { Icon } from "./Icon";

/** One labelled row of item icons, e.g. "Core: Kraken Slayer, Nashor's Tooth". */
export function ItemRow({
  label,
  names,
  gameData,
}: {
  label: string;
  names: readonly string[];
  gameData: GameData;
}) {
  if (names.length === 0) return null;
  return (
    <div className="item-row">
      <span className="item-row-label">{label}</span>
      <ol className="items">
        {names.map((name, index) => {
          const item = gameData.findItem(name);
          return (
            <li
              key={`${name}-${index}`}
              className={item ? "item" : "item unknown"}
              title={item?.name ?? `Unknown item "${name}"`}
            >
              <Icon className="item-icon" src={item && itemIconUrl(gameData.version, item.image)} />
              <span>{item?.name ?? name}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
