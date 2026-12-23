import type { GenericStorage } from "@zama-fhe/sdk";

/** The prefix under which the Zama SDK caches decrypted values, and its list of them. */
const FIGURES = "zama:decrypt";
const FIGURE_LIST = `${FIGURES}:keys`;

/**
 * The SDK writes every decrypted value to one storage, next to the permit and its key. On disk, salaries would outlive
 * the visit as plain text. Here they stay in this tab's memory, and only the permit and its key go to `disk`.
 */
export function figureStorage(disk: GenericStorage): GenericStorage {
  const memory = new Map<string, unknown>();
  const isFigure = (key: string) => key === FIGURES || key.startsWith(`${FIGURES}:`);
  return {
    get: async <T>(key: string) => (isFigure(key) ? ((memory.get(key) as T | undefined) ?? null) : disk.get<T>(key)),
    set: async (key, value) => (isFigure(key) ? void memory.set(key, value) : disk.set(key, value)),
    delete: async (key) => (isFigure(key) ? void memory.delete(key) : disk.delete(key)),
  };
}

/** Removes figures that an earlier version of this app left on disk. The list goes last, so an interrupted run is repeated. */
export async function forgetSavedFigures(disk: GenericStorage): Promise<void> {
  const keys = await disk.get(FIGURE_LIST);
  if (!Array.isArray(keys)) return;
  await Promise.all(keys.filter((k): k is string => typeof k === "string").map((k) => disk.delete(k)));
  await disk.delete(FIGURE_LIST);
}
