import React from "react";
import { StatusBar, View } from "react-native";

/*
 * Entry route. Intentionally empty: the old custom splash (logo tile,
 * "NexaChat" title, 1.5 s timer) is gone. The native launch screen stays
 * visible over this plain espresso view until AuthProvider has decided
 * between Home and Welcome, then it is hidden (see context/authcontext.tsx).
 */
const Index = () => (
  <View style={{ flex: 1, backgroundColor: "#160E0B" }} testID="boot-placeholder">
    <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
  </View>
);

export default Index;
