# BOOKMARK — NexaChat redesign (branch `redesign`, base 7746428)

| # | Task | Status |
|---|------|--------|
| 0 | Setup and audit | ✅ |
| 1 | Theme, assets, shared components | ✅ (not yet run on web/device) |
| 2 | Splash and new app icon | ◐ splash screen + native splash colour done; icon/adaptive icon/favicon/notification icon/native splash image OPEN (need real logo) |
| 3 | Welcome | ✅ (not run on device) |
| 4 | Register | ✅ (not run on device) |
| 5 | Login | ✅ (not run on device) |
| 6 | Home | ✅ (not run on device) |
| 7 | Unread badges, online presence, list previews | ✅ backend tests pass; UI not run on device |
| 8 | Chat | ✅ (not run on device) |
| 9 | New Chat | ✅ (not run on device) |
| 10 | New Group | ✅ (not run on device) |
| 11 | Profile | ✅ (not run on device; Android blur unverified) |
| 12 | Edit Info | ✅ (not run on device) |
| 13 | Final verification | ◐ automated checks done; phone checks OPEN (checklist below) |
| 14 | App Settings design and build (NEEDS APPROVAL) | ✅ approved + built (not run on device) |
| 15 | Remaining screens (NEEDS APPROVAL) | ☐ |

## Task 0 notes
- No newer commits on origin/main than 7746428.
- Frontend deps need pnpm, which is not installed globally: use `npx --yes pnpm@9 install --frozen-lockfile` (took ~7 min).
- Baseline `npx tsc --noEmit` (frontend): 1 error, the known one (`Chatting.tsx(518,25)` unused @ts-expect-error).
- Baseline `npm test` (backend): PASSED (auth API, media round-trip, socket auth) on a throwaway Atlas DB. There is no `.env` in App_Backend; tests still ran.
- `nexachat-logo.png` is NOT in the repo or attached.
- Audit: `ScreenWrapper.tsx` adds `StatusBar.currentHeight` as marginTop AND `insets.top` as paddingTop (doubled top spacing, fix in Task 1). It also reads `Dimensions.get("screen")` once at module level (unused).
- Effects found in live code: index.tsx FadeInDown spring; welcome.tsx Animated.Image; splashScreen.tsx scale/opacity (unused); BackendStatusBanner slide; profileDashboard BlurView x3 + dimezisBlurView; KeyboardAvoidingView in login, register, Chatting, profileModel; insets used only in Chatting, profileDashboard, profileModel, ScreenWrapper.

## Task 1 notes
- Temporary logo: `components/Logo.tsx` (SVG bubble in caramel). Swap for nexachat-logo.png when supplied.
- Tokens `mocha`, `fonts`, `fontFor`, `tabBarMetrics` appended to `constants/theme.ts` (old tokens kept until their screens are redone).
- Manrope was never loaded in the app: `_layout.tsx` now loads it (gates first frame); `Typos` maps fontWeight to the Manrope face. Raw `<Text>` elsewhere stays system font until each screen is redone.
- `ScreenWrapper`: mocha gradient, insets.top only (doubled margin removed), `padBottom` prop (pass false on tab-bar / pinned-CTA screens), pattern only if `showPattren`.
- New: GlassSurface, CaramelButton, SearchField, FloatingTabBar (`active`, `isRoot`, `nested`, `onPlus`), `useBottomClearance()`.
- FloatingTabBar nav: Home (isRoot) uses push and `router.setParams({filter})`; modals use replace and `dismissTo(home, {filter})`; Edit Info passes `nested`. Home must read the `filter` param (Task 6). Not verified on a device.
- Old `Button`, `Input`, `GlassCardContainer` untouched (screens use them until redone).
- tsc: only the known Chatting.tsx(518) error.

## Task 2 notes
- `app/index.tsx`: ScreenWrapper gradient, 168px glass tile (radius 46) with 110px temp logo, NexaChat Manrope 800 34px white. Kept FadeInDown.duration(850).springify() (now on the tile+title group) and the 1500 ms replace timer with cleanup.
- `app.json`: native splash backgroundColor (light + dark) now #1A0D08. Splash image still the old SplashScreenLogo.png (rejected 3D one): swap when real logo arrives.
- Icon work NOT done: needs nexachat-logo.png. Needs a new Android build to show (`npm run build:apk`, or `eas build -p android`), not a JS reload.
- Not run on a device/web yet.

## Task 3 notes
- `welcome.tsx` rewritten: logo + NexaChat header, two thin rings, caramel circle, boy popping above it (head unclipped, lower half clipped to the circle using two stacked image layers), 3-line headline (white / #F3D2B3 / #F0AC70), wide CaramelButton to register. Sizes from useWindowDimensions (live). Bottom inset applied under the button.
- Kept FadeInDown.duration(900).springify(): now on the group holding both boy layers.
- Visual match to design unverified (no device/web run yet); the circle/ring proportions are my estimate.

## Tasks 4-5 notes
- New shared `components/AuthLayout.tsx` (AuthLayout, AuthField, OrDivider) used by both screens: mocha hero with #8A4F30 circles, back + Need help? (still no-op), dark rounded sheet in a ScrollView. Hero collapses while the keyboard is open; bottom padding = insets.bottom + gap; KeyboardAvoidingView pads on iOS only (Android is windowSoftInputMode resize via app.json).
- Order: primary button, 'Already have an account ? Login' / 'New User? Sign Up', 'or', Google.
- Kept: validation + Alert texts, signUp/signIn calls, Google session handler, show/hide password, focused-field highlight, loading spinner (CaramelButton), pressed feedback.
- `GoogleButton.tsx`: restyled only (dark, caramel border, pill, white label); Google flow untouched.
- Removed from these screens: old FieldShell shapes, teal/purple gradients.
- Unverified on device: keyboard behaviour on small phones, field/circle proportions.

## Task 6 notes
- `home.tsx` rewritten on ScreenWrapper(padBottom=false): logo+NexaChat header with camera + menu, SearchField, story row (Me with + badge opens New Chat/Group, then 5 recent contacts with caramel rings -> chat), chips All/Direct/Groups (default All; search filters the selected chip), FlatList rows, FloatingTabBar (isRoot, + opens New Chat, or New Group when Groups chip is on). List bottom padding = useBottomClearance().
- Reads route param `filter` ('groups'|'all') from the tab bar and sets the chip. Chip Groups => tab 'groups' active.
- Socket handlers (getconversation/newConversation/newMessage), focus refresh, avatar-press params all kept as-is.
- Menu (New Chat, New Group, Settings): small glass dropdown under the header. Camera: `takeChatPhoto()` (new, in mediaService) -> `ReadyToUploadMedia` -> ForwardPicker (existing; it emits newMessage). Camera spinner on the button while uploading.
- `conversationList.tsx` rewritten: avatar, name, preview, time (now/N min/h:mm A/MMM D), hairline dividers, unread badge + online dot (render when `unreadCount` / `online` are provided: Task 7 supplies them). Already fixed the `attatchment` typo: previews show '📷 Photo' / '🎥 Video'. Removed the console.log that dumped every conversation. Group preview sender-name prefix still TODO (Task 7, needs backend check).
- Removed: 'Let's Stay Connected', the gear, the Direct/Groups segmented tabs, gradient overlay.
- Camera needs a real device (emulator camera is flaky). Not yet run anywhere.

## Task 7 notes
- Backend: `socket/unreadPresence.ts` (new). Conversation schema gets `readState:[{user,lastReadAt}]`; new conversations start fully read, legacy ones get an entry lazily on first getconversation. `getconversation` now returns `unreadCount` per conversation (readState stripped) and populates `lastMessage.senderId.name`. Events: client `markRead{conversationId}` -> server `unreadUpdate{conversationId,unreadCount}` to all that user's devices; server pushes `unreadUpdate` to other participants on every newMessage. Presence: each socket joins room `user:<id>`; online = room non-empty (multi-device safe); `presence{userId,online}` broadcast to the user's conversation rooms on first connect / last disconnect; `getPresence` returns online ids among people you share a chat with.
- Test: `tests/unread.presence.test.ts` (added to `npm test`): counts, live updates, non-member markRead ignored, readState not leaked, sender name, snapshot, 2 devices, last-device offline, reconnect. `npm test`: all PASS. Harmless `[error] presence disconnect error` log lines appear in the OLDER tests because sockets close after the test DB is dropped.
- Frontend: `socket/presence.ts` (`usePresence()` hook), Home listens for `unreadUpdate` and passes `online` to rows, Chatting emits `markRead` on open and for incoming messages while open, rows show 'Sender: ' prefix in groups ('You: ' for own). Preview '📷 Photo'/'🎥 Video' was done in Task 6.
- Caveat: presence/unread live in the Socket.IO server's memory-adapter rooms. On a serverless host (hosted Vercel URL) sockets do not persist, so this only fully works on a long-running server. Verify where the app's socket actually connects.
- Pre-existing oddity left alone: Chatting shows an 'Error: Message belongs to another conversation' alert if a message for ANOTHER chat arrives while a chat is open (it listens to the global newMessage event). Worth fixing (should ignore silently).

## Task 8 notes
- New `ChatBackground` (linear gradient #837372..#161111 + SVG radial glow #986952), restyled `GlassCardContainer` (glass header: back, ringed avatar, name, subtitle = group members' first names or 'Online', video + call), bubbles in `messagesContent` (received dark/translucent with caramel border + caramel sender name, sent caramel), centred time labels between clusters (>10 min or new day) replace per-bubble timestamps.
- Composer: pill input with camera icon (takes a photo -> composer attachment), round caramel +. `+` opens a Photo/Video menu; it turns into a send button when there is text or a selected attachment; a preview chip with remove (x) shows the selected media; spinner while uploading.
- FIX: `handleDeleteMessage` now sends `Authorization: Bearer <access token>` (retries once after `refreshAccessToken()` on 401).
- Fixed while here: header video/call icons were wired to each other's handlers (both still just console.log: calls are not built).
- Kept: keyboard listeners and composer translateY/inset logic, long-press actions (Forward / Save / Delete), fullscreen image viewer + shared VideoPlayerModal. Insets: image viewer padded by live insets; video viewer close button uses insets.top instead of a fixed 45.
- Not built (per brief): stacked photo gallery + emoji reactions (see Task 15 questions).
- DEVICE CHECK NEEDED: the Android composer uses a keyboard-height translateY AND app.json has softwareKeyboardLayoutMode 'resize'. If the composer floats too high with the keyboard open, that pre-existing double-shift is the cause.

## Tasks 9-10 notes
- `NewUserConversationModel.tsx` rewritten (one screen, `isGroup` 0/1). New Chat: back circle, 'New Chat' + real contact count, working search (name or email), 'New Group' row (flips the same screen with `router.setParams({isGroup:'1'})`), 'Contacts' label, rows with avatar/name/email/online dot, tab bar (Chats active). New Group: 'N selected', three layered glass rings + pencil around the group photo (still uses the gallery picker + `ReadyToUploadFile`), name field, 'Add members', round caramel checkmarks, Create Group above the tab bar (Groups active).
- Rules: needs a name AND >= 2 members; button is shown disabled otherwise. The old code only checked members (its `disabled` prop was ignored by `Button`), so a nameless group could be created; `createNewGroup` now guards the name too, and trims it.
- Tab bar is hidden while the keyboard is open (it would otherwise ride up over the form). Group mode reserves the bar's height on the container, so the button and the list end above it; New Chat pads the list with `useBottomClearance()`.
- Presence: backend `getPresence` now accepts `{ userIds }` (max 500, invalid ids ignored) and replies `{data, checked}`; the client store merges by `checked`. New Chat requests all contacts. Live updates for people you share no chat with are NOT pushed (dot refreshes when the screen opens).
- FloatingTabBar: tapping Chats/Groups from a modal screen now goes back to Home (previously a no-op when it was the 'active' tab).
- Privacy note (pre-existing): `getcontacts` returns EVERY registered user's name/email to every user.

## Task 11 notes
- `profileDashboard.tsx`: layout unchanged. Background = #856152, #3F3231, #4A352C, #2A1812, #0E0707 (navy tint overlay removed), glow orb rgba(213,142,80,0.30). The two tilted cards behind the avatar stay clear frosted glass (white 8% fill, 32% border; BlurView + dimezisBlurView kept). Status & Quick Contacts card and four tiles recoloured (warm glass, caramel badges replacing the green/violet ones, caramel ring on contacts, dashed caramel Add), palette button now dark with a caramel border (was navy-icon on white), Manrope fonts.
- Old bottom bar (Home/Search/Profile/Settings with fixed 64px + inset math, and a Settings button that pushed Profile onto itself) replaced by the shared FloatingTabBar (Profile active, no +). Scroll padding = `useBottomClearance()` (was insets.bottom + 90).
- No message/media statistics added.
- Still to verify on a phone: Android blur look, tab bar clearance on 3-button vs gesture nav.

## Task 12 notes
- `profileModel.tsx` live code rewritten, logic unchanged (load user, socket UpdatedProfile, gallery pick + `ReadyToUploadFile`, name validation, logout confirm). Hero shorter (`VerticalScale(175)`) with #8A4F30 circles; dark sheet (#22130D, #160B08, #0E0707); glass rings around the avatar; name on a caramel plate (a plain gradient View behind dark text: a real design element, not a web-only artefact, so a box is expected); 'Personal Information' caramel accent bar; email read-only with lock; icon tiles; logout beside `Save Changes`; FloatingTabBar (Profile active, `nested`).
- Insets: action row bottom padding = `useBottomClearance()` (replaces the old fixed extra 100/35). With the keyboard open the tab bar is hidden and the row sits on max(insets.bottom, 10). KeyboardAvoidingView pads on iOS only (Android is windowSoftInputMode resize).
- Tapping Profile on the nested tab bar goes back to the Profile screen; other tabs close Edit Info first, then replace/dismiss.

## Task 13: verification status
AUTOMATED (done): frontend `tsc` = only the known Chatting.tsx unused @ts-expect-error (now line 546); backend `tsc` clean; backend `npm test` all 4 suites PASS; `npx expo export --platform android` builds the Hermes bundle (imports/bundling OK). NOT a runtime or visual test.
NOT DONE: no device/emulator/web run was possible here, so no side-by-side screenshots and no Android nav-mode check were performed. Visual match to the designs is UNVERIFIED.
Fixed in this pass: BackendStatusBanner now sits below `insets.top` (was top:0 + 10px, under the status bar/cutout).

### Effects table (code review, not runtime)
- index.tsx FadeInDown.duration(850).springify() + 1500 ms replace + cleanup: kept.
- welcome.tsx FadeInDown.duration(900).springify(): kept (now on the group wrapping both boy layers); Get Started -> register: kept.
- splashScreen.tsx: untouched (unused).
- _layout.tsx modal presentations: untouched (only font gate added).
- BackendStatusBanner slide-down: kept, plus inset fix.
- Chat image viewer fade Modal + VideoPlayerModal: kept, inset-aware.
- profileDashboard BlurView glass + dimezisBlurView: kept (3 BlurViews); the old bottom BlurView bar replaced by FloatingTabBar (which also uses BlurView + dimezisBlurView).
- Inputs: focus highlight + show/hide password kept (AuthField); Edit Info/New Group fields keep focus highlight.
- Buttons/rows: pressed feedback (Pressable opacity) + loading spinners kept (CaramelButton).
- Chat: keyboard handling kept, long-press (forward/save/delete) kept, delete now authorised.
- Socket events/auth flow/confirm dialogs: kept.

### Android layout rules, code status
- ScreenWrapper insets.top only, `padBottom` prop; tab bar at insets.bottom + gap; lists/forms pad with `useBottomClearance()`; chat composer uses live insets; banner + viewers use insets. No fixed bar heights remain in the redesigned screens.
- `utils/styling.ts` (scale/VerticalScale) still reads Dimensions.get('window') once at import. That is YOUR existing token system (kept per brief): it does not react to rotation/foldables; orientation is locked to portrait in app.json. Layout of the redesigned screens uses useWindowDimensions or insets where it matters.

### Left for Tasks 14/15 (still old palette): AppSettings, Aboutinfo, ForwardPicker. Unused leftovers: splashScreen.tsx, components Button/Input/Loading/Header/logoutButton (no live importers).

### PHONE CHECKLIST (Android, run for each: 3-button nav AND gesture nav; small phone AND large phone; keyboard closed AND open)
1. Home: tab bar + round + clear the nav bar; last chat row scrolls fully above the bar; header/search below the status bar and camera cutout.
2. Home: camera button -> photo -> chat picker -> message arrives; menu (New Chat/New Group/Settings) opens under the header.
3. Home: chips filter; search filters the selected chip; Groups tab bar opens Groups chip; + opens New Group in that chip.
4. Home: unread badge appears live when another user messages, clears when you open the chat (also from a second device); online dot appears/disappears.
5. Chat: composer sits right above the nav bar (closed) and right above the keyboard (open) with NO double gap; + menu, camera, send, media preview; time labels; long-press Forward/Save/Delete (delete should now succeed).
6. New Chat/New Group: tab bar hides when typing; Create Group disabled until name + 2 members; button clears the bar.
7. Profile: blur looks like glass on Android (dimezisBlurView); tiles; tab bar.
8. Edit Info: Save Changes clears the tab bar in all nav modes; keyboard open: row on the inset, no bar.
9. Register/Login: keyboard open on a small phone: hero collapses, button reachable, Google button flow still works.
10. Splash/Welcome: entrance animations and 1.5 s hand-off; boy image pops above the circle without clipping.
11. Fonts: Manrope renders in all redesigned screens.

## Task 14 notes
- Design approved ('approve'). `AppSettings.tsx` rebuilt to it: mocha hero, dark sheet, glass section cards, caramel bars, icon tiles, FloatingTabBar (Settings active), live insets/clearance. New `services/settingsStore.ts` owns the `nexachat.settings.v1` object (key and shape unchanged, so old saved values survive, including the hidden darkMode and the Soon ones). New `utils/haptics.ts`.
- DEVIATION from the proposal: I said Push would 'work'. Not true: `registerAndSavePushToken` in the app is a no-op stub ('disabled in Expo Go') and the backend only stores tokens, it never sends pushes. So Push is also marked SOON (a live switch would gate nothing).
- Behaviour now: Haptic feedback WORKS (send, tab taps, long-press on a bubble; haptic on turning it on). Soon: Push, Message sounds, Auto-download, Read receipts (rows dimmed, no switch). Dark mode hidden. Server read-only + Connected/Unreachable via `verifyApiConnection`. Version text now comes from app.json (was hardcoded; About still says 2.0.0).
- Switch track is the native RN Switch in solid caramel (#D58E50), not the gradient track from the mock.
- Not run on a device. Haptics need a real phone.

## Task 15 notes
- About design added to the same canvas (https://claude.ai/artifact/2FtmSwPkHvQ7ozBJ1Wnsjj), not visually checked by me. Same content/order as `Aboutinfo.tsx`, recoloured.
- Found in the current About code: back button calls `navigation.goBack()` (no `navigation` prop under expo-router: would crash); uses RN `SafeAreaView` (no Android inset); hardcoded 'Version 2.0.0'; not registered in `_layout.tsx` (opens as a normal push).
- Waiting for approval of About. Then Forward picker design, then Groups tab page (one at a time). Also ask: chat reactions + stacked photo gallery.

## Next step
On approval of About: build it. Then show the Forward picker design.
