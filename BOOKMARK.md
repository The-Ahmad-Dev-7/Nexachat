# BOOKMARK — NexaChat redesign (branch `redesign`, base 7746428)

| # | Task | Status |
|---|------|--------|
| 0 | Setup and audit | ✅ |
| 1 | Theme, assets, shared components | ☐ |
| 2 | Splash and new app icon | ☐ (icon blocked: `nexachat-logo.png` missing) |
| 3 | Welcome | ☐ |
| 4 | Register | ☐ |
| 5 | Login | ☐ |
| 6 | Home | ☐ |
| 7 | Unread badges, online presence, list previews | ☐ |
| 8 | Chat | ☐ |
| 9 | New Chat | ☐ |
| 10 | New Group | ☐ |
| 11 | Profile | ☐ |
| 12 | Edit Info | ☐ |
| 13 | Final verification | ☐ |
| 14 | App Settings design and build (NEEDS APPROVAL) | ☐ |
| 15 | Remaining screens (NEEDS APPROVAL) | ☐ |

## Task 0 notes
- No newer commits on origin/main than 7746428.
- Frontend deps need pnpm, which is not installed globally: use `npx --yes pnpm@9 install --frozen-lockfile` (took ~7 min).
- Baseline `npx tsc --noEmit` (frontend): 1 error, the known one (`Chatting.tsx(518,25)` unused @ts-expect-error).
- Baseline `npm test` (backend): PASSED (auth API, media round-trip, socket auth) on a throwaway Atlas DB. There is no `.env` in App_Backend; tests still ran.
- `nexachat-logo.png` is NOT in the repo or attached.
- Audit: `ScreenWrapper.tsx` adds `StatusBar.currentHeight` as marginTop AND `insets.top` as paddingTop (doubled top spacing, fix in Task 1). It also reads `Dimensions.get("screen")` once at module level (unused).
- Effects found in live code: index.tsx FadeInDown spring; welcome.tsx Animated.Image; splashScreen.tsx scale/opacity (unused); BackendStatusBanner slide; profileDashboard BlurView x3 + dimezisBlurView; KeyboardAvoidingView in login, register, Chatting, profileModel; insets used only in Chatting, profileDashboard, profileModel, ScreenWrapper.

## Next step
Task 1: theme tokens in `constants/theme.ts`, ScreenWrapper fix, GlassCard, CaramelButton, SearchField, FloatingTabBar.
