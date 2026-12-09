import { useEffect, useState } from "react";
import type { ProGame } from "../../core";
import { api } from "../api";

const NO_GAMES: readonly ProGame[] = [];

/**
 * The last synced pro games, loaded once when a screen mounts. Screens
 * that only read pro games use this; syncing stays on the Pro builds tab.
 */
export function useProGames(): { games: readonly ProGame[]; error: string | undefined } {
  const [games, setGames] = useState<readonly ProGame[]>(NO_GAMES);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    api
      .proGames()
      .then((snapshot) => {
        if (!cancelled) setGames(snapshot?.games ?? NO_GAMES);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { games, error };
}
