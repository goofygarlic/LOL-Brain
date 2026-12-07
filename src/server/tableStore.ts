import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { TABLES, type TableName, type TableRows } from "../core";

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
    await mkdir(this.dataDir, { recursive: true });
    // Write to a temp file and rename, so a crash mid-write never leaves a half-written table.
    const target = this.#fileFor(table);
    const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(valid, null, 2) + "\n", "utf8");
    await rename(temp, target);
    return valid;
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

async function readIfExists(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}
