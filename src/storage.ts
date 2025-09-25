import AsyncStorage from "@react-native-async-storage/async-storage";
import { addDays, diffDaysLocal, diffDaysUTC } from "./date";

const KEY = "pushup.challenge.v1";

export type SetEntry = { value: number; savedAtISO?: string }; // NEW
export type SavedData = {
  startDateISO: string;
  setsByDay: Record<number, SetEntry[]>; // CHANGED: number[] -> SetEntry[]
};

function migrateSetsByDay(
  setsByDay:
    | Record<number, unknown>
    | Record<string, unknown>
    | undefined
    | null
): Record<number, SetEntry[]> {
  const out: Record<number, SetEntry[]> = {};
  if (!setsByDay) return out;

  // Object.keys returns string[], so parse to number before indexing
  for (const k of Object.keys(setsByDay) as string[]) {
    const idx = Number(k);
    if (Number.isNaN(idx)) continue;

    // Access via string index to satisfy TS when source may be string-keys
    const raw = (setsByDay as Record<string, unknown>)[k];

    if (Array.isArray(raw)) {
      const arr = raw as unknown[];

      // Legacy shape: number[]
      if (arr.length > 0 && typeof arr[0] === "number") {
        out[idx] = (arr as number[]).map((v) => ({ value: v }));
        continue;
      }

      // New shape: SetEntry[] (be defensive in case of partial fields)
      out[idx] = (arr as Partial<SetEntry>[]).map((s) => ({
        value: typeof s.value === "number" ? s.value : 0,
        savedAtISO: s.savedAtISO,
      }));
    }
  }
  return out;
}

export async function load(): Promise<SavedData | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return null;

  const parsed = JSON.parse(raw);
  parsed.setsByDay = migrateSetsByDay(parsed.setsByDay);
  return parsed as SavedData;
}

export async function save(data: SavedData): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(data));
}

export async function reset(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}

// --- Remap while preserving timestamps ---
export function remapSetsByDay(
  oldSets: Record<number, SetEntry[]>,
  oldStartISO: string,
  newStartISO: string
): Record<number, SetEntry[]> {
  const result: Record<number, SetEntry[]> = {};
  const oldStart = new Date(oldStartISO);
  const newStart = new Date(newStartISO);

  for (const k of Object.keys(oldSets || {})) {
    const idx = Number(k);
    if (Number.isNaN(idx)) continue;
    const absDate = addDays(oldStart, idx);
    const newIdx = diffDaysLocal(absDate, newStart);
    if (newIdx >= 0 && newIdx <= 29) {
      result[newIdx] = oldSets[idx];
    }
  }
  return result;
}
