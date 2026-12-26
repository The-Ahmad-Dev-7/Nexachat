import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";

import { AvatarProps } from "@/types";
import { VerticalScale } from "@/utils/styling";
import { colors, radius } from "@/constants/theme";
import { customAvatarUri, resolveAvatarSource } from "@/constants/avatars";

/*
 * The shared avatar for every screen. Pass the user's `uri` (their
 * own photo) and `defaultAvatarId` (assigned at registration);
 * constants/avatars.ts decides what is shown. A photo that fails to
 * load falls back to the assigned default, then to Avatar.png.
 */
const Avatar = ({
  uri = null,
  defaultAvatarId = null,
  size = 40,
  isGroup = false,
  style,
  testID,
}: AvatarProps) => {
  const custom = customAvatarUri(uri);
  // remembers WHICH url failed, so a new photo gets a fresh try
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = custom !== null && failedUri === custom;
  const source = resolveAvatarSource(custom, isGroup ? null : defaultAvatarId, failed);

  return (
    <View
      testID={testID}
      style={[
        styles.avatar,
        { width: VerticalScale(size), height: VerticalScale(size) },
        style,
      ]}
    >
      <Image
        testID={testID ? `${testID}-image` : undefined}
        style={styles.image}
        contentFit="cover"
        source={source}
        transition={100}
        onError={custom && !failed ? () => setFailedUri(custom) : undefined}
      />
    </View>
  );
};
export default Avatar;

const styles = StyleSheet.create({
  avatar: {
    alignSelf: "center",
    backgroundColor: colors.neutral200,
    height: VerticalScale(47),
    width: VerticalScale(47),
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.neutral100,
    overflow: "hidden",
  },
  image: { flex: 1 },
});
