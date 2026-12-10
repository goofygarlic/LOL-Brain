import type { ColDef } from "ag-grid-community";
import { useEffect, useMemo, useState } from "react";
import {
  GOLD_MINUTE,
  LONG_GAME_MS,
  type ProPowerStats,
  proPowerStats,
  type ProTimelines,
  type WinRecord,
} from "../../core";
import { api } from "../api";
import type { GameData } from "../gameData";
import { useProGames } from "../hooks/useProGames";
import type { TableHandle } from "../hooks/useTable";
import type { Row } from "./columnDefs";
import { TableEditor } from "./TableEditor";

interface Props {
  handle: TableHandle<"championPower">;
  gameData: GameData;
}

const LONG_MINUTES = LONG_GAME_MS / 60_000;

/**
 * The Champion power grid, with read-only pro columns beside your scores:
 * gold difference at 15 against the lane opponent, and win rates in short
 * and long games. Pro figures never change your scores.
 */
export function ChampionPowerScreen({ handle, gameData }: Props) {
  const { games } = useProGames();
  const [timelines, setTimelines] = useState<ProTimelines>({});
  useEffect(() => {
    let cancelled = false;
    // Pro columns stay blank if this fails; the grid itself still works.
    api
      .proTimelines()
      .then((t) => {
        if (!cancelled) setTimelines(t);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(
    () => proPowerStats(games, timelines, gameData.registry),
    [games, timelines, gameData],
  );

  const extraColumns = useMemo((): ColDef<Row>[] => {
    const of = (row: Row | undefined): ProPowerStats | undefined => {
      const champion = row?.champion;
      const key = typeof champion === "string" ? gameData.registry.keyOf(champion) : undefined;
      return key && stats.get(key);
    };
    return [
      {
        colId: "proGames",
        headerName: "Pro games",
        headerTooltip: "Games in the synced pro events",
        valueGetter: (p) => of(p.data)?.games ?? 0,
        width: 110,
      },
      {
        colId: "proGold",
        headerName: `Pro gold @${GOLD_MINUTE}`,
        headerTooltip: `Average gold lead at ${GOLD_MINUTE}:00 over the lane opponent`,
        valueGetter: (p) => {
          const gold = of(p.data)?.goldDiffAt15;
          return gold === undefined ? null : Math.round(gold);
        },
        valueFormatter: (p) =>
          p.value === null || p.value === undefined
            ? ""
            : `${(p.value as number) > 0 ? "+" : ""}${String(p.value)}`,
        tooltip: (p) => {
          const s = of(p.data);
          return s?.goldGames ? `From ${String(s.goldGames)} games` : undefined;
        },
        cellClassRules: {
          "gold-ahead": (p) => typeof p.value === "number" && p.value >= 300,
          "gold-behind": (p) => typeof p.value === "number" && p.value <= -300,
        },
        width: 130,
      },
      winColumn("proShort", `Win <${String(LONG_MINUTES)}m`, (row) => of(row)?.short),
      winColumn("proLong", `Win ${String(LONG_MINUTES)}m+`, (row) => of(row)?.long),
    ];
  }, [stats, gameData]);

  return (
    <TableEditor
      table="championPower"
      handle={handle}
      gameData={gameData}
      itemSetNames={[]}
      extraColumns={extraColumns}
    />
  );
}

/** A win rate column that shows "60% (3/5)" and sorts by the rate. */
function winColumn(
  colId: string,
  headerName: string,
  recordOf: (row: Row | undefined) => WinRecord | undefined,
): ColDef<Row> {
  return {
    colId,
    headerName,
    valueGetter: (p) => {
      const r = recordOf(p.data);
      return r && r.games > 0 ? r.wins / r.games : null;
    },
    valueFormatter: (p) => {
      const r = recordOf(p.data);
      return r && r.games > 0
        ? `${String(Math.round((r.wins / r.games) * 100))}% (${String(r.wins)}/${String(r.games)})`
        : "";
    },
    width: 130,
  };
}
