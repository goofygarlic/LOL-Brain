import { formatGameTime, type ItemKind, type ProItemStat } from "../../../core";
import type { CSSProperties } from "react";
import type { GameData } from "../../gameData";
import { ordinal, percent } from "./format";
import { ItemIcon } from "./ItemIcon";

const KIND_LABELS: Record<ItemKind, string> = {
  completed: "Finished",
  boots: "Boots",
  other: "Other",
};

/**
 * Every item the pros had: how often, when it usually came in the build,
 * how often it was sold (and when), and the win rate.
 */
export function ProItemTable({
  items,
  gameCount,
  gameData,
}: {
  items: readonly ProItemStat[];
  gameCount: number;
  gameData: GameData;
}) {
  return (
    <table className="pro-items">
      <thead>
        <tr>
          <th>Item</th>
          <th>Kind</th>
          <th>Built in</th>
          <th title="Place among finished items and boots, and the usual time">Usually</th>
          <th title="How often it was sold, and the usual time">Sold</th>
          <th>Won</th>
        </tr>
      </thead>
      <tbody>
        {items.map((stat) => (
          <tr key={stat.name} className={stat.known ? undefined : "unknown"}>
            <td>
              <span className="pro-item-name">
                <ItemIcon gameData={gameData} name={stat.name} />
                {stat.name}
              </span>
            </td>
            <td className="muted">{stat.known ? KIND_LABELS[stat.kind] : "Unknown"}</td>
            <td>
              <span
                className="share-bar"
                style={{ "--share": stat.games / gameCount } as CSSProperties}
              >
                {stat.games} ({percent(stat.games, gameCount)})
              </span>
            </td>
            <td>
              {stat.order
                ? `${ordinal(stat.order.averageSlot)} · ${formatGameTime(stat.order.averageAt)}`
                : ""}
            </td>
            <td>
              {stat.averageSoldAt !== undefined
                ? `${stat.sold} of ${stat.games} · ${formatGameTime(stat.averageSoldAt)}`
                : ""}
            </td>
            <td>{percent(stat.wins, stat.games)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
