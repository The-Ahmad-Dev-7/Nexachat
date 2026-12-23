#!/usr/bin/env node

/*
 * Build an APK using the hosted API by default.
 * For explicit LAN testing, set EXPO_PUBLIC_API_URL=lan before running.
 * Custom backend URLs can also be supplied via EXPO_PUBLIC_API_URL.
 */

const { execSync } = require("child_process");
const path = require("path");

const PORT = process.env.EXPO_PUBLIC_API_PORT || "3000";
const override = process.env.EXPO_PUBLIC_API_URL?.trim() || "";
const useLan = override.toLowerCase() === "lan";
const API_URL = useLan
  ? `http://${execSync(`node "${path.join(__dirname, "get-lan-ip.js")}"`).toString().trim()}:${PORT}`
  : override;

console.log("==============================================");
console.log("  Nexachat APK build");
console.log(`  Backend URL     : ${API_URL || "Hosted API (app default)"}`);
if (useLan) {
  console.log("  For LAN builds, the backend must be running on the same WiFi.");
}
console.log("==============================================\n");

const profile = process.argv[2] || "preview"; // preview | production
const extraArg = process.argv.slice(3).join(" ");

// Local child processes inherit this environment. Remote EAS builds
// may also need the override configured in their EAS environment.
if (API_URL) process.env.EXPO_PUBLIC_API_URL = API_URL;
process.env.EXPO_PUBLIC_API_PORT = PORT;

const command = `eas build --profile ${profile} --platform android ${extraArg}`.trim();

console.log(`> ${command}\n`);

try {
  execSync(command, {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, EXPO_PUBLIC_API_PORT: PORT },
  });
} catch (error) {
  console.error("\nAPK build failed:", error.message);
  process.exit(error.status || 1);
}
