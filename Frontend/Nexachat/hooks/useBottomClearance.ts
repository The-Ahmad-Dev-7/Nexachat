import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tabBarMetrics } from "@/constants/theme";

/**
 * Bottom padding that lets the last item of a list/form scroll fully clear of
 * the floating tab bar. Uses live insets (3-button vs gesture nav), never a
 * fixed number.
 */
export const useBottomClearance = (extraGap = 0) => {
  const insets = useSafeAreaInsets();
  return (
    insets.bottom + tabBarMetrics.gap + tabBarMetrics.height + tabBarMetrics.gap + extraGap
  );
};
