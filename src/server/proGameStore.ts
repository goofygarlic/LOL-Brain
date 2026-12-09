import { type ProSnapshot, proSnapshotSchema } from "../core";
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
