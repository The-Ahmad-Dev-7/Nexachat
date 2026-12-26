/*
 * ============================================================
 * Default avatars: the ONE place that maps ids to pictures
 * ============================================================
 * The backend picks one id at random when an account is created
 * and stores it in MongoDB (`defaultAvatarId`). The app never
 * picks one: it only shows the stored one.
 *
 * Display priority (resolveAvatarSource):
 *   1. the user's own photo (avatar URL), if it loads
 *   2. their assigned default (Image1-4), by id
 *   3. Avatar.png, the universal fallback (no id, unknown id,
 *      older accounts, groups)
 *
 * Adding a picture later: put the file in assets/images, add an
 * entry here AND to DEFAULT_AVATAR_IDS in the backend's
 * utils/avatars.ts. Static requires only (Metro bundles them).
 * ============================================================
 */
import type { ImageSourcePropType } from "react-native";

export const DEFAULT_AVATARS = {
  avatar_1: require("@/assets/images/Image1.jpeg"),
  avatar_2: require("@/assets/images/Image2.jpeg"),
  avatar_3: require("@/assets/images/Image3.jpeg"),
  avatar_4: require("@/assets/images/Image4.jpeg"),
} as const satisfies Record<string, ImageSourcePropType>;

export type DefaultAvatarId = keyof typeof DEFAULT_AVATARS;

/** Not part of the random pool: shown when nothing better exists. */
export const FALLBACK_AVATAR: ImageSourcePropType = require("@/assets/images/Avatar.png");

export const isDefaultAvatarId = (id: unknown): id is DefaultAvatarId =>
  typeof id === "string" && Object.prototype.hasOwnProperty.call(DEFAULT_AVATARS, id);

/** The bundled picture for an assigned id (or the fallback). */
export const defaultAvatarSource = (id?: string | null): ImageSourcePropType =>
  isDefaultAvatarId(id) ? DEFAULT_AVATARS[id] : FALLBACK_AVATAR;

/** A usable custom photo URL, or null ("" and " " from older data are not). */
export const customAvatarUri = (uri?: string | null): string | null => {
  const trimmed = typeof uri === "string" ? uri.trim() : "";
  return trimmed ? trimmed : null;
};

/**
 * What to show: { uri } for a custom photo, otherwise the bundled
 * default. `customFailed` = the photo could not be loaded.
 */
export const resolveAvatarSource = (
  uri?: string | null,
  defaultAvatarId?: string | null,
  customFailed = false
): ImageSourcePropType | { uri: string } => {
  const custom = customAvatarUri(uri);
  if (custom && !customFailed) return { uri: custom };
  return defaultAvatarSource(defaultAvatarId);
};
