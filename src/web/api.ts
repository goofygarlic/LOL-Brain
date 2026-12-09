import type { ProSnapshot, ProTimelines, StaticData, TableName, TableRows } from "../core";

/** Thin, typed wrappers over the local server's HTTP API. */

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body: unknown = await response.json();
  if (!response.ok) {
    const message = (body as { error?: string } | null)?.error ?? response.statusText;
    throw new Error(message);
  }
  return body as T;
}

export const api = {
  staticData: () => request<StaticData>("/api/static"),
  readTable: <T extends TableName>(table: T) => request<TableRows[T]>(`/api/tables/${table}`),
  writeTable: <T extends TableName>(table: T, rows: TableRows[T]) =>
    request<TableRows[T]>(`/api/tables/${table}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(rows),
    }),
  proGames: () => request<ProSnapshot | null>("/api/pro"),
  proTimelines: () => request<ProTimelines>("/api/pro/timelines"),
  syncProGames: () =>
    request<{ snapshot: ProSnapshot; skippedGames: string[]; missingBuildOrders: string[] }>(
      "/api/pro/sync",
      {
        method: "POST",
      },
    ),
};

export function championIconUrl(version: string, image: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${image}`;
}

export function itemIconUrl(version: string, image: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/item/${image}`;
}
