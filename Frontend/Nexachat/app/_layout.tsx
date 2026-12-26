import { StyleSheet, Text, View } from "react-native";
import React from "react";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider } from "@/context/authcontext";
import BackendStatusBanner from "@/components/BackendStatusBanner";
import { DialogHost } from "@/components/ThemedDialog";
import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";

// Keep the native launch screen up until AuthProvider has chosen the first
// screen (it calls SplashScreen.hideAsync). No custom splash, no timers.
SplashScreen.preventAutoHideAsync().catch(() => {});

const RootLayout = () => {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  // Hold the first frame until Manrope is ready (or failed: fall back to system font)
  if (!fontsLoaded && !fontError) return null;
  return (
    // Root gesture host: required by pinch/pan/double-tap in the media viewers.
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#1A0D08" }}>
      <AuthProvider>
        {/* Slides down when the backend can't be reached */}
        <BackendStatusBanner />
        <StackLayout />
        {/* the app's themed dialog + toast (replaces white system Alerts) */}
        <DialogHost />
      </AuthProvider>
    </GestureHandlerRootView>
  );
};
const StackLayout = () => {
  return (
    <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen
      name="(auth)/welcome"
         options={{ presentation: "modal" }}
      />
      <Stack.Screen name="index" />
      <Stack.Screen
        name="(main)/profileModel"
        options={{ presentation: "modal" }}
      />
      
   <Stack.Screen
        name="(main)/profileDashboard"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen
        name="(main)/NewUserConversationModel"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen
        name="(main)/AppSettings"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen
        name="(main)/ForwardPicker"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen name="(main)/home" />
      <Stack.Screen name="(main)/Chatting" />
      <Stack.Screen name="(main)/Aboutinfo" />
      {/* full-screen media: pushed over the chat, which stays mounted */}
      <Stack.Screen
        name="(main)/ImageViewer"
        options={{ animation: "fade", contentStyle: { backgroundColor: "#160E0B" } }}
      />
      <Stack.Screen
        name="(main)/VideoPlayer"
        options={{ animation: "fade", contentStyle: { backgroundColor: "#160E0B" } }}
      />
    </Stack>
    
  );
};

export default RootLayout;

const styles = StyleSheet.create({});
