import { Directory, File, Paths } from "expo-file-system";

/*
 * Voice message cache.
 *
 *   - Nothing is downloaded when a chat opens. A voice message is fetched
 *     only when someone presses play; the player streams it at once,
 *     and a copy is saved in the background for the next play.
 *   - One folder per account (cache/voice/<userId>), inside the app's
 *     private sandbox: another account on the same phone never reads it.
 *   - At most MAX_FILES files / MAX_BYTES; the least recently played go
 *     first. The OS may also clear the cache folder whenever it likes.
 */

const MAX_FILES = 40;
const MAX_BYTES = 60 * 1024 * 1024;

let accountDir: Directory | null = null;
const downloading = new Set<string>();

const keyFor = (url: string): string => {
  // djb2: stable, short, no crypto dependency
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h << 5) + h + url.charCodeAt(i)) >>> 0;
  const ext = /\.(m4a|mp4|aac|mp3|webm|ogg)(?:$|\?)/i.exec(url)?.[1]?.toLowerCase() ?? "m4a";
  return `${h.toString(16)}-${url.length}.${ext}`;
};

/** Switch the cache to an account (null on logout: nothing is served). */
export const setVoiceCacheAccount = (userId: string | null | undefined): void => {
  if (!userId) {
    accountDir = null;
    return;
  }
  try {
    const dir = new Directory(Paths.cache, "voice", String(userId).replace(/[^A-Za-z0-9_-]/g, ""));
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    accountDir = dir;
  } catch {
    accountDir = null; // no cache, playback still streams
  }
};

/** Local copy of `url` for this account, if one is saved. */
export const cachedVoiceUri = (url: string): string | null => {
  if (!accountDir || !/^https:\/\//.test(url)) return null;
  try {
    const file = new File(accountDir, keyFor(url));
    return file.exists && (file.size ?? 0) > 0 ? file.uri : null;
  } catch {
    return null;
  }
};

const prune = (dir: Directory) => {
  try {
    const files = dir
      .list()
      .filter((f): f is File => f instanceof File)
      .map((f) => ({ f, at: f.modificationTime ?? 0, size: f.size ?? 0 }))
      .sort((a, b) => b.at - a.at); // newest first
    let total = 0;
    files.forEach((entry, i) => {
      total += entry.size;
      if (i >= MAX_FILES || total > MAX_BYTES) {
        try {
          entry.f.delete();
        } catch {
          /* already gone */
        }
      }
    });
  } catch {
    /* listing failed: try again next time */
  }
};

/** Saves a copy of `url` for later plays. Never throws, never blocks playback. */
export const cacheVoiceInBackground = (url: string): void => {
  const dir = accountDir;
  if (!dir || !/^https:\/\//.test(url) || downloading.has(url) || cachedVoiceUri(url)) return;
  downloading.add(url);
  const target = new File(dir, keyFor(url));
  File.downloadFileAsync(url, target, { idempotent: true })
    .then(() => {
      // the account may have changed while downloading
      if (accountDir?.uri !== dir.uri) {
        try {
          target.delete();
        } catch {
          /* ignore */
        }
        return;
      }
      prune(dir);
    })
    .catch(() => {
      try {
        if (target.exists) target.delete(); // no half files
      } catch {
        /* ignore */
      }
    })
    .finally(() => downloading.delete(url));
};

export const __voiceCacheKeyForTests = keyFor;
