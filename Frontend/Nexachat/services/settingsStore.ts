import AsyncStorage from "@react-native-async-storage/async-storage";

/*
 * Single owner of the app preferences, persisted as ONE JSON object under
 * "nexachat.settings.v1" (unchanged, so existing saved choices survive).
 * Keeps an in-memory copy so non-UI code (e.g. haptics) can read a setting
 * synchronously after the first load.
 */

export const SETTINGS_KEY = "nexachat.settings.v1";

export interface AppSettingsState {
  notificationsEnabled: boolean;
  messageSounds: boolean;
  hapticFeedback: boolean;
  autoDownloadImages: boolean;
  readReceipts: boolean;
  darkMode: boolean;
}

export const DEFAULT_SETTINGS: AppSettingsState = {
  notificationsEnabled: true,
  messageSounds: true,
  hapticFeedback: true,
  autoDownloadImages: true,
  readReceipts: true,
  darkMode: false,
};

let cache: AppSettingsState = DEFAULT_SETTINGS;
let loadedOnce: Promise<AppSettingsState> | null = null;

export const loadSettings = async (): Promise<AppSettingsState> => {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    cache = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    cache = DEFAULT_SETTINGS;
  }
  return cache;
};

/** Loads once, then answers from memory. */
export const ensureSettingsLoaded = (): Promise<AppSettingsState> => {
  if (!loadedOnce) loadedOnce = loadSettings();
  return loadedOnce;
};

export const getCachedSettings = (): AppSettingsState => cache;

export const saveSettings = async (
  patch: Partial<AppSettingsState>
): Promise<AppSettingsState> => {
  cache = { ...cache, ...patch };
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(cache));
  return cache;
};
