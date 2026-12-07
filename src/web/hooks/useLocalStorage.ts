import { useEffect, useState } from "react";

/**
 * Like useState, but remembered across page reloads. Stored values are
 * checked with `parse` (e.g. a Zod schema's parse) because anything can be in
 * localStorage, including data saved by an older version of the app.
 */
export function useLocalStorage<T>(
  key: string,
  initial: T,
  parse: (value: unknown) => T,
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : parse(JSON.parse(stored));
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue];
}
