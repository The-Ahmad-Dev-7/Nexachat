import * as ImagePicker from "expo-image-picker";
import { themedAlert } from "@/components/ThemedDialog";
import { ResponseProps } from "@/types";
import { downloadMediaToGallery } from "@/services/mediaDownloadService";
import { showToast } from "@/components/ThemedDialog";

/*
 * ============================================================
 * mediaService — on-device media capabilities for chat
 * ============================================================
 *
 * The single owner of everything that touches the device:
 *   - pickChatImage() / pickChatVideo(): gallery pickers
 *   - saveToGallery(url): thin wrapper over mediaDownloadService
 * ============================================================
 */

/** One permission + launch + error policy for every picker. */
const openGalleryPicker = async (
  options: ImagePicker.ImagePickerOptions
): Promise<string | null> => {
  try {
    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      themedAlert(
        "Permission Required",
        "Permission to access your gallery is required."
      );

      return null;
    }

    const result = await ImagePicker.launchImageLibraryAsync(options);

    if (!result.canceled && result.assets.length > 0) {
      return result.assets[0].uri;
    }

    return null;
  } catch (error) {
    console.log("Gallery picker error:", error);

    themedAlert("Error", "Unable to open your gallery.");

    return null;
  }
};

/** Opens the gallery and returns the picked image asset, or null. */
export const pickChatImage = (): Promise<string | null> =>
  openGalleryPicker({
    mediaTypes: ["images"],
    aspect: [1, 1],
    quality: 1,
  });

/** Opens the gallery and returns the picked video asset, or null. */
export const pickChatVideo = (): Promise<string | null> =>
  openGalleryPicker({
    mediaTypes: ["videos"],
    quality: 1,
  });

/** Opens the camera and returns the captured photo uri, or null. */
export const takeChatPhoto = async (): Promise<string | null> => {
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      themedAlert("Permission Required", "Permission to use the camera is required.");
      return null;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.9,
    });
    if (!result.canceled && result.assets.length > 0) {
      return result.assets[0].uri;
    }
    return null;
  } catch (error) {
    console.log("Camera error:", error);
    themedAlert("Error", "Unable to open the camera.");
    return null;
  }
};

/**
 * Downloads a remote image/video into the device gallery.
 * Kept for existing callers (long-press "Save to gallery"); the work is
 * done by mediaDownloadService, the single download path (progress,
 * permissions, albums, cleanup, themed feedback).
 */
export const saveToGallery = async (
  url: string,
  mediaType: "image" | "video"
): Promise<ResponseProps> => {
  const result = await downloadMediaToGallery(url, mediaType);
  if (result.status === "saved") return { success: true };
  if (result.status === "failed") showToast(result.reason);
  return {
    success: false,
    msg: result.status === "failed" ? result.reason : "Permission denied",
  };
};
