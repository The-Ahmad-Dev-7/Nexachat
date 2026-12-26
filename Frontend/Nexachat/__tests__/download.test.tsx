/// <reference types="jest" />
/*
 * mediaDownloadService: real flow against the native-module mocks.
 * Verifies permission handling, album placement, success-only-after-save,
 * error mapping, duplicate-tap protection, progress, token scoping,
 * filenames/extensions and temp-file cleanup.
 */
import * as MediaLibrary from "expo-media-library";
import { File } from "expo-file-system";
import {
  __resetDownloadsForTests,
  describeError,
  downloadMediaToGallery,
  extensionFor,
  fileNameFor,
  getDownloadState,
} from "@/services/mediaDownloadService";
import * as Dialog from "@/components/ThemedDialog";

jest.mock("@/services/tokenStore", () => ({
  getAccessToken: jest.fn(async () => "jwt-123"),
}));

const ML = MediaLibrary as any;
const download = (File as any).downloadFileAsync as jest.Mock;
const IMG = "https://res.cloudinary.com/yv7ffnux/image/upload/v1/chat/photo.png";
const VID = "https://res.cloudinary.com/yv7ffnux/video/upload/v1/chat/clip.mp4";

let toast: jest.SpyInstance;
let dialog: jest.SpyInstance;

beforeEach(() => {
  __resetDownloadsForTests();
  jest.clearAllMocks();
  download.mockImplementation(async (_url: string, dest: any) => dest);
  ML.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  ML.Album.get.mockResolvedValue(null);
  ML.Album.create.mockResolvedValue({ id: "album1" });
  toast = jest.spyOn(Dialog, "showToast").mockImplementation(() => {});
  dialog = jest.spyOn(Dialog, "showDialog").mockResolvedValue(0);
});

describe("downloadMediaToGallery", () => {
  it("saves an image into a new NexaChat Images album and reports success after saving", async () => {
    const result = await downloadMediaToGallery(IMG, "image");
    expect(result.status).toBe("saved");
    expect(ML.getPermissionsAsync).toHaveBeenCalledWith(true, ["photo"]);
    expect(ML.Asset.create).toHaveBeenCalledTimes(1);
    expect(ML.Album.create).toHaveBeenCalledWith("NexaChat Images", [expect.any(Object)], true);
    expect(toast).toHaveBeenCalledWith("Saved to NexaChat Images");
    expect(getDownloadState(IMG).status).toBe("saved");
  });

  it("adds a video to the existing NexaChat Videos album", async () => {
    const album = { id: "vids" };
    ML.Album.get.mockResolvedValue(album);
    const result = await downloadMediaToGallery(VID, "video");
    expect(result.status).toBe("saved");
    expect(ML.getPermissionsAsync).toHaveBeenCalledWith(true, ["video"]);
    expect(ML.Album.get).toHaveBeenCalledWith("NexaChat Videos");
    expect(ML.Asset.create).toHaveBeenCalledWith(expect.stringMatching(/NexaChat_VID_.*\.mp4$/), album);
    expect(ML.Album.create).not.toHaveBeenCalled();
  });

  it("still succeeds in the plain library when album creation is not allowed", async () => {
    ML.Album.create.mockRejectedValue(new Error("not allowed"));
    const result = await downloadMediaToGallery(IMG, "image");
    expect(result.status).toBe("saved");
    expect(toast).toHaveBeenCalledWith("Saved to your gallery");
  });

  it("does not download when permission is denied and explains how to enable it", async () => {
    ML.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    const result = await downloadMediaToGallery(IMG, "image");
    expect(result.status).toBe("denied");
    expect(download).not.toHaveBeenCalled();
    expect(dialog).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Allow saving to your gallery" })
    );
  });

  it("asks for permission when it can, and continues if granted", async () => {
    ML.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    ML.requestPermissionsAsync.mockResolvedValue({ granted: true });
    const result = await downloadMediaToGallery(IMG, "image");
    expect(ML.requestPermissionsAsync).toHaveBeenCalledWith(true, ["photo"]);
    expect(result.status).toBe("saved");
  });

  it("fails with a network message, never claims success, and can be retried", async () => {
    download.mockRejectedValueOnce(new Error("Unable to resolve host"));
    const first = await downloadMediaToGallery(IMG, "image");
    expect(first).toEqual({
      status: "failed",
      reason: "Network problem. Check your connection and try again.",
    });
    expect(ML.Asset.create).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalledWith(expect.stringMatching(/^Saved/));

    const retry = await downloadMediaToGallery(IMG, "image");
    expect(retry.status).toBe("saved");
  });

  it("treats an empty downloaded file as a failure", async () => {
    download.mockImplementationOnce(async (_u: string, dest: any) => Object.assign(dest, { size: 0 }));
    const result = await downloadMediaToGallery(IMG, "image");
    expect(result.status).toBe("failed");
    expect(ML.Asset.create).not.toHaveBeenCalled();
  });

  it("removes the temporary file on success and on failure", async () => {
    let dest: any;
    download.mockImplementationOnce(async (_u: string, d: any) => (dest = d));
    await downloadMediaToGallery(IMG, "image");
    expect(dest.delete).toHaveBeenCalled();

    download.mockImplementationOnce(async (_u: string, d: any) => {
      dest = d;
      throw new Error("ENOSPC: no space left");
    });
    const failed = await downloadMediaToGallery(VID, "video");
    expect(failed).toEqual({ status: "failed", reason: "Not enough storage space on this device." });
    expect(dest.delete).toHaveBeenCalled();
  });

  it("ignores repeated taps while a download is running", async () => {
    let finish!: () => void;
    download.mockImplementationOnce(
      (_u: string, dest: any) => new Promise((r) => (finish = () => r(dest)))
    );
    const a = downloadMediaToGallery(IMG, "image");
    const b = downloadMediaToGallery(IMG, "image");
    expect(b).toBe(a);
    await new Promise((r) => setTimeout(r, 0));
    finish();
    await a;
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("reports real progress while downloading", async () => {
    const seen: (number | null)[] = [];
    download.mockImplementationOnce(async (_u: string, dest: any, opts: any) => {
      opts.onProgress({ bytesWritten: 25, totalBytes: 100 });
      const s = getDownloadState(IMG);
      seen.push(s.status === "downloading" ? s.progress : -1);
      opts.onProgress({ bytesWritten: 100, totalBytes: 100 });
      return dest;
    });
    await downloadMediaToGallery(IMG, "image");
    expect(seen).toEqual([0.25]);
  });

  it("never sends the app token to third-party media hosts", async () => {
    await downloadMediaToGallery(IMG, "image");
    expect(download.mock.calls[0][2].headers).toEqual({});
  });

  it("sends the app token when the media is on NexaChat's own API", async () => {
    const own = "https://nexachat-backend.vercel.app/api/media/abc.jpg";
    await downloadMediaToGallery(own, "image");
    expect(download.mock.calls[0][2].headers).toEqual({ Authorization: "Bearer jwt-123" });
  });
});

describe("file naming", () => {
  it("keeps the original extension and falls back safely", () => {
    expect(extensionFor(IMG, "image")).toBe("png");
    expect(extensionFor("https://x/y.JPEG?sig=1", "image")).toBe("jpg");
    expect(extensionFor("https://x/clip.mov", "video")).toBe("mov");
    expect(extensionFor("https://x/noext", "video")).toBe("mp4");
    expect(extensionFor("https://x/a.exe", "image")).toBe("jpg");
  });

  it("builds a NexaChat_ timestamped name", () => {
    const d = new Date(2026, 11, 26, 13, 45, 2, 7);
    expect(fileNameFor(IMG, "image", d)).toBe("NexaChat_IMG_20261226_134502_007.png");
    expect(fileNameFor(VID, "video", d)).toBe("NexaChat_VID_20261226_134502_007.mp4");
  });

  it("maps HTTP errors to useful messages", () => {
    expect(describeError(new Error("HTTP 404"))).toBe("This file is no longer available.");
    expect(describeError(new Error("403 Forbidden"))).toBe("You don't have access to this file any more.");
  });
});
