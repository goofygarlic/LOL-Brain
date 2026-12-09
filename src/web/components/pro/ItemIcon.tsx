import { itemIconUrl } from "../../api";
import type { GameData } from "../../gameData";
import { Icon } from "../Icon";

/** A small item icon, looked up by name or by Data Dragon id. */
export function ItemIcon({
  gameData,
  name,
  id,
}: {
  gameData: GameData;
  name?: string;
  id?: string;
}) {
  const item = id !== undefined ? gameData.findItemById(id) : gameData.findItem(name ?? "");
  return (
    <Icon className="item-icon small" src={item && itemIconUrl(gameData.version, item.image)} />
  );
}
