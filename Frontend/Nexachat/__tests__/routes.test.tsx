/// <reference types="jest" />
/*
 * Regression guard: Expo Router mounts a route file's DEFAULT export.
 * A route without one renders `undefined` -> "Element type is invalid"
 * -> the release app closes (this was the Profile tab crash).
 * TypeScript cannot catch it, so check every route file here.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require("fs") as any;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("path") as any;
declare const __dirname: string;

const APP_DIR = path.join(__dirname, "..", "app");

const routeFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry: any) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });

describe("expo-router route files", () => {
  const files = routeFiles(APP_DIR);

  it("finds the route files", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it.each(files.map((f) => [path.relative(APP_DIR, f), f]))(
    "%s has a default export",
    (_name, file) => {
      const source = fs.readFileSync(file as string, "utf8");
      // ignore commented-out code
      const live = source
        .split(/\r?\n/)
        .filter((line: string) => !line.trim().startsWith("//"))
        .join("\n");
      expect(live).toMatch(/^export default /m);
    }
  );
});
