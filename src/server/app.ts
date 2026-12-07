import { Hono } from "hono";
import { ZodError } from "zod";
import { isTableName } from "../core";
import type { DataDragon } from "./dataDragon";
import type { TableStore } from "./tableStore";

export interface AppDeps {
  store: TableStore;
  dataDragon: Pick<DataDragon, "get">;
}

/** The HTTP API. Built from injected dependencies so tests can use temp folders and fake data. */
export function createApi({ store, dataDragon }: AppDeps): Hono {
  const api = new Hono();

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

  return api;
}
