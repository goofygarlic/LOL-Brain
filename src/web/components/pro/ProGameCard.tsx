import { formatGameTime, type ProBuildGame, shopVisits } from "../../../core";
import { championIconUrl } from "../../api";
import type { GameData } from "../../gameData";
import { Icon } from "../Icon";
import { formatDate } from "./format";
import { ItemIcon } from "./ItemIcon";

/**
 * One pro game: result, teams, both bot lanes and final items. Expands to
 * show the build order and every visit to the shop, including items sold.
 */
export function ProGameCard({ game, gameData }: { game: ProBuildGame; gameData: GameData }) {
  const { view, matchup, items, shopping, buildOrder } = game;
  const portrait = (name: string) => {
    const champion = gameData.registry.find(name);
    return (
      <Icon
        className="icon small"
        src={champion && championIconUrl(gameData.version, champion.image)}
      />
    );
  };
  const itemName = (id: string) => gameData.findItemById(id)?.name ?? `Item ${id}`;

  return (
    <li className={view.team.won ? "pro-game won" : "pro-game lost"}>
      <details>
        <summary>
          <div className="pro-game-head">
            <strong>{view.team.won ? "W" : "L"}</strong>
            <span>
              {view.player.name} ({view.team.name}) vs {view.opponents.name}
            </span>
            <span className="muted">{formatDate(game.game.playedAt)}</span>
          </div>
          <div className="pro-game-lane">
            <span title="Pro and their support">
              {portrait(matchup.myChampion)}
              {portrait(matchup.mySupport)}
            </span>
            <span className="muted">vs</span>
            <span title="Enemy bot lane">
              {portrait(matchup.enemyAdc)}
              {portrait(matchup.enemySupport)}
            </span>
            <ol className="pro-game-items" aria-label="Final items">
              {items.map((name, i) => (
                <li key={`${name}-${i}`} title={name}>
                  <ItemIcon gameData={gameData} name={name} />
                </li>
              ))}
            </ol>
          </div>
        </summary>

        {shopping ? (
          <div className="pro-game-detail">
            <h4>Build order</h4>
            <ol className="build-order">
              {buildOrder.map((entry) => (
                <li key={entry.name}>
                  <ItemIcon gameData={gameData} name={entry.name} />
                  <span>{entry.name}</span>
                  <span className="muted">{formatGameTime(entry.at)}</span>
                </li>
              ))}
            </ol>

            <h4>Every shop visit</h4>
            <table className="shop-visits">
              <tbody>
                {shopVisits(shopping).map((visit) => (
                  <tr key={visit.at}>
                    <td className="muted">{formatGameTime(visit.at)}</td>
                    <td>
                      {visit.bought.map((id, i) => (
                        <span key={`b-${id}-${i}`} className="visit-item" title={itemName(id)}>
                          <ItemIcon gameData={gameData} id={id} />
                          {itemName(id)}
                        </span>
                      ))}
                      {visit.sold.map((id, i) => (
                        <span key={`s-${id}-${i}`} className="visit-item sold" title="Sold">
                          <ItemIcon gameData={gameData} id={id} />
                          Sold {itemName(id)}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted pro-game-detail">
            No build order for this game yet, so only final items are known. The next sync tries
            again.
          </p>
        )}
      </details>
    </li>
  );
}
