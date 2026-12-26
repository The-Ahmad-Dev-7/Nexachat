import React, { useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ScreenWrapper from "@/components/ScreenWrapper";
import BackButton from "@/components/BackButton";
import { fonts, mocha } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";

/**
 * Shared shell for Register and Login: mocha hero with decorative circles,
 * back button + "Need help?", and a dark rounded sheet that scrolls.
 * The hero collapses while the keyboard is open so the form keeps its room.
 * Android is `softwareKeyboardLayoutMode: resize` (window shrinks by itself),
 * so KeyboardAvoidingView only pads on iOS.
 */
export const AuthLayout = ({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) => {
  const insets = useSafeAreaInsets();
  const [kb, setKb] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKb(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKb(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    <ScreenWrapper padBottom={false}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={kb ? styles.heroSmall : styles.hero}>
          <View style={[styles.circle, styles.circleTop]} />
          <View style={[styles.circle, styles.circleLeft]} />
          <View style={styles.nav}>
            <BackButton iconsize={22} color="#FFFFFF" />
            {/* "Need help?" has no behaviour yet (as before) */}
            <Pressable hitSlop={10}>
              <Text style={styles.help}>Need help?</Text>
            </Pressable>
          </View>
        </View>

        <LinearGradient colors={mocha.sheet} style={styles.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 22,
              paddingTop: VerticalScale(26),
              paddingBottom: insets.bottom + VerticalScale(24),
            }}
          >
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
            {children}
          </ScrollView>
        </LinearGradient>
      </KeyboardAvoidingView>
    </ScreenWrapper>
  );
};

type FieldProps = TextInputProps & {
  label: string;
  icon: React.ReactNode;
  rightIcon?: React.ReactNode;
};

export const AuthField = ({ label, icon, rightIcon, ...inputProps }: FieldProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: VerticalScale(14) }}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.field, focused && styles.fieldFocused]}>
        <View style={styles.iconTile}>{icon}</View>
        <TextInput
          {...inputProps}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          placeholderTextColor={mocha.textFaint}
          selectionColor={mocha.accent}
          style={styles.input}
        />
        {rightIcon}
      </View>
    </View>
  );
};

/** "or" divider used between the primary action and Google. */
export const OrDivider = () => (
  <View style={styles.orRow}>
    <View style={styles.orLine} />
    <Text style={styles.orText}>or</Text>
    <View style={styles.orLine} />
  </View>
);

const styles = StyleSheet.create({
  hero: { flex: 0.27, overflow: "hidden" },
  heroSmall: { height: VerticalScale(56), overflow: "hidden" },
  circle: { position: "absolute", backgroundColor: mocha.circle, borderRadius: 999 },
  circleTop: { width: 230, height: 230, top: -70, right: -70 },
  circleLeft: { width: 150, height: 150, bottom: -50, left: -50 },
  nav: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 22,
    paddingTop: VerticalScale(12),
  },
  help: {
    color: mocha.accentLight,
    fontFamily: fonts.bold,
    fontSize: 13,
    textDecorationLine: "underline",
  },
  sheet: {
    flex: 0.73,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    overflow: "hidden",
  },
  title: { color: "#FFFFFF", fontFamily: fonts.extrabold, fontSize: 24 },
  subtitle: {
    color: mocha.textMuted,
    fontFamily: fonts.medium,
    fontSize: 13,
    marginTop: 4,
    marginBottom: VerticalScale(18),
  },
  label: {
    color: mocha.textMuted,
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 6,
    paddingLeft: 4,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    height: VerticalScale(50),
    borderRadius: 14,
    paddingRight: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: mocha.glassBorder,
  },
  fieldFocused: { borderColor: mocha.accent },
  iconTile: {
    width: VerticalScale(34),
    height: VerticalScale(34),
    marginHorizontal: 8,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(213,142,80,0.18)",
  },
  input: {
    flex: 1,
    color: "#FFFFFF",
    fontFamily: fonts.medium,
    fontSize: 14,
    paddingVertical: 0,
  },
  orRow: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: VerticalScale(14) },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.18)" },
  orText: { color: mocha.textFaint, fontFamily: fonts.medium, fontSize: 12 },
});
