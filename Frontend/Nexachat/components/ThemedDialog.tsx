import React, { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts } from "@/constants/theme";

/*
 * ============================================================
 * ThemedDialog: the app's one dialog + toast, replacing the
 * white system Alert with the NexaChat glass palette.
 * ============================================================
 *
 *   const i = await showDialog({ title, message, buttons })
 *     -> resolves with the index of the pressed button
 *        (or -1 when dismissed with back / backdrop)
 *   showToast("Saved to NexaChat Images")
 *
 * <DialogHost /> is mounted once in app/_layout.tsx. Calls made
 * before it mounts are queued, never lost.
 * ============================================================
 */

export const dialogColors = {
  surface: "#1C120E",
  surfaceRaised: "#302019",
  border: "#80583C",
  accent: "#F4BF80",
  copper: "#C77C3B",
  text: "#FFF5EB",
  textMuted: "#BBA79A",
  danger: "#E06C60",
};

export type DialogButton = {
  text: string;
  /** "secondary": the muted look of Cancel, but a real choice */
  style?: "default" | "cancel" | "destructive" | "secondary";
  /** optional leading icon (e.g. a trash can on "Delete Chat") */
  icon?: React.ReactNode;
};

export type DialogOptions = {
  title: string;
  message?: string;
  buttons?: DialogButton[];
  /** backdrop / hardware back closes it (resolves -1). Default true. */
  cancelable?: boolean;
};

type Pending = DialogOptions & { resolve: (index: number) => void };

let queue: Pending[] = [];
let listener: (() => void) | null = null;
let toastListener: ((text: string) => void) | null = null;
let pendingToast: string | null = null;

const notify = () => listener?.();

export const showDialog = (options: DialogOptions): Promise<number> =>
  new Promise((resolve) => {
    queue.push({ ...options, resolve });
    notify();
  });

/** Yes/no helper. Resolves true for the confirm button. */
export const confirmDialog = async (
  title: string,
  message: string,
  confirmText = "OK",
  destructive = false
): Promise<boolean> =>
  (await showDialog({
    title,
    message,
    buttons: [
      { text: "Cancel", style: "cancel" },
      { text: confirmText, style: destructive ? "destructive" : "default" },
    ],
  })) === 1;

/**
 * Drop-in for React Native's Alert.alert (same arguments), drawn with the
 * NexaChat dialog instead of the white system alert. The pressed button's
 * onPress runs; dismissing runs the cancel button's onPress, like Alert.
 */
export type AlertButton = {
  text?: string;
  style?: "default" | "cancel" | "destructive";
  onPress?: () => void;
};

export const themedAlert = (
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: { cancelable?: boolean }
): void => {
  const list: AlertButton[] = buttons?.length ? buttons : [{ text: "OK" }];
  void showDialog({
    title,
    message,
    buttons: list.map((b) => ({ text: b.text ?? "OK", style: b.style })),
    cancelable: options?.cancelable ?? true,
  }).then((index) => {
    const pressed = index >= 0 ? list[index] : list.find((b) => b.style === "cancel");
    pressed?.onPress?.();
  });
};

export const showToast = (text: string) => {
  if (toastListener) toastListener(text);
  else pendingToast = text;
};

export const DialogHost = () => {
  const insets = useSafeAreaInsets();
  const [, force] = useState(0);
  // a toast shown before the host mounted is picked up by the first render
  const [toast, setToast] = useState<string | null>(() => pendingToast);

  useEffect(() => {
    listener = () => force((n) => n + 1);
    toastListener = (text) => setToast(text);
    pendingToast = null;
    // a dialog queued between the first render and this effect
    if (queue.length) listener();
    return () => {
      listener = null;
      toastListener = null;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  const current = queue[0];

  const close = (index: number) => {
    const item = queue.shift();
    item?.resolve(index);
    force((n) => n + 1);
  };

  const buttons = current?.buttons?.length
    ? current.buttons
    : [{ text: "OK", style: "default" as const }];
  const cancelIndex = buttons.findIndex((b) => b.style === "cancel");
  const dismissable = current?.cancelable !== false;

  return (
    <>
      <Modal
        visible={!!current}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => dismissable && close(cancelIndex)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => dismissable && close(cancelIndex)}
          accessibilityLabel="Close dialog"
        >
          {/* inner Pressable swallows taps so the card itself never closes */}
          <Pressable style={styles.card} onPress={() => {}} accessibilityRole="alert">
            <Text style={styles.title}>{current?.title}</Text>
            {!!current?.message && <Text style={styles.message}>{current.message}</Text>}
            <View style={[styles.row, buttons.length > 2 && styles.column]}>
              {buttons.map((b, i) => (
                <Pressable
                  key={`${b.text}-${i}`}
                  onPress={() => close(i)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.button,
                    buttons.length > 2 && styles.buttonFull,
                    (b.style === "cancel" || b.style === "secondary") && styles.buttonCancel,
                    b.style === "destructive" && styles.buttonDanger,
                    (b.style === undefined || b.style === "default") && styles.buttonPrimary,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  {b.icon}
                  <Text
                    style={[
                      styles.buttonText,
                      b.style === "cancel" && { color: dialogColors.textMuted },
                      b.style === "secondary" && { color: dialogColors.text },
                      b.style === "destructive" && { color: dialogColors.text },
                      (b.style === undefined || b.style === "default") && {
                        color: dialogColors.surface,
                      },
                    ]}
                  >
                    {b.text}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {toast && (
        <Animated.View
          entering={FadeInDown.duration(180)}
          exiting={FadeOutDown.duration(180)}
          pointerEvents="none"
          style={[styles.toast, { bottom: insets.bottom + 96 }]}
        >
          <Text style={styles.toastText}>{toast}</Text>
        </Animated.View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(10,5,3,0.66)",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 24,
    padding: 22,
    backgroundColor: dialogColors.surface,
    borderWidth: 1,
    borderColor: dialogColors.border,
    gap: 10,
  },
  title: { color: dialogColors.text, fontFamily: fonts.bold, fontSize: 18 },
  message: {
    color: dialogColors.textMuted,
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 10 },
  column: { flexDirection: "column", alignItems: "stretch" },
  button: {
    minWidth: 92,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    borderWidth: 1,
  },
  buttonFull: { width: "100%" },
  buttonPrimary: { backgroundColor: dialogColors.accent, borderColor: dialogColors.accent },
  buttonCancel: { backgroundColor: dialogColors.surfaceRaised, borderColor: dialogColors.border },
  buttonDanger: { backgroundColor: dialogColors.danger, borderColor: dialogColors.danger },
  buttonText: { fontFamily: fonts.bold, fontSize: 14 },
  toast: {
    position: "absolute",
    alignSelf: "center",
    maxWidth: "86%",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: dialogColors.surfaceRaised,
    borderWidth: 1,
    borderColor: dialogColors.border,
  },
  toastText: { color: dialogColors.text, fontFamily: fonts.semibold, fontSize: 13 },
});
