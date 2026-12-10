import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { applySeedUpdate, type SeedUpdate, TABLES, type TableName, type TableRows } from "../core";
import { readIfExists, writeJsonAtomic } from "./jsonFile";

/**
 * Keeps each table as a pretty-printed JSON file in the data folder.
 * Plain files mean you can back them up, diff them, or edit them by hand.
 */
export class TableStore {
  constructor(
    private readonly dataDir: string,
    private readonly seedDir?: string,
  ) {}

  async read<T extends TableName>(table: T): Promise<TableRows[T]> {
    const file = await this.#readFileOrSeed(table);
    if (file === undefined) return [] as TableRows[T];
    // Re-validating on read applies schema defaults, so older files gain new columns automatically.
    return TABLES[table].parse(JSON.parse(file)) as TableRows[T];
  }

  /** Validates and saves a whole table. Throws a ZodError if any row is invalid. */
  async write<T extends TableName>(table: T, rows: unknown): Promise<TableRows[T]> {
    const valid = TABLES[table].parse(rows) as TableRows[T];
    await writeJsonAtomic(this.#fileFor(table), valid);
    return valid;
  }

  /**
   * Runs each seed update that has not run against this data folder yet, and
   * records it in seedUpdates.json so it never runs twice. Returns the ids run.
   */
  async applySeedUpdates(updates: readonly SeedUpdate[]): Promise<string[]> {
    if (!this.seedDir) return [];
    const logFile = path.join(this.dataDir, "seedUpdates.json");
    const log = await readIfExists(logFile);
    const applied = new Set(
      log === undefined ? [] : seedUpdateLogSchema.parse(JSON.parse(log)).applied,
    );
    const pending = updates.filter((u) => !applied.has(u.id));
    if (pending.length === 0) return [];

    const seed = {
      championTags: await this.#readSeed("championTags"),
      compTargets: await this.#readSeed("compTargets"),
    };
    let tables = {
      championTags: await this.read("championTags"),
      compTargets: await this.read("compTargets"),
    };
    for (const update of pending) {
      tables = applySeedUpdate(update, tables, seed);
      applied.add(update.id);
    }
    await this.write("championTags", tables.championTags);
    await this.write("compTargets", tables.compTargets);
    await writeJsonAtomic(logFile, { applied: [...applied] });
    return pending.map((u) => u.id);
  }

  async #readSeed<T extends TableName>(table: T): Promise<TableRows[T]> {
    const file = this.seedDir && (await readIfExists(path.join(this.seedDir, `${table}.json`)));
    return (file ? TABLES[table].parse(JSON.parse(file)) : []) as TableRows[T];
  }

  #fileFor(table: TableName): string {
    return path.join(this.dataDir, `${table}.json`);
  }

  async #readFileOrSeed(table: TableName): Promise<string | undefined> {
    const target = this.#fileFor(table);
    const existing = await readIfExists(target);
    if (existing !== undefined || !this.seedDir) return existing;

    // First run: start from the example data in seed/, copied so the original stays untouched.
    const seed = path.join(this.seedDir, `${table}.json`);
    if ((await readIfExists(seed)) === undefined) return undefined;
    await mkdir(this.dataDir, { recursive: true });
    await copyFile(seed, target);
    return readFile(target, "utf8");
  }
}

const seedUpdateLogSchema = z.object({ applied: z.array(z.string()) });
