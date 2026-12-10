import type { ColDef, ValueGetterParams, ValueParserParams } from "ag-grid-community";
import {
  type ColumnSpec,
  COLUMNS,
  damageFirst,
  isManualTag,
  joinList,
  MANUAL_TAGS,
  splitList,
  type TableName,
  tryParseCondition,
} from "../../core";
import type { GameData } from "../gameData";

export type Row = Record<string, unknown> & { id: string };

export interface ValidationContext {
  gameData: GameData;
  itemSetNames: readonly string[];
}

/** Returns a problem message for a cell, or undefined if it looks fine. Blank cells are fine. */
export type Validator = (value: unknown, row: Row) => string | undefined;

/**
 * Builds AG Grid columns from the shared column metadata in core/columns.ts.
 * Each column kind decides how cells are shown, edited and checked.
 */
export function buildColumnDefs(table: TableName, ctx: ValidationContext): ColDef<Row>[] {
  return COLUMNS[table]
    .filter((spec) => !spec.hidden)
    .map((spec) => withValidation(baseColumn(spec), validatorFor(table, spec, ctx)));
}

function baseColumn(spec: ColumnSpec): ColDef<Row> {
  const col: ColDef<Row> = { colId: spec.field, field: spec.field, headerName: spec.header };

  switch (spec.kind) {
    case "list":
      // List cells are edited as "A | B | C" text and stored as arrays, so they use a getter instead of `field`.
      return {
        colId: spec.field,
        headerName: spec.header,
        valueGetter: (p: ValueGetterParams<Row>) => {
          const list = (p.data?.[spec.field] ?? []) as string[];
          return joinList(spec.field === "tags" ? damageFirst(list) : list);
        },
        valueParser: (p: ValueParserParams<Row>) =>
          spec.field === "tags" ? parseTags(p.newValue) : splitList(p.newValue),
        headerTooltip:
          spec.field === "tags"
            ? `Separate with |. Tags: ${MANUAL_TAGS.join(", ")}`
            : "Separate with |",
        flex: 2,
      };
    case "longText":
      return {
        ...col,
        cellEditor: "agLargeTextCellEditor",
        cellEditorPopup: true,
        cellEditorParams: { maxLength: 2000, rows: 6, cols: 50 },
        tooltip: true,
        flex: 2,
      };
    case "number":
      return {
        ...col,
        cellDataType: "number",
        valueParser: (p: ValueParserParams<Row>) => parseNumber(spec.field, p.newValue),
        width: 110,
      };
    case "score":
      // Shaded like a heat map, so strong and weak phases stand out down a column.
      return {
        ...col,
        cellDataType: "number",
        valueParser: (p: ValueParserParams<Row>) => parseScore(p.newValue),
        cellClass: (p) => `score-cell score-${String(p.value)}`,
        headerTooltip: "1 (weak) to 5 (strong)",
        width: 120,
      };
    case "boolean":
      return { ...col, cellDataType: "boolean", width: 70 };
    case "champion":
      return { ...col, minWidth: 130, flex: 1 };
    case "text":
      if (spec.field === "status") {
        return {
          ...col,
          cellEditor: "agSelectCellEditor",
          cellEditorParams: { values: ["mine", "draft"] },
          width: 100,
        };
      }
      return { ...col, flex: spec.field === "condition" ? 3 : 1, minWidth: 140 };
  }
}

function validatorFor(
  table: TableName,
  spec: ColumnSpec,
  ctx: ValidationContext,
): Validator | undefined {
  if (spec.kind === "champion") {
    return (value) =>
      typeof value === "string" && value.trim() && !ctx.gameData.registry.find(value)
        ? `Unknown champion "${value}"`
        : undefined;
  }
  if (table === "itemSets" && spec.kind === "list") {
    return (value) => {
      const unknown = (value as string[]).filter((name) => !ctx.gameData.findItem(name));
      return unknown.length ? `Unknown items: ${unknown.join(", ")}` : undefined;
    };
  }
  if (table === "buildRules" && spec.field === "condition") {
    return (value) => {
      if (typeof value !== "string" || !value.trim()) return undefined;
      const result = tryParseCondition(value);
      if (!result.ok) return `${result.error.message} (at character ${result.error.offset + 1})`;
      return undefined;
    };
  }
  if (table === "buildRules" && spec.field === "itemSet") {
    const names = new Set(ctx.itemSetNames.map((n) => n.trim().toLowerCase()));
    return (value) =>
      typeof value === "string" && value.trim() && !names.has(value.trim().toLowerCase())
        ? `No item set named "${value}"`
        : undefined;
  }
  return undefined;
}

/** Highlights invalid cells in red and explains why on hover. */
function withValidation(col: ColDef<Row>, validate: Validator | undefined): ColDef<Row> {
  if (!validate) return col;
  const field = col.colId as string;
  const problem = (data: Row | undefined) => (data ? validate(data[field], data) : undefined);
  return {
    ...col,
    cellClassRules: { "cell-invalid": (p) => problem(p.data) !== undefined },
    // A problem message wins; otherwise keep the column's own tooltip (e.g. full text of long notes).
    tooltip: (p) => problem(p.data) ?? (col.tooltip === true ? (p.value as unknown) : undefined),
  };
}

/** Accepts "Heavy CC", "heavy-cc" or "heavy_cc"; drops anything that is not a known tag. */
export function parseTags(input: string): string[] {
  const tags = splitList(input).map((t) => t.toLowerCase().replace(/[\s-]+/g, "_"));
  return damageFirst(new Set(tags.filter(isManualTag)));
}

function parseNumber(field: string, raw: unknown): number | null {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  const n = Number(text);
  if (text === "" || Number.isNaN(n)) return field === "difficulty" ? null : 0;
  const whole = Math.round(n);
  if (field === "difficulty") return Math.min(5, Math.max(1, whole));
  // A comp target can ask for at most a full team of five.
  if (field === "min") return Math.min(5, Math.max(0, whole));
  return whole;
}

/** A 1-5 score. Anything outside the scale is pulled back onto it; blanks reset to an even 3. */
export function parseScore(raw: unknown): number {
  const n = Number(typeof raw === "string" ? raw.trim() : raw);
  if (raw === "" || raw === null || raw === undefined || Number.isNaN(n)) return 3;
  return Math.min(5, Math.max(1, Math.round(n)));
}
