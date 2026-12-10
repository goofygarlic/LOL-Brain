import { useEffect, useMemo, useState } from "react";
import type { StaticData } from "../core";
import { api } from "./api";
import { ChampionPowerScreen } from "./components/ChampionPowerScreen";
import { CompTargetsScreen } from "./components/CompTargetsScreen";
import { MatchupScreen } from "./components/MatchupScreen";
import { ProBuildsScreen } from "./components/ProBuildsScreen";
import { TableEditor } from "./components/TableEditor";
import { buildGameData } from "./gameData";
import { useLocalStorage } from "./hooks/useLocalStorage";
import { useTable } from "./hooks/useTable";

const TABS = [
  { id: "matchup", label: "Matchup" },
  { id: "proBuilds", label: "Pro builds" },
  { id: "itemSets", label: "Item sets" },
  { id: "buildRules", label: "Build rules" },
  { id: "matchupNotes", label: "Matchup notes" },
  { id: "compTargets", label: "Comp targets" },
  { id: "championTags", label: "Champion tags" },
  { id: "championPower", label: "Champion power" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function parseTab(value: unknown): TabId {
  const tab = TABS.find((t) => t.id === value);
  if (!tab) throw new Error(`Unknown tab ${String(value)}`);
  return tab.id;
}

export function App() {
  const [tab, setTab] = useLocalStorage<TabId>("lol-brain.tab", "matchup", parseTab);
  const [staticData, setStaticData] = useState<StaticData>();
  const [staticError, setStaticError] = useState<string>();

  const tables = {
    championTags: useTable("championTags"),
    itemSets: useTable("itemSets"),
    buildRules: useTable("buildRules"),
    matchupNotes: useTable("matchupNotes"),
    compTargets: useTable("compTargets"),
    championPower: useTable("championPower"),
  };

  useEffect(() => {
    api
      .staticData()
      .then(setStaticData)
      .catch((e: unknown) => {
        setStaticError(e instanceof Error ? e.message : String(e));
      });
  }, []);

  const championTagRows = tables.championTags.rows;
  const gameData = useMemo(
    () => (staticData ? buildGameData(staticData, championTagRows) : undefined),
    [staticData, championTagRows],
  );

  const itemSetNames = useMemo(
    () => tables.itemSets.rows.map((set) => set.name),
    [tables.itemSets.rows],
  );

  // One case per table keeps each editor's row type exact.
  const renderEditor = (
    table: Exclude<TabId, "matchup" | "proBuilds" | "compTargets" | "championPower">,
  ) => {
    if (!gameData) return null;
    const common = { gameData, itemSetNames };
    switch (table) {
      case "itemSets":
        return <TableEditor key={table} table={table} handle={tables.itemSets} {...common} />;
      case "buildRules":
        return <TableEditor key={table} table={table} handle={tables.buildRules} {...common} />;
      case "matchupNotes":
        return <TableEditor key={table} table={table} handle={tables.matchupNotes} {...common} />;
      case "championTags":
        return <TableEditor key={table} table={table} handle={tables.championTags} {...common} />;
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>LOL Brain</h1>
        <nav className="tabs" aria-label="Screens">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={t.id === tab ? "tab active" : "tab"}
              aria-current={t.id === tab ? "page" : undefined}
              onClick={() => {
                setTab(t.id);
              }}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {gameData && <span className="patch">Patch {gameData.version}</span>}
      </header>

      <main className="app-main">
        {staticError && <p className="banner error">Could not load champion data: {staticError}</p>}
        {!gameData && !staticError && <p className="muted">Loading champion data…</p>}
        {gameData && tab === "matchup" && (
          <MatchupScreen
            gameData={gameData}
            itemSets={tables.itemSets.rows}
            buildRules={tables.buildRules.rows}
            matchupNotes={tables.matchupNotes.rows}
            compTargets={tables.compTargets.rows}
            championPower={tables.championPower.rows}
          />
        )}
        {gameData && tab === "proBuilds" && (
          <ProBuildsScreen
            gameData={gameData}
            buildRules={tables.buildRules.rows}
            itemSets={tables.itemSets}
          />
        )}
        {gameData && tab === "compTargets" && (
          <CompTargetsScreen handle={tables.compTargets} gameData={gameData} />
        )}
        {gameData && tab === "championPower" && (
          <ChampionPowerScreen handle={tables.championPower} gameData={gameData} />
        )}
        {gameData &&
          tab !== "matchup" &&
          tab !== "championPower" &&
          tab !== "proBuilds" &&
          tab !== "compTargets" &&
          renderEditor(tab)}
      </main>
    </div>
  );
}
