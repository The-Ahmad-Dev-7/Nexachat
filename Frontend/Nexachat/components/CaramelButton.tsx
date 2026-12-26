import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { fonts, mocha } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";

type Props = {
  title: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** icon rendered after the title */
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  height?: number;
};

const CaramelButton = ({ title, onPress, loading, disabled, right, style, height = 54 }: Props) => {
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      style={({ pressed }) => [
        { opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        styles.wrap,
        { height: VerticalScale(height), borderRadius: VerticalScale(height) / 2 },
        style,
      ]}
    >
      <LinearGradient
        colors={mocha.caramel}
        locations={mocha.caramelLocations}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.fill}
      />
      {loading ? (
        <ActivityIndicator color={mocha.onCaramel} />
      ) : (
        <View style={styles.row}>
          {!!title && <Text style={styles.text}>{title}</Text>}
          {right}
        </View>
      )}
    </Pressable>
  );
};

export default CaramelButton;

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  text: { color: mocha.onCaramel, fontFamily: fonts.bold, fontSize: VerticalScale(16) },
});
