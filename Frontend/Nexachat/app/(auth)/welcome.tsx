// import { StyleSheet, Text, View } from "react-native";
// import React from "react";
// import ScreenWrapper from "@/components/ScreenWrapper";
// import { colors, spacingX, spacingY , gradientTheme} from "@/constants/theme";
// import { Background } from "@react-navigation/elements";
// import { VerticalScale } from "@/utils/styling";
// import Typos from "@/components/typos";
// import Button from "@/components/Button";
// import Animated, { FadeInDown } from "react-native-reanimated";

// import { useRouter } from "expo-router";

// const Welcome = () => {
//   const router = useRouter();
//   return (
//     <ScreenWrapper showPattren={true}>
//       <View style={styles.container}>
//         <View style={{ alignItems: "center" }}>
//           <Typos
//             color={colors.myBubble}
//             size={39}
//             fontWeight={"900"}
//             style={{ paddingBottom: 13 }}
//           >
//             Nexa Chat
//           </Typos>
//           <Animated.Image
//             source={require("../../assets/images/3Dboywelcome.png")}
//             entering={FadeInDown.duration(900).springify()}
//             resizeMode={"contain"}
//             style={styles.WelcomeImage}
//           />
//         </View>
//         <View style={{ alignItems: "center" }}>
//           <Typos color={colors.white} size={35} fontWeight={"900"}>
//             Stay Connected
//           </Typos>
//           <Typos color={colors.myBubble} size={35} fontWeight={"900"}>
//             With your Family
//           </Typos>
//           <Typos color={colors.white} size={35} fontWeight={"900"}>
//             and Friends
//           </Typos>
//           <Button
//             onPress={() => router.push("/(auth)/register")}
//             style={{
//               backgroundColor: colors.myBubble,
//               width: 200,
//               height: 45,
//               borderRadius: 12,
//               borderColor: colors.white,
//               borderWidth: 1.5,
//               marginTop: 55,
//               marginBottom: 22,
//               paddingLeft: 34,
//             }}
//           >
//             <Typos color={colors.black} size={25} fontWeight={"bold"}>
//               Get Started
//             </Typos>
//           </Button>
//         </View>
//       </View>
//     </ScreenWrapper>
//   );
// };

// export default Welcome;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     justifyContent: "space-around",
//     paddingTop: spacingX._20,
//     marginVertical: spacingY._10,
//   },
//   Background: {
//     flex: 1,
//     backgroundColor: colors.neutral900,
//   },
//   WelcomeImage: {
//     alignSelf: "center",
//     height: VerticalScale(380),
//     aspectRatio: 1,
//   },
// });
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import React from "react";
import ScreenWrapper from "@/components/ScreenWrapper";
import { mocha, fonts } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";
import Typos from "@/components/typos";
import CaramelButton from "@/components/CaramelButton";
import Logo from "@/components/Logo";
import Animated, { FadeInDown } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const BOY = require("../../assets/images/3Dboywelcome.png");

const Welcome = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // Live sizes: circle D, boy image S (square). The boy's head pops out above the
  // circle; only his lower half is clipped to the circle (two stacked layers).
  const D = Math.min(width * 0.66, VerticalScale(300));
  const S = D * 1.2;
  const topH = S - D / 2;

  return (
    <ScreenWrapper padBottom={false}>
      <View style={styles.container}>
        <View style={styles.brand}>
          <Logo size={VerticalScale(30)} />
          <Typos color={mocha.text} size={20} fontWeight="800">
            NexaChat
          </Typos>
        </View>

        <View style={styles.stageWrap}>
          <View style={{ width: S, height: S, alignItems: "center" }}>
            {/* two thin rings + caramel circle, all centred on the circle */}
            <View
              style={[styles.ring, { width: D * 1.42, height: D * 1.42, borderRadius: D, top: topH - D * 0.71 }]}
            />
            <View
              style={[styles.ring, { width: D * 1.2, height: D * 1.2, borderRadius: D, top: topH - D * 0.6 }]}
            />
            <LinearGradient
              colors={[mocha.caramel[0], mocha.caramel[1]]}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={{ position: "absolute", top: S - D, width: D, height: D, borderRadius: D / 2 }}
            />

            {/* Keeps the original entrance (FadeInDown 900ms spring) */}
            <Animated.View
              entering={FadeInDown.duration(900).springify()}
              style={{ position: "absolute", top: 0, alignItems: "center", width: S, height: S }}
            >
              <View style={{ width: S, height: topH, overflow: "hidden" }}>
                <Image source={BOY} resizeMode="contain" style={{ width: S, height: S }} />
              </View>
              <View
                style={{
                  width: D,
                  height: D / 2,
                  overflow: "hidden",
                  borderBottomLeftRadius: D / 2,
                  borderBottomRightRadius: D / 2,
                }}
              >
                <Image
                  source={BOY}
                  resizeMode="contain"
                  style={{ width: S, height: S, marginLeft: (D - S) / 2, marginTop: -topH }}
                />
              </View>
            </Animated.View>
          </View>
        </View>

        <View style={styles.bottom}>
          <Typos color={mocha.text} size={30} fontWeight="800" style={styles.headline}>
            Stay Connected
          </Typos>
          <Typos color={mocha.accentLight} size={30} fontWeight="800" style={styles.headline}>
            With your Family
          </Typos>
          <Typos color={mocha.accent} size={30} fontWeight="800" style={styles.headline}>
            & Friends
          </Typos>

          <CaramelButton
            title="Get Started"
            onPress={() => router.push("/(auth)/register")}
            style={{ alignSelf: "stretch", marginTop: VerticalScale(28) }}
          />
          {/* bottom inset applied here so the button never sits under the nav bar */}
          <View style={{ height: insets.bottom + VerticalScale(20) }} />
        </View>
      </View>
    </ScreenWrapper>
  );
};

export default Welcome;

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "space-between" },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingTop: VerticalScale(14),
  },
  stageWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  ring: {
    position: "absolute",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
  },
  bottom: { paddingHorizontal: 24, alignItems: "center" },
  headline: { textAlign: "center", lineHeight: VerticalScale(38), fontFamily: fonts.extrabold },
});
