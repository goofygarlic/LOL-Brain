import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { existsSync } from "node:fs";
import path from "node:path";
import { createApi } from "./app";
import { DataDragon } from "./dataDragon";
import { Leaguepedia } from "./leaguepedia";
import { ProGameStore, ProTimelineStore } from "./proGameStore";
import { SEED_UPDATES } from "../core";
import { TableStore } from "./tableStore";

const root = process.cwd();
const port = Number(process.env.PORT ?? 5174);
const dataDir = path.resolve(process.env.LOL_BRAIN_DATA_DIR ?? path.join(root, "data"));
const distDir = path.join(root, "dist");

const store = new TableStore(dataDir, path.join(root, "seed"));
const seedUpdates = await store.applySeedUpdates(SEED_UPDATES);
if (seedUpdates.length > 0) console.log(`Seed updates applied: ${seedUpdates.join(", ")}`);

const app = new Hono();
app.route(
  "/api",
  createApi({
    store,
    dataDragon: new DataDragon(path.join(dataDir, "ddragon")),
    proGames: new ProGameStore(path.join(dataDir, "proGames.json")),
    proTimelines: new ProTimelineStore(path.join(dataDir, "proTimelines.json")),
    leaguepedia: new Leaguepedia(),
  }),
);

// After `npm run build`, the same server also serves the web app.
if (existsSync(distDir)) {
  app.use("/*", serveStatic({ root: path.relative(root, distDir) }));
}

// Listen on localhost only: the app is for this PC, not the network.
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`LOL Brain API on http://localhost:${info.port} (data in ${dataDir})`);
});
