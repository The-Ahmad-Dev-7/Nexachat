import * as Haptics from "expo-haptics";
import { ensureSettingsLoaded, getCachedSettings } from "@/services/settingsStore";

/*
 * Light tap, gated by Settings > Haptic feedback. Safe to call anywhere:
 * the first call loads the saved preference (and, until it is known, the
 * default "on" applies), failures are swallowed.
 */
void ensureSettingsLoaded();

export const haptic = (kind: "tap" | "success" = "tap"): void => {
  if (!getCachedSettings().hapticFeedback) return;
  const run =
    kind === "success"
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
};
