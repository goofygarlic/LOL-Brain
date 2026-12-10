import { joinList, parseCsv, splitList, toCsv } from "./csv";
import { TABLES, type TableName, type TableRows } from "./schema";

/**
 * Column metadata shared by the grid editor and CSV import/export, so a new
 * column is declared once and shows up everywhere.
 */
export type ColumnKind = "text" | "longText" | "list" | "number" | "score" | "boolean" | "champion";

export interface ColumnSpec {
  field: string;
  header: string;
  kind: ColumnKind;
  /** Hidden from the grid (e.g. row ids) but still exported. */
  hidden?: boolean;
}

export const COLUMNS: Record<TableName, readonly ColumnSpec[]> = {
  championTags: [
    { field: "id", header: "Id", kind: "text", hidden: true },
    { field: "champion", header: "Champion", kind: "champion" },
    { field: "tags", header: "Tags", kind: "list" },
    { field: "notes", header: "Notes", kind: "longText" },
  ],
  itemSets: [
    { field: "id", header: "Id", kind: "text", hidden: true },
    { field: "name", header: "Name", kind: "text" },
    { field: "champion", header: "Champion", kind: "champion" },
    { field: "starter", header: "Starter", kind: "list" },
    { field: "core", header: "Core", kind: "list" },
    { field: "situational", header: "Situational", kind: "list" },
    { field: "notes", header: "Notes", kind: "longText" },
  ],
  buildRules: [
    { field: "id", header: "Id", kind: "text", hidden: true },
    { field: "enabled", header: "On", kind: "boolean" },
    { field: "champion", header: "Champion", kind: "champion" },
    { field: "condition", header: "Condition", kind: "text" },
    { field: "itemSet", header: "Item set", kind: "text" },
    { field: "priority", header: "Priority", kind: "number" },
  ],
  matchupNotes: [
    { field: "id", header: "Id", kind: "text", hidden: true },
    { field: "myChampion", header: "My champion", kind: "champion" },
    { field: "mySupport", header: "My support", kind: "champion" },
    { field: "enemyAdc", header: "Enemy ADC", kind: "champion" },
    { field: "enemySupport", header: "Enemy support", kind: "champion" },
    { field: "difficulty", header: "Difficulty", kind: "number" },
    { field: "levelOneTwo", header: "Level 1-2", kind: "longText" },
    { field: "allInWindows", header: "All-in windows", kind: "longText" },
    { field: "dangerAbilities", header: "Danger abilities", kind: "longText" },
    { field: "recallTiming", header: "Recall timing", kind: "longText" },
    { field: "waveGoal", header: "Wave goal", kind: "longText" },
    { field: "status", header: "Status", kind: "text" },
  ],
  compTargets: [
    { field: "id", header: "Id", kind: "text", hidden: true },
    { field: "enabled", header: "On", kind: "boolean" },
    { field: "name", header: "Name", kind: "text" },
    { field: "tags", header: "Tags", kind: "list" },
    { field: "min", header: "At least", kind: "number" },
    { field: "notes", header: "Notes", kind: "longText" },
  ],
  championPower: [
    { field: "id", header: "Id", kind: "text", hidden: true },
    { field: "champion", header: "Champion", kind: "champion" },
    { field: "lanePriority", header: "Lane priority", kind: "score" },
    { field: "early", header: "Early", kind: "score" },
    { field: "mid", header: "Mid", kind: "score" },
    { field: "late", header: "Late", kind: "score" },
    { field: "notes", header: "Notes", kind: "longText" },
  ],
};

type Row = Record<string, unknown>;

export function tableToCsv<T extends TableName>(table: T, rows: TableRows[T]): string {
  const columns = COLUMNS[table];
  const cells = (rows as Row[]).map((row) => columns.map((col) => formatCell(row[col.field], col)));
  return toCsv(
    columns.map((col) => col.header),
    cells,
  );
}

function formatCell(value: unknown, column: ColumnSpec): string {
  if (value === null || value === undefined) return "";
  if (column.kind === "list" && Array.isArray(value)) return joinList(value.map(String));
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

export type CsvImportResult<T extends TableName> =
  { ok: true; rows: TableRows[T] } | { ok: false; errors: string[] };

/**
 * Reads a CSV export back into typed rows. Columns are matched by header, so
 * reordering columns in Excel is fine. Missing ids are generated.
 */
export function csvToTable<T extends TableName>(
  table: T,
  text: string,
  newId: () => string = () => crypto.randomUUID(),
): CsvImportResult<T> {
  const [header = [], ...body] = parseCsv(text).filter((r) => r.some((cell) => cell.trim()));
  const columns = COLUMNS[table];
  const indexOf = new Map(header.map((name, i) => [name.trim().toLowerCase(), i]));

  const missing = columns.filter((c) => !c.hidden && !indexOf.has(c.header.toLowerCase()));
  if (missing.length > 0) {
    return { ok: false, errors: [`Missing columns: ${missing.map((c) => c.header).join(", ")}`] };
  }

  const raw = body.map((cells) => {
    const row: Row = {};
    for (const column of columns) {
      const index = indexOf.get(column.header.toLowerCase());
      const cell = index === undefined ? "" : (cells[index] ?? "").trim();
      row[column.field] = parseCell(cell, column);
    }
    row.id ??= newId();
    return row;
  });

  const result = TABLES[table].safeParse(raw);
  if (result.success) return { ok: true, rows: result.data as TableRows[T] };
  return {
    ok: false,
    // Paths start with the row index; +2 turns it into the spreadsheet row number (header is row 1).
    errors: result.error.issues.map((issue) => {
      const [rowIndex, field] = issue.path;
      return `Row ${Number(rowIndex) + 2}, ${String(field)}: ${issue.message}`;
    }),
  };
}

function parseCell(cell: string, column: ColumnSpec): unknown {
  switch (column.kind) {
    case "list":
      return column.field === "tags"
        ? splitList(cell).map((t) => t.toLowerCase())
        : splitList(cell);
    case "score":
      return cell === "" ? undefined : Number(cell);
    case "number":
      return cell === "" ? (column.field === "difficulty" ? null : undefined) : Number(cell);
    case "boolean":
      return cell === "" ? undefined : ["true", "yes", "1", "on"].includes(cell.toLowerCase());
    default:
      // Blank cells become undefined so the schema fills in each column's default.
      return cell === "" ? undefined : cell;
  }
}
