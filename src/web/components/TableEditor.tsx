import {
  type CellEditRequestEvent,
  type ColDef,
  colorSchemeDarkBlue,
  type GridApi,
  type GridReadyEvent,
  themeQuartz,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { type ChangeEvent, useMemo, useRef, useState } from "react";
import { csvToTable, TABLES, type TableName, type TableRows, tableToCsv } from "../../core";
import type { GameData } from "../gameData";
import type { TableHandle } from "../hooks/useTable";
import { buildColumnDefs, type Row } from "./columnDefs";

const gridTheme = themeQuartz.withPart(colorSchemeDarkBlue);
const NO_COLUMNS: readonly ColDef<Row>[] = [];

interface Props<T extends TableName> {
  table: T;
  handle: TableHandle<T>;
  gameData: GameData;
  itemSetNames: readonly string[];
  /** Read-only columns computed elsewhere (e.g. pro stats), shown after the table's own. */
  extraColumns?: readonly ColDef<Row>[];
}

/**
 * A spreadsheet-style editor for one table: inline editing, sorting,
 * filtering, add and delete rows, and CSV import and export.
 *
 * The grid never changes rows itself (readOnlyEdit). Each edit comes back as
 * an event and produces a new rows array, so React state stays the single
 * source of truth and every change autosaves through useTable.
 */
export function TableEditor<T extends TableName>({
  table,
  handle,
  gameData,
  itemSetNames,
  extraColumns = NO_COLUMNS,
}: Props<T>) {
  const gridApi = useRef<GridApi<Row>>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);

  // Every table row has an id; the cast bridges the per-table types to the grid's generic row.
  const rows = handle.rows as unknown as Row[];
  const save = (next: Row[]) => {
    handle.setRows(next as unknown as TableRows[T]);
  };

  const columnDefs = useMemo(
    () => [
      ...buildColumnDefs(table, { gameData, itemSetNames }),
      ...extraColumns.map((col) => ({ ...col, editable: false })),
    ],
    [table, gameData, itemSetNames, extraColumns],
  );

  const onCellEditRequest = (event: CellEditRequestEvent<Row>) => {
    const field = event.colDef.colId;
    if (!field) return;
    const { id } = event.data;
    const value = event.newValue as unknown;
    save(rows.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const addRow = () => {
    // Parsing an empty object fills every column with its default, including a fresh id.
    const [blank] = TABLES[table].parse([{}]) as Row[];
    if (blank) save([...rows, blank]);
  };

  const deleteSelected = () => {
    const selected = new Set(gridApi.current?.getSelectedRows().map((row) => row.id));
    if (selected.size > 0) save(rows.filter((row) => !selected.has(row.id)));
  };

  const exportCsv = () => {
    const csv = tableToCsv(table, handle.rows);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: `${table}.csv`,
    });
    link.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow re-importing the same file
    if (!file) return;
    const result = csvToTable(table, await file.text());
    if (result.ok) {
      setImportErrors([]);
      handle.setRows(result.rows);
    } else {
      setImportErrors(result.errors);
    }
  };

  return (
    <section className="table-editor">
      <div className="toolbar">
        <button onClick={addRow}>Add row</button>
        <button onClick={deleteSelected}>Delete selected</button>
        <input
          className="search"
          type="search"
          placeholder="Search…"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
          }}
        />
        <span className="spacer" />
        <button onClick={exportCsv}>Export CSV</button>
        <button onClick={() => fileInput.current?.click()}>Import CSV</button>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => void importCsv(e)}
        />
        <SaveIndicator state={handle.saveState} />
      </div>

      {handle.error && <p className="banner error">{handle.error}</p>}
      {importErrors.length > 0 && (
        <div className="banner error">
          <strong>Import cancelled, nothing was changed:</strong>
          <ul>
            {importErrors.slice(0, 10).map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid">
        <AgGridReact<Row>
          theme={gridTheme}
          rowData={rows}
          columnDefs={columnDefs}
          getRowId={(p) => p.data.id}
          defaultColDef={{
            editable: true,
            sortable: true,
            filter: true,
            resizable: true,
            minWidth: 80,
          }}
          readOnlyEdit
          onCellEditRequest={onCellEditRequest}
          rowSelection={{ mode: "multiRow" }}
          quickFilterText={filter}
          tooltipShowDelay={300}
          loading={handle.loading}
          stopEditingWhenCellsLoseFocus
          onGridReady={(e: GridReadyEvent<Row>) => {
            gridApi.current = e.api;
          }}
        />
      </div>
    </section>
  );
}

function SaveIndicator({ state }: { state: TableHandle<TableName>["saveState"] }) {
  const label = { idle: "", saving: "Saving…", saved: "Saved", error: "Not saved" }[state];
  return <span className={`save-state ${state}`}>{label}</span>;
}
