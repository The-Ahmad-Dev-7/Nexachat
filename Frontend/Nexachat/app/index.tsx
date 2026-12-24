  // import { StatusBar, StyleSheet, Text, View  , Image} from "react-native";
  // import React, { useEffect } from "react";
  // import { colors } from "@/constants/theme";
  // import Animated, { FadeInDown } from "react-native-reanimated";
  // import { router, useRouter } from "expo-router";

  // const SplashScreen = () => {
  //   const router = useRouter();
  //   useEffect(() => {
  //     setTimeout(() => {
  //       router.replace("/(auth)/welcome");
  //     }, 1500);
  //   }, []);

  //   return (
  //     <View style={styles.container}>
  //       <StatusBar
  //         barStyle={"light-content"}
  //         backgroundColor={colors.neutral900}
  //       />
  //       <Animated.Image
  //         source={require("../assets/images/SplashScreenLogo.png")}
  //         entering={FadeInDown.duration(650).springify()}
  //         style={styles.logo}
  //         resizeMode={"contain"}
  //       />


  //     </View>
  //   );
  // };

  // export default SplashScreen;

  // const styles = StyleSheet.create({
  //   container: {
  //     flex: 1,
  //     alignItems: "center",
  //     justifyContent: "center",
  //     backgroundColor: colors.neutral900,
  //   },
  //   logo: {
  //     height: "24%",
  //     aspectRatio: 1,
  //   },
  // });







import { StyleSheet, Text, View } from "react-native";
import React, { useEffect } from "react";
import { fonts } from "@/constants/theme";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useRouter } from "expo-router";
import ScreenWrapper from "@/components/ScreenWrapper";
import GlassSurface from "@/components/GlassSurface";
import Logo from "@/components/Logo";
import { VerticalScale } from "@/utils/styling";

const SplashScreen = () => {
  const router = useRouter();

  // Kept from the original: 1.5 s, then replace to welcome; cleared on unmount
  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace("/(auth)/welcome");
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <ScreenWrapper>
      <View style={styles.container}>
        <Animated.View
          entering={FadeInDown.duration(850).springify()}
          style={styles.center}
        >
          <GlassSurface caramel style={styles.tile}>
            <Logo size={VerticalScale(110)} />
          </GlassSurface>
          <Text style={styles.name}>NexaChat</Text>
        </Animated.View>
      </View>
    </ScreenWrapper>
  );
};

export default SplashScreen;

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center", gap: 22 },
  tile: {
    width: VerticalScale(168),
    height: VerticalScale(168),
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { color: "#FFFFFF", fontFamily: fonts.extrabold, fontSize: 34 },
});
