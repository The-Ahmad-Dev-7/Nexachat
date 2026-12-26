/*
 * Small pure helpers shared by the chat bubble and the media viewers.
 */

/**
 * A still frame for a video, without running a second player.
 * Cloudinary serves a JPEG frame of any uploaded video when the
 * extension is swapped to .jpg (`so_0` = first frame). Other hosts
 * have no poster -> null (callers fall back to a warm gradient).
 */
export const videoPosterUrl = (videoUrl: string | null | undefined): string | null => {
  if (!videoUrl) return null;
  try {
    const url = new URL(videoUrl);
    if (!/(^|\.)cloudinary\.com$/.test(url.host) || !url.pathname.includes("/video/upload/")) {
      return null;
    }
    let path = url.pathname.replace(/\.[a-zA-Z0-9]{2,5}$/, "") + ".jpg";
    if (!/[/,]so_/.test(path)) {
      path = path.replace("/video/upload/", "/video/upload/so_0/");
    }
    return `${url.origin}${path}`;
  } catch {
    return null;
  }
};

/** 0:07, 1:35, 1:02:09 */
export const formatTime = (seconds: number | null | undefined): string => {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds as number) ? (seconds as number) : 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

/** Size that shows the whole media inside the box without distortion. */
export const containSize = (
  mediaW: number,
  mediaH: number,
  boxW: number,
  boxH: number
): { width: number; height: number } => {
  if (!(mediaW > 0 && mediaH > 0 && boxW > 0 && boxH > 0)) {
    return { width: boxW, height: boxH };
  }
  const scale = Math.min(boxW / mediaW, boxH / mediaH);
  return { width: mediaW * scale, height: mediaH * scale };
};

/** How far a zoomed image may be panned on one axis before its edge leaves the screen. */
export const maxPan = (fitted: number, scale: number, viewport: number): number => {
  "worklet";
  return Math.max(0, (fitted * scale - viewport) / 2);
};

export const clamp = (v: number, min: number, max: number): number => {
  "worklet";
  return Math.min(max, Math.max(min, v));
};
