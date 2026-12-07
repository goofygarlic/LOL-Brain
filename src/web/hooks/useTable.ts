import { useCallback, useEffect, useRef, useState } from "react";
import type { TableName, TableRows } from "../../core";
import { api } from "../api";

export type SaveState = "idle" | "saving" | "saved" | "error";

export interface TableHandle<T extends TableName> {
  rows: TableRows[T];
  loading: boolean;
  error: string | undefined;
  saveState: SaveState;
  setRows: (rows: TableRows[T]) => void;
}

const SAVE_DELAY_MS = 400;

/**
 * Loads a table once and autosaves every change shortly after you stop
 * typing, like a spreadsheet. The screen updates immediately; saving
 * happens in the background.
 */
export function useTable<T extends TableName>(table: T): TableHandle<T> {
  const [rows, setLocalRows] = useState<TableRows[T]>([] as TableRows[T]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let cancelled = false;
    api
      .readTable(table)
      .then((loaded) => {
        if (!cancelled) setLocalRows(loaded);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [table]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const setRows = useCallback(
    (next: TableRows[T]) => {
      setLocalRows(next);
      setSaveState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        api
          .writeTable(table, next)
          .then(() => {
            setSaveState("saved");
            setError(undefined);
          })
          .catch((e: unknown) => {
            setSaveState("error");
            setError(e instanceof Error ? e.message : String(e));
          });
      }, SAVE_DELAY_MS);
    },
    [table],
  );

  return { rows, loading, error, saveState, setRows };
}
