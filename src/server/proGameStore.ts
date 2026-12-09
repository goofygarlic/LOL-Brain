import {
  type ProSnapshot,
  proSnapshotSchema,
  type ProTimelines,
  proTimelinesFileSchema,
} from "../core";
import { readIfExists, writeJsonAtomic } from "./jsonFile";

/**
 * The last Leaguepedia sync, saved as one JSON file in the data folder so
 * the app works offline and only talks to Leaguepedia when you ask it to.
 */
export class ProGameStore {
  constructor(private readonly file: string) {}

  /** The saved snapshot, or undefined if you have never synced. */
  async read(): Promise<ProSnapshot | undefined> {
    const text = await readIfExists(this.file);
    return text === undefined ? undefined : proSnapshotSchema.parse(JSON.parse(text));
  }

  async write(snapshot: ProSnapshot): Promise<void> {
    await writeJsonAtomic(this.file, proSnapshotSchema.parse(snapshot));
  }
}

/**
 * Purchases and sales per pro game, kept separately from the snapshot and
 * never replaced: a game's timeline never changes, so each is downloaded once.
 */
export class ProTimelineStore {
  constructor(private readonly file: string) {}

  async read(): Promise<ProTimelines> {
    const text = await readIfExists(this.file);
    return text === undefined ? {} : proTimelinesFileSchema.parse(JSON.parse(text)).timelines;
  }

  /** Adds timelines for more games, keeping the ones already saved. */
  async add(timelines: ProTimelines): Promise<void> {
    if (Object.keys(timelines).length === 0) return;
    const merged = { ...(await this.read()), ...timelines };
    await writeJsonAtomic(this.file, proTimelinesFileSchema.parse({ timelines: merged }));
  }
}
