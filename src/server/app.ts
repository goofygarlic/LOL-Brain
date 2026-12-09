import { Hono } from "hono";
import { ZodError } from "zod";
import { DEFAULT_PRO_EVENTS, isTableName, nextProSyncAt } from "../core";
import type { DataDragon } from "./dataDragon";
import type { Leaguepedia } from "./leaguepedia";
import type { ProGameStore } from "./proGameStore";
import type { TableStore } from "./tableStore";

export interface AppDeps {
  store: TableStore;
  dataDragon: Pick<DataDragon, "get">;
  proGames: ProGameStore;
  leaguepedia: Pick<Leaguepedia, "sync">;
  /** The clock, so tests can move time forward. */
  now?: () => Date;
}

/** The HTTP API. Built from injected dependencies so tests can use temp folders and fake data. */
export function createApi({
  store,
  dataDragon,
  proGames,
  leaguepedia,
  now = () => new Date(),
}: AppDeps): Hono {
  const api = new Hono();
  let syncing = false;

  api.get("/health", (c) => c.json({ ok: true }));

  api.get("/static", async (c) => {
    try {
      return c.json(await dataDragon.get());
    } catch (error) {
      return c.json({ error: (error as Error).message }, 503);
    }
  });

  api.get("/tables/:table", async (c) => {
    const table = c.req.param("table");
    if (!isTableName(table)) return c.json({ error: `Unknown table "${table}"` }, 404);
    return c.json(await store.read(table));
  });

  api.put("/tables/:table", async (c) => {
    const table = c.req.param("table");
    if (!isTableName(table)) return c.json({ error: `Unknown table "${table}"` }, 404);
    try {
      return c.json(await store.write(table, await c.req.json()));
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json({ error: "Some rows are invalid", issues: error.issues }, 400);
      }
      if (error instanceof SyntaxError) return c.json({ error: "Body is not valid JSON" }, 400);
      throw error;
    }
  });

  /** The last pro game sync. `null` until you sync once. */
  api.get("/pro", async (c) => c.json((await proGames.read()) ?? null));

  /**
   * Downloads the default pro events from Leaguepedia and replaces the saved
   * games. Refused within PRO_SYNC_COOLDOWN_MS of the last successful sync.
   */
  api.post("/pro/sync", async (c) => {
    if (syncing) return c.json({ error: "A sync is already running" }, 409);
    // Claimed before the first await, so two quick presses cannot both get through.
    syncing = true;
    try {
      const next = nextProSyncAt((await proGames.read())?.syncedAt, now());
      if (next) {
        return c.json(
          { error: `Synced recently. Next sync allowed ${next.toISOString()}`, nextSyncAt: next },
          429,
        );
      }
      const { snapshot, skippedGames } = await leaguepedia.sync(DEFAULT_PRO_EVENTS, now());
      await proGames.write(snapshot);
      return c.json({ snapshot, skippedGames });
    } catch (error) {
      return c.json({ error: (error as Error).message }, 502);
    } finally {
      syncing = false;
    }
  });

  return api;
}
