import { type CSSProperties, useEffect, useMemo, useState } from "react";
import {
  type BuildRule,
  championKey,
  type ItemKind,
  itemSetFromSummary,
  nextProSyncAt,
  proBotChampions,
  type ProBuildGame,
  type ProItemStat,
  type ProSnapshot,
  summarizeProBuilds,
  tryParseCondition,
} from "../../core";
import { z } from "zod";
import { api, championIconUrl, itemIconUrl } from "../api";
import type { GameData } from "../gameData";
import type { TableHandle } from "../hooks/useTable";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { Icon } from "./Icon";
import { ItemRow } from "./ItemRow";

interface Props {
  gameData: GameData;
  buildRules: readonly BuildRule[];
  itemSets: TableHandle<"itemSets">;
}

const filterSchema = z.object({ champion: z.string(), condition: z.string() });
type Filter = z.infer<typeof filterSchema>;

/** Below this many games, the suggestion comes with a small-sample warning. */
const SMALL_SAMPLE = 5;

const KIND_LABELS: Record<ItemKind, string> = {
  completed: "Finished",
  boots: "Boots",
  other: "Other",
};

/**
 * What pro ADCs built, from games synced off Leaguepedia. Pick a champion,
 * narrow the games with any build rule condition, and save the suggestion
 * as an item set to review and edit in the Item sets grid.
 */
export function ProBuildsScreen({ gameData, buildRules, itemSets }: Props) {
  const [snapshot, setSnapshot] = useState<ProSnapshot | null>();
  const [error, setError] = useState<string>();
  const [syncing, setSyncing] = useState(false);
  const [savedName, setSavedName] = useState<string>();
  const [filter, setFilter] = useLocalStorage<Filter>(
    "lol-brain.proFilter",
    { champion: "", condition: "always" },
    (value) => filterSchema.parse(value),
  );

  useEffect(() => {
    api
      .proGames()
      .then(setSnapshot)
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
      });
  }, []);

  const sync = () => {
    setSyncing(true);
    setError(undefined);
    api
      .syncProGames()
      .then(({ snapshot: next, skippedGames }) => {
        setSnapshot(next);
        if (skippedGames.length > 0) {
          setError(
            `${skippedGames.length} game(s) were left out because Leaguepedia has not filled in all ten players yet.`,
          );
        }
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        setSyncing(false);
      });
  };

  const champions = useMemo(() => (snapshot ? proBotChampions(snapshot.games) : []), [snapshot]);
  // An empty choice (first visit) falls back to the most-played champion.
  const champion = filter.champion === "" ? (champions[0]?.champion ?? "") : filter.champion;
  const parsed = useMemo(() => tryParseCondition(filter.condition || "always"), [filter.condition]);

  const summary = useMemo(() => {
    const key = gameData.registry.keyOf(champion);
    if (!snapshot || !key || !parsed.ok) return undefined;
    return summarizeProBuilds(
      snapshot.games,
      { champion: key, condition: parsed.condition },
      gameData.registry,
      gameData.findItem,
    );
  }, [snapshot, champion, parsed, gameData]);

  // Your own rules for this champion, so you can check them against pro games in one click.
  const ruleConditions = useMemo(() => {
    const key = championKey(champion);
    const conditions = buildRules
      .filter((r) => r.condition.trim() && (!r.champion.trim() || championKey(r.champion) === key))
      .map((r) => r.condition.trim());
    return [...new Set(["always", ...conditions])];
  }, [buildRules, champion]);

  // The server enforces the same cooldown; this just keeps the button honest.
  const [, setTick] = useState(0);
  const nextSync = nextProSyncAt(snapshot?.syncedAt);
  const nextSyncTime = nextSync?.getTime();
  useEffect(() => {
    if (nextSyncTime === undefined) return;
    // Re-render when the cooldown ends so the button enables itself.
    const timer = setTimeout(() => {
      setTick((t) => t + 1);
    }, nextSyncTime - Date.now());
    return () => {
      clearTimeout(timer);
    };
  }, [nextSyncTime]);

  const source = snapshot?.events.map((e) => e.label).join(", ") ?? "";

  const saveAsItemSet = () => {
    if (!summary) return;
    const set = itemSetFromSummary(summary, { champion, condition: filter.condition, source });
    itemSets.setRows([...itemSets.rows, set]);
    setSavedName(set.name);
  };

  return (
    <div className="pro-builds">
      <header className="pro-source">
        <div>
          <h2>Pro builds</h2>
          <p className="muted">
            {snapshot
              ? `${source}: ${snapshot.games.length} games from Leaguepedia, synced ${formatDate(snapshot.syncedAt)}.`
              : "Final items from pro games, downloaded from Leaguepedia."}
          </p>
        </div>
        <div className="pro-sync">
          <button type="button" onClick={sync} disabled={syncing || nextSync !== undefined}>
            {syncing ? "Syncing…" : snapshot ? "Sync again" : "Sync from Leaguepedia"}
          </button>
          {nextSync && (
            <span className="muted">Next sync available {nextSync.toLocaleString()}</span>
          )}
        </div>
      </header>

      {error && <p className="banner error">{error}</p>}
      {snapshot === undefined && !error && <p className="muted">Loading pro games…</p>}
      {snapshot === null && (
        <p className="muted">
          No pro games yet. Sync to download every game of {source || "the event"} (takes a few
          seconds).
        </p>
      )}

      {snapshot && (
        <>
          <div className="pro-filters">
            <label>
              <span>Champion</span>
              <select
                value={champion}
                onChange={(e) => {
                  setFilter({ ...filter, champion: e.target.value });
                  setSavedName(undefined);
                }}
              >
                {champions.map((c) => (
                  <option key={c.champion} value={c.champion}>
                    {c.champion} ({c.games})
                  </option>
                ))}
              </select>
            </label>
            <label className="grow">
              <span>Only games where</span>
              <input
                value={filter.condition}
                list="pro-rule-conditions"
                aria-invalid={!parsed.ok}
                placeholder="always"
                onChange={(e) => {
                  setFilter({ ...filter, condition: e.target.value });
                  setSavedName(undefined);
                }}
              />
              <datalist id="pro-rule-conditions">
                {ruleConditions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          </div>
          {!parsed.ok && <p className="banner warning">{parsed.error.message}</p>}

          {summary?.games.length === 0 && (
            <p className="muted">No {champion} games match this condition.</p>
          )}

          {summary && summary.games.length > 0 && (
            <div className="results">
              <section aria-labelledby="pro-suggestion-heading">
                <h2 id="pro-suggestion-heading">Suggested set</h2>
                <article className="card item-set">
                  <header>
                    <h3>{champion}</h3>
                    <span className="muted">
                      {plural(summary.games.length, "game")}, {summary.wins} won (
                      {percent(summary.wins, summary.games.length)})
                    </span>
                  </header>
                  {summary.games.length < SMALL_SAMPLE && (
                    <p className="banner warning">
                      Only {plural(summary.games.length, "game")} match. Treat this as a hint, not a
                      build.
                    </p>
                  )}
                  <ItemRow
                    label="Boots"
                    names={summary.suggestion.boots ? [summary.suggestion.boots] : []}
                    gameData={gameData}
                  />
                  <ItemRow label="Core" names={summary.suggestion.core} gameData={gameData} />
                  <ItemRow
                    label="Situational"
                    names={summary.suggestion.situational}
                    gameData={gameData}
                  />
                  <p className="set-notes">
                    Ranked by how often pros finished the game with each item, not buy order.
                  </p>
                  <div className="card-actions">
                    <button type="button" onClick={saveAsItemSet}>
                      Save as item set
                    </button>
                    {savedName && (
                      <span className="muted">
                        Added “{savedName}” to Item sets. Review it there.
                      </span>
                    )}
                  </div>
                </article>

                <h3 className="subhead">Every item</h3>
                <ItemStatsTable
                  items={summary.items}
                  gameCount={summary.games.length}
                  gameData={gameData}
                />
              </section>

              <section aria-labelledby="pro-games-heading">
                <h2 id="pro-games-heading">Games</h2>
                <ol className="pro-games">
                  {summary.games.map((g) => (
                    <ProGameRow key={`${g.game.id}-${g.view.side}`} game={g} gameData={gameData} />
                  ))}
                </ol>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ItemStatsTable({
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
          <th>Won</th>
        </tr>
      </thead>
      <tbody>
        {items.map((stat) => {
          const item = gameData.findItem(stat.name);
          return (
            <tr key={stat.name} className={stat.known ? undefined : "unknown"}>
              <td>
                <span className="pro-item-name">
                  <Icon
                    className="item-icon small"
                    src={item && itemIconUrl(gameData.version, item.image)}
                  />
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
              <td>{percent(stat.wins, stat.games)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ProGameRow({ game, gameData }: { game: ProBuildGame; gameData: GameData }) {
  const { view, matchup, items } = game;
  const portrait = (name: string) => {
    const champion = gameData.registry.find(name);
    return (
      <Icon
        className="icon small"
        src={champion && championIconUrl(gameData.version, champion.image)}
      />
    );
  };
  return (
    <li className={view.team.won ? "pro-game won" : "pro-game lost"}>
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
        <ol className="pro-game-items">
          {items.map((name, i) => {
            const item = gameData.findItem(name);
            return (
              <li key={`${name}-${i}`} title={name}>
                <Icon
                  className="item-icon small"
                  src={item && itemIconUrl(gameData.version, item.image)}
                />
              </li>
            );
          })}
        </ol>
      </div>
    </li>
  );
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function percent(part: number, whole: number): string {
  return whole === 0 ? "–" : `${Math.round((part / whole) * 100)}%`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString();
}
