// Derives every launcher / notification / web icon from the SUPPLIED
// artwork assets/images/App_icon.png (Phase 20B). Nothing is redrawn:
// each file is the original pixels, re-placed and resized; the
// single-colour versions use the artwork's own outline (alpha) with its
// cream lines cut out.
//
// Usage (resvg-js lives outside the app, in the tools folder):
//   RESVG_PATH=<path to @resvg/resvg-js> node scripts/make-icons.mjs
//
// Writes, in assets/images:
//   icon.png                1024  art on the brand background (legacy / iOS)
//   adaptive-icon.png       1024  art, transparent, inside Android's safe zone
//   adaptive-monochrome.png 1024  white silhouette (Android 13 themed icons)
//   notification-icon.png     96  white silhouette (status bar)
//   favicon.png               64  art, transparent
//   app-logo.png             512  art cropped square (in-app Logo)
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { Resvg } = require(process.env.RESVG_PATH || "@resvg/resvg-js");

const here = path.dirname(fileURLToPath(import.meta.url));
const images = path.join(here, "..", "assets", "images");
const SOURCE = path.join(images, "App_icon.png");

// the launcher background (also android.adaptiveIcon.backgroundColor)
const ICON_BACKGROUND = process.env.ICON_BACKGROUND || "#2A1A13";

// ---- PNG helpers ----------------------------------------------------
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const encodePng = (w, h, rgba) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};
const dataUri = (png) => `data:image/png;base64,${png.toString("base64")}`;

// ---- read the artwork -------------------------------------------------
const sourcePng = fs.readFileSync(SOURCE);
const SW = sourcePng.readUInt32BE(16);
const SH = sourcePng.readUInt32BE(20);
const px = Buffer.from(
  new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SW}" height="${SH}">` +
      `<image href="${dataUri(sourcePng)}" width="${SW}" height="${SH}"/></svg>`
  ).render().pixels
);

// the artwork's extent (visible pixels) and its centre
let minX = SW, minY = SH, maxX = 0, maxY = 0;
for (let y = 0; y < SH; y++)
  for (let x = 0; x < SW; x++)
    if (px[(y * SW + x) * 4 + 3] > 8) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
const cx = (minX + maxX + 1) / 2;
const cy = (minY + maxY + 1) / 2;
// farthest visible pixel from the centre: what must fit a circular mask
let reach = 0;
for (let y = minY; y <= maxY; y++)
  for (let x = minX; x <= maxX; x++)
    if (px[(y * SW + x) * 4 + 3] > 8) reach = Math.max(reach, Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
const extent = Math.max(maxX - minX + 1, maxY - minY + 1);

// single-colour version: the artwork's outline, its cream lines cut out
// (lines are ~#FFF8F0; the brightest rim pixel has blue ~175)
const silhouette = Buffer.alloc(px.length);
for (let i = 0; i < px.length; i += 4) {
  const lowest = Math.min(px[i], px[i + 1], px[i + 2]);
  const line = Math.min(1, Math.max(0, (lowest - 200) / 35));
  silhouette[i] = silhouette[i + 1] = silhouette[i + 2] = 255;
  silhouette[i + 3] = Math.round(px[i + 3] * (1 - line));
}
const silhouettePng = encodePng(SW, SH, silhouette);

// ---- placing -------------------------------------------------------------
// draw `png` (SW x SH) scaled by `scale`, its artwork centred on the canvas
const place = (size, png, scale, background) => {
  const tx = size / 2 - cx * scale;
  const ty = size / 2 - cy * scale;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
    (background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : "") +
    `<image href="${dataUri(png)}" width="${SW}" height="${SH}" ` +
    `transform="translate(${tx} ${ty}) scale(${scale})"/></svg>`;
  return new Resvg(svg).render().asPng();
};
const out = process.env.ICON_OUT || images;
const write = (name, buf) => {
  fs.writeFileSync(path.join(out, name), buf);
  console.log("wrote", name);
};

// Android adaptive icons show the centre 66% (a 72dp circle of 108dp);
// keep the whole bubble, tail included, within 62% of the canvas
const adaptiveScale = (1024 * 0.31) / reach;

write("adaptive-icon.png", place(1024, sourcePng, adaptiveScale));
write("adaptive-monochrome.png", place(1024, silhouettePng, adaptiveScale));
// legacy square icon: the art at ~72% of the tile
write("icon.png", place(1024, sourcePng, (1024 * 0.72) / extent, ICON_BACKGROUND));
// status bar: 24dp with 2dp padding -> the art fills 88 of 96 px
write("notification-icon.png", place(96, silhouettePng, 88 / extent));
write("favicon.png", place(64, sourcePng, 62 / extent));
write("app-logo.png", place(512, sourcePng, 504 / extent));

console.log(`artwork ${SW}x${SH}, extent ${extent}px, reach ${reach.toFixed(1)}px`);
