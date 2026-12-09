import { itemIconUrl } from "../api";
import type { GameData } from "../gameData";
import { Icon } from "./Icon";

/** One labelled row of item icons, e.g. "Core: Kraken Slayer, Nashor's Tooth". */
export function ItemRow({
  label,
  names,
  gameData,
  numbered = false,
}: {
  label: string;
  names: readonly string[];
  gameData: GameData;
  /** Show 1, 2, 3... on each item, for lists in buy order. */
  numbered?: boolean;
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
              {numbered && <span className="item-number">{index + 1}</span>}
              <Icon className="item-icon" src={item && itemIconUrl(gameData.version, item.image)} />
              <span>{item?.name ?? name}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
