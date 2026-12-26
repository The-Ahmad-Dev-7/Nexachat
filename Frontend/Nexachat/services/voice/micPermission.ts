import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from "expo-audio";
import { Linking } from "react-native";

import { showDialog, showToast } from "@/components/ThemedDialog";

/*
 * Microphone permission, asked only when the user holds the mic:
 *   granted               -> "granted" (record now)
 *   never asked           -> NexaChat explanation, then the real OS
 *                            dialog; "asked" (recording starts on the
 *                            NEXT hold, so it never starts unnoticed)
 *   denied, can ask again -> same as never asked
 *   permanently denied    -> explanation + Open Settings; "denied"
 */

export type MicPermissionResult = "granted" | "asked" | "denied";

export const ensureMicPermission = async (): Promise<MicPermissionResult> => {
  let current;
  try {
    current = await getRecordingPermissionsAsync();
  } catch {
    return "denied";
  }
  if (current.granted) return "granted";

  if (current.status === "denied" && current.canAskAgain === false) {
    const choice = await showDialog({
      title: "Microphone is off",
      message:
        "NexaChat can't use your microphone. Turn it on in your device settings to send voice messages.",
      buttons: [{ text: "Open Settings" }, { text: "Not Now", style: "cancel" }],
    });
    if (choice === 0) void Linking.openSettings().catch(() => {});
    return "denied";
  }

  const choice = await showDialog({
    title: "Enable Microphone",
    message: "Allow NexaChat to access your microphone so you can record and send voice messages.",
    buttons: [{ text: "Allow Microphone" }, { text: "Not Now", style: "cancel" }],
  });
  if (choice !== 0) return "denied";

  let result;
  try {
    result = await requestRecordingPermissionsAsync();
  } catch {
    return "denied";
  }
  if (result.granted) {
    showToast("Microphone on. Hold the mic to record.");
    return "asked";
  }
  if (result.canAskAgain === false) {
    const again = await showDialog({
      title: "Microphone is off",
      message: "You can turn the microphone on for NexaChat in your device settings.",
      buttons: [{ text: "Open Settings" }, { text: "Not Now", style: "cancel" }],
    });
    if (again === 0) void Linking.openSettings().catch(() => {});
  }
  return "denied";
};
