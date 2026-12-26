import React from "react";
import { render } from "@testing-library/react-native";
import Logo from "@/components/Logo";

declare const __dirname: string;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require("fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("path");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const appJson = JSON.parse(fs.readFileSync(path.join(root, "app.json"), "utf8")).expo;

// PNG header: width and height are big-endian at bytes 16 and 20.
const pngSize = (rel: string) => {
  const buf = fs.readFileSync(path.join(root, rel));
  expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};

// Decodes an 8-bit RGBA, non-interlaced PNG (what resvg writes).
const decode = (rel: string) => {
  const buf: any = fs.readFileSync(path.join(root, rel));
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  expect([buf[24], buf[25], buf[28]]).toEqual([8, 6, 0]);
  const idat: any[] = [];
  for (let o = 8; o < buf.length; ) {
    const len = buf.readUInt32BE(o);
    if (buf.toString("ascii", o + 4, o + 8) === "IDAT") idat.push(buf.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw: any = zlib.inflateSync((globalThis as any).Buffer.concat(idat));
  const stride = w * 4, out = (globalThis as any).Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= 4 ? out[y * stride + x - 4] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? out[(y - 1) * stride + x - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      out[y * stride + x] = (v + pred!) & 255;
    }
  }
  return { w, h, px: out, at: (x: number, y: number) => [...out.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)] };
};

describe("app icon (Phase 20B: the supplied App_icon.png)", () => {
  it("app.json points at the icon files, which exist at the right sizes", () => {
    expect(appJson.icon).toBe("./assets/images/icon.png");
    expect(pngSize(appJson.icon)).toEqual([1024, 1024]);
    const a = appJson.android.adaptiveIcon;
    expect(a.backgroundColor).toBe("#2A1A13");
    expect(pngSize(a.foregroundImage)).toEqual([1024, 1024]);
    expect(pngSize(a.monochromeImage)).toEqual([1024, 1024]);
    expect(pngSize(appJson.web.favicon)).toEqual([64, 64]);
    const notif = appJson.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-notifications");
    expect(notif[1].color).toBe("#C77C3B");
    expect(pngSize(notif[1].icon)).toEqual([96, 96]);
  });

  it("the supplied artwork is kept as delivered and the old generated art is gone", () => {
    expect(pngSize("assets/images/App_icon.png")).toEqual([600, 600]);
    expect(fs.existsSync(path.join(root, "assets/brand"))).toBe(false);
    expect(fs.readFileSync(path.join(root, "scripts/make-icons.mjs"), "utf8")).toMatch(/App_icon\.png/);
  });

  it("the launcher foreground is the artwork's own pixels, fully inside the adaptive safe zone", () => {
    const fg = decode("assets/images/adaptive-icon.png");
    // centre of the bubble: the dark espresso body of the artwork
    const [r, g, b, alpha] = fg.at(512, 600);
    expect(alpha).toBe(255);
    expect(r).toBeLessThan(90);
    expect(r).toBeGreaterThanOrEqual(g!);
    expect(g).toBeGreaterThanOrEqual(b!);
    // a cream line of the artwork is present
    let cream = 0;
    for (let i = 0; i < fg.px.length; i += 4) if (fg.px[i]! > 240 && fg.px[i + 2]! > 225 && fg.px[i + 3] === 255) cream++;
    expect(cream).toBeGreaterThan(5000);
    // nothing visible outside the 66% circle launchers show
    let outside = 0;
    for (let y = 0; y < fg.h; y++)
      for (let x = 0; x < fg.w; x++)
        if (fg.px[(y * fg.w + x) * 4 + 3]! > 8 && Math.hypot(x + 0.5 - 512, y + 0.5 - 512) > 1024 * 0.33) outside++;
    expect(outside).toBe(0);
  });

  it("monochrome and notification icons are white silhouettes with the lines cut out", () => {
    for (const rel of ["assets/images/adaptive-monochrome.png", "assets/images/notification-icon.png"]) {
      const img = decode(rel);
      let opaque = 0;
      for (let i = 0; i < img.px.length; i += 4) {
        if (img.px[i + 3]! > 0) {
          opaque++;
          expect([img.px[i], img.px[i + 1], img.px[i + 2]]).toEqual([255, 255, 255]);
        }
      }
      expect(opaque).toBeGreaterThan(img.w * img.h * 0.15);
    }
    // the upper cream line sits ~12% above the centre: transparent there
    const mono = decode("assets/images/adaptive-monochrome.png");
    const [, , , bodyAlpha] = mono.at(512, 640);
    expect(bodyAlpha).toBe(255);
    let holes = 0;
    for (let y = 380; y < 520; y++) if (mono.at(470, y)[3] === 0) holes++;
    expect(holes).toBeGreaterThan(10);
  });

  it("keeps the app identity unchanged and no splash image", () => {
    expect(appJson.name).toBe("Nexachat");
    expect(appJson.android.package).toBe("com.ahmad7.Nexachat");
    expect(appJson.extra.eas.projectId).toBe("13088422-86d5-48d6-b421-ef3cb3958f90");
    const splash = appJson.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-splash-screen");
    expect(splash[1].image).toBe("./assets/images/splash-transparent.png");
  });

  it("the in-app logo uses the supplied artwork, not the old Applogo.png", () => {
    for (const f of ["app/(main)/Aboutinfo.tsx", "app/(main)/home.tsx", "app/(auth)/welcome.tsx"]) {
      expect(fs.readFileSync(path.join(root, f), "utf8")).not.toMatch(/Applogo\.png/);
    }
    expect(fs.readFileSync(path.join(root, "components/Logo.tsx"), "utf8")).toMatch(/app-logo\.png/);
  });

  it("renders both logo variants", async () => {
    const mark = await render(<Logo size={40} />);
    expect(mark.getByLabelText("NexaChat")).toBeTruthy();
    expect(mark.getByTestId("logo-mark")).toBeTruthy();
    const tile = await render(<Logo size={96} variant="tile" />);
    expect(tile.getByTestId("logo-tile")).toBeTruthy();
  });
});
