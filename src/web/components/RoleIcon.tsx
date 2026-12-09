import { useState } from "react";
import type { Position } from "../../core";

/** Fallback lane glyphs drawn for this app (24×24, stroke uses currentColor). */
const PATHS: Record<Position, string> = {
  top: "M5 15 L12 7 L19 15",
  jungle: "M12 3 C18 8 18 15 12 21 C6 15 6 8 12 3 Z M12 8 V21",
  mid: "M12 4 L20 12 L12 20 L4 12 Z",
  bot: "M5 9 L12 17 L19 9",
  support: "M12 3 L19 6 V11 C19 16 15.5 19 12 21 C8.5 19 5 16 5 11 V6 Z",
};

export function LaneIcon({
  position,
  className = "lane-icon",
}: {
  position: Position;
  className?: string;
}) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={PATHS[position]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Riot's in-client position icon names, as served by CommunityDragon. */
const RIOT_POSITION_NAMES: Record<Position, string> = {
  top: "top",
  jungle: "jungle",
  mid: "middle",
  bot: "bottom",
  support: "utility",
};

export function roleIconUrl(position: Position): string {
  return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-clash/global/default/assets/images/position-selector/positions/icon-position-${RIOT_POSITION_NAMES[position]}.png`;
}

/**
 * League's own role icon for a lane. Falls back to the drawn glyph if the
 * image can't load (offline, or the CDN path changes).
 */
export function RoleIcon({
  position,
  className = "lane-icon",
}: {
  position: Position;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <LaneIcon position={position} className={className} />;
  return (
    <img
      className={`${className} role-icon`}
      src={roleIconUrl(position)}
      alt=""
      draggable={false}
      onError={() => {
        setFailed(true);
      }}
    />
  );
}
