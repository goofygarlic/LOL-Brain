import { useEffect, useMemo, useState } from "react";
import {
  type BuildRule,
  championKey,
  formatGameTime,
  itemSetFromSummary,
  nextProSyncAt,
  proBotChampions,
  type ProSnapshot,
  type ProTimelines,
  summarizeProBuilds,
  tryParseCondition,
} from "../../core";
import { z } from "zod";
import { api } from "../api";
import type { GameData } from "../gameData";
import type { TableHandle } from "../hooks/useTable";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { ItemRow } from "./ItemRow";
import { formatDate, percent, plural } from "./pro/format";
import { ProGameCard } from "./pro/ProGameCard";
import { ProItemTable } from "./pro/ProItemTable";

interface Props {
  gameData: GameData;
  buildRules: readonly BuildRule[];
  itemSets: TableHandle<"itemSets">;
}

const filterSchema = z.object({ champion: z.string(), condition: z.string() });
type Filter = z.infer<typeof filterSchema>;

/** Below this many games, the suggestion comes with a small-sample warning. */
const SMALL_SAMPLE = 5;

/** An item sold in at least this share of the games it was bought in shows as "usually sold". */
const USUALLY_SOLD_SHARE = 0.5;

/**
 * What pro ADCs built, from games synced off Leaguepedia. Pick a champion,
 * narrow the games with any build rule condition, and save the suggestion
 * as an item set to review and edit in the Item sets grid.
 */
export function ProBuildsScreen({ gameData, buildRules, itemSets }: Props) {
  const [snapshot, setSnapshot] = useState<ProSnapshot | null>();
  const [timelines, setTimelines] = useState<ProTimelines>({});
  const [error, setError] = useState<string>();
  const [syncing, setSyncing] = useState(false);
  const [savedName, setSavedName] = useState<string>();
  const [filter, setFilter] = useLocalStorage<Filter>(
    "lol-brain.proFilter",
    { champion: "", condition: "always" },
    (value) => filterSchema.parse(value),
  );

  useEffect(() => {
    Promise.all([api.proGames(), api.proTimelines()])
      .then(([games, saved]) => {
        setSnapshot(games);
        setTimelines(saved);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
      });
  }, []);

  const sync = () => {
    setSyncing(true);
    setError(undefined);
    api
      .syncProGames()
      .then(async ({ snapshot: next, skippedGames, missingBuildOrders }) => {
        setSnapshot(next);
        setTimelines(await api.proTimelines());
        const notes = [
          skippedGames.length > 0 &&
            `${plural(skippedGames.length, "game")} left out because Leaguepedia has not filled in all ten players yet.`,
          missingBuildOrders.length > 0 &&
            `${plural(missingBuildOrders.length, "game")} without a timeline on Leaguepedia, so no build order for those.`,
        ].filter(Boolean);
        if (notes.length > 0) setError(notes.join(" "));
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
      { byName: gameData.findItem, byId: gameData.findItemById },
      timelines,
    );
  }, [snapshot, timelines, champion, parsed, gameData]);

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

  const usuallySold = useMemo(
    () =>
      (summary?.items ?? []).filter((i) => i.sold > 0 && i.sold / i.games >= USUALLY_SOLD_SHARE),
    [summary],
  );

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
            {syncing
              ? "Syncing… (first time takes a minute or two)"
              : snapshot
                ? "Sync again"
                : "Sync from Leaguepedia"}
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
          No pro games yet. Sync to download every game of {source || "the event"}. The first sync
          also downloads each game&apos;s build order and takes a minute or two.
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
                  <ItemRow label="Start" names={summary.suggestion.starter} gameData={gameData} />
                  <ItemRow
                    label={summary.suggestion.ordered ? "Build order" : "Core"}
                    names={summary.suggestion.buildOrder}
                    gameData={gameData}
                    numbered={summary.suggestion.ordered}
                  />
                  <ItemRow
                    label="Situational"
                    names={summary.suggestion.situational}
                    gameData={gameData}
                  />
                  {usuallySold.length > 0 && (
                    <p className="set-notes">
                      Usually sold:{" "}
                      {usuallySold
                        .map(
                          (i) =>
                            `${i.name} (around ${formatGameTime(i.averageSoldAt ?? 0)}, ${i.sold} of ${i.games} games)`,
                        )
                        .join(", ")}
                    </p>
                  )}
                  <p className="set-notes">
                    {summary.suggestion.ordered
                      ? `Build order from the ${plural(summary.gamesWithTimeline, "game")} with a timeline on Leaguepedia.`
                      : "No timelines yet, so items are ranked by how often pros finished with them, not buy order."}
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
                <ProItemTable
                  items={summary.items}
                  gameCount={summary.games.length}
                  gameData={gameData}
                />
              </section>

              <section aria-labelledby="pro-games-heading">
                <h2 id="pro-games-heading">Games</h2>
                <ol className="pro-games">
                  {summary.games.map((g) => (
                    <ProGameCard key={`${g.game.id}-${g.view.side}`} game={g} gameData={gameData} />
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
