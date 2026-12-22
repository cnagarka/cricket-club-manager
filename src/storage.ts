import type { State } from "./model";

// Replace this adapter with an authenticated, versioned API when adding sync.
const KEY = "cricket-club-manager.v1";
type Stored = { state: State; revision: number };

export function readRecords(): {state: State | null; revision: number} {
  const value = localStorage.getItem(KEY);
  if (!value) return { state: null, revision: 0 };
  const stored = JSON.parse(value) as Stored;
  if (!stored.state || !Array.isArray(stored.state.matches) || !Array.isArray(stored.state.roster) || !Number.isSafeInteger(stored.revision)) {
    throw new Error("Saved records could not be read.");
  }
  return stored;
}

export function writeRecords(state: State, expectedRevision: number): { revision: number } {
  const current = readRecords();
  if (current.revision !== expectedRevision) {
    throw new Error("Records changed in another tab. Refresh before continuing.");
  }
  const revision = expectedRevision + 1;
  localStorage.setItem(KEY, JSON.stringify({ state, revision }));
  return { revision };
}
