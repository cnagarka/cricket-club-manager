import AsyncStorage from "@react-native-async-storage/async-storage";
import type { State } from "@cricket-club/core";

const STORAGE_KEY = "@cricket-club-manager/state/v1";

export async function readClubState(): Promise<State | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  const data = JSON.parse(raw) as { version: number; state: State };
  if (data.version !== 1 || !data.state ||
      typeof data.state.clubName !== "string" ||
      !Array.isArray(data.state.matches) || data.state.matches.length === 0 ||
      !Array.isArray(data.state.roster)) {
    throw new Error("The saved club records could not be read. They have not been overwritten.");
  }
  return data.state;
}

export async function writeClubState(state: State): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state }));
}
