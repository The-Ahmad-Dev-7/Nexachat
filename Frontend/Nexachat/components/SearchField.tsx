import React, { useState } from "react";
import { Pressable, StyleProp, StyleSheet, TextInput, View, ViewStyle } from "react-native";
import * as Icon from "phosphor-react-native";
import { fonts, mocha } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";

type Props = {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
};

const SearchField = ({ value, onChangeText, placeholder = "Search", style }: Props) => {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.wrap,
        { borderColor: focused ? mocha.glassBorderCaramel : mocha.glassBorder },
        style,
      ]}
    >
      <Icon.MagnifyingGlass size={VerticalScale(18)} color={mocha.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={mocha.textFaint}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor={mocha.accent}
        style={styles.input}
        returnKeyType="search"
        autoCorrect={false}
      />
      {value.length > 0 && (
        <Pressable hitSlop={10} onPress={() => onChangeText("")}>
          <Icon.XCircle size={VerticalScale(18)} color={mocha.textMuted} weight="fill" />
        </Pressable>
      )}
    </View>
  );
};

export default SearchField;

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: VerticalScale(46),
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: mocha.glassFill,
  },
  input: {
    flex: 1,
    color: mocha.text,
    fontFamily: fonts.medium,
    fontSize: VerticalScale(14),
    paddingVertical: 0,
  },
});
