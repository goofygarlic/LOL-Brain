import { useMemo, useState } from "react";
import {
  PRO_TARGET_SHARE,
  proMinimum,
  proTargetStats,
  shareAtLeast,
  targetsFromPro,
} from "../../core";
import type { GameData } from "../gameData";
import type { TableHandle } from "../hooks/useTable";
import { useProGames } from "../hooks/useProGames";
import { plural } from "./pro/format";
import { TableEditor } from "./TableEditor";

interface Props {
  handle: TableHandle<"compTargets">;
  gameData: GameData;
}

/** Share options for "Fill from pro comps": how many winning comps must reach a minimum. */
const SHARES = [0.5, 0.6, 0.75] as const;

/**
 * The Comp targets grid, plus how pro comps measured up to each target, so
 * you can set minimums from what winning Worlds teams actually drafted.
 */
export function CompTargetsScreen({ handle, gameData }: Props) {
  const { games, error } = useProGames();
  const [share, setShare] = useState<number>(PRO_TARGET_SHARE);
  const tagsOf = useMemo(() => (name: string) => gameData.registry.tagsOf(name), [gameData]);
  const stats = useMemo(
    () => proTargetStats(games, handle.rows, tagsOf),
    [games, handle.rows, tagsOf],
  );

  return (
    <div className="comp-targets">
      <TableEditor table="compTargets" handle={handle} gameData={gameData} itemSetNames={[]} />

      <section className="card pro-comps" aria-labelledby="pro-comps-heading">
        <header className="pro-comps-header">
          <h2 id="pro-comps-heading">Pro comps</h2>
          {games.length > 0 && (
            <>
              <span className="muted">
                {plural(games.length, "game")}, {plural(games.length * 2, "comp")}
              </span>
              <span className="spacer" />
              <label>
                Minimum most winners reach:{" "}
                <select
                  value={share}
                  onChange={(e) => {
                    setShare(Number(e.target.value));
                  }}
                >
                  {SHARES.map((s) => (
                    <option key={s} value={s}>
                      {Math.round(s * 100)}% of winners
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  handle.setRows(targetsFromPro(handle.rows, games, tagsOf, share));
                }}
              >
                Fill minimums from pro comps
              </button>
            </>
          )}
        </header>

        {error && <p className="banner error">Could not load pro games: {error}</p>}
        {games.length === 0 && !error && (
          <p className="muted">
            No pro games yet. Sync them on the Pro builds tab to compare your targets with pro
            comps.
          </p>
        )}
        {games.length > 0 && (
          <table className="pro-comps-table">
            <thead>
              <tr>
                <th scope="col">Target</th>
                <th scope="col">Your minimum</th>
                <th scope="col">Winners at it</th>
                <th scope="col">Losers at it</th>
                <th scope="col">Winners average</th>
                <th scope="col">Losers average</th>
                <th scope="col">Pro minimum</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.target.id}>
                  <th scope="row">{s.target.name || "(unnamed)"}</th>
                  <td>{s.target.min}</td>
                  <td>{asPercent(shareAtLeast(s.winners, s.target.min))}</td>
                  <td>{asPercent(shareAtLeast(s.losers, s.target.min))}</td>
                  <td>{average(s.winners).toFixed(1)}</td>
                  <td>{average(s.losers).toFixed(1)}</td>
                  <td>{proMinimum(s, share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function asPercent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** Mean count from a histogram where byCount[n] = comps with exactly n. */
function average(byCount: readonly number[]): number {
  const total = byCount.reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  return byCount.reduce((sum, comps, n) => sum + comps * n, 0) / total;
}
