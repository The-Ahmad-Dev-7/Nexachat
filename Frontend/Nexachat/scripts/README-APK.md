# Building the Nexachat APK

The app defaults to the deployed HTTPS backend at `https://nexachat-backend.vercel.app`. A release APK no longer requires the backend PC or the same Wi-Fi network.

## Build

From `Frontend/Nexachat`, log in to EAS if needed and run:

```sh
npx eas login
npm run build:apk
```

For the production profile:

```sh
npm run build:apk:prod
```

## Optional local development

In Expo Go, set `EXPO_PUBLIC_API_URL=lan` in `.env.local` to opt back into Metro LAN detection, or configure an explicit URL. Restart Metro with `npx expo start -c`.

To request a LAN APK build in PowerShell:

```powershell
$env:EXPO_PUBLIC_API_URL = "lan"
npm run build:apk
Remove-Item Env:EXPO_PUBLIC_API_URL
```

For LAN/custom builds on EAS, make sure the selected build environment or profile provides the resolved URL; the remote builder may not inherit local shell variables. The backend must be reachable from the device.

For the hosted default, remove any stale LAN overrides from your local or EAS build environment.
