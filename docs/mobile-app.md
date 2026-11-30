# Everydaypane companion (Capacitor)

The kitchen **wall display is the household OS**. The phone app is a **Capacitor remote** with bidirectional sync: shopping, meals, messages, chores, family events, whiteboard, tasks, shared kitchen timers, GPS presence, and wall unlock.

## Layout

| Path | Role |
| --- | --- |
| [`apps/mobile/`](../apps/mobile/) | Capacitor iOS + Android shells (`com.everydaypane.app`) |
| [`/m/`](../src/app/m/) | First-party remote UI (Next.js), loaded by Cap `server.url` |
| [`/api/family/*`](../src/app/api/family/) | Timers, presence, push, whiteboard, tasks (plus existing meals/shopping/messages) |
| [`/api/display/timers/`](../src/app/api/display/timers/), [`presence/`](../src/app/api/display/presence/) | Wall sync feeds |

Do **not** ship a Cap shell that only opens `/family/` with no native plugins — Apple 4.2. The binary uses geolocation, push, camera (QR), preferences (offline shopping), and optional biometrics.

## Auth

- Same Clerk application as the web app.
- Cap WebView loading `https://www.everydaypane.com/m/` uses normal Clerk cookies + same-origin posts.
- Cross-origin Cap HTTP clients may send `Authorization: Bearer <Clerk session JWT>`. `requestSession` accepts Bearer; family mutations allow a verified session without `sameOrigin` ([`allowFamilyMutation`](../src/server/familyAuth.ts)).
- `AUTH_TEST_MODE=1`: Bearer may carry the signed `ep_test_session` payload (same as the cookie).

## Local run

```bash
# Terminal 1 — Next
npm run dev

# Terminal 2 — Cap (points at localhost:3000/m/ by default)
cd apps/mobile
npm install
npx cap sync
npx cap open ios    # or android
```

Production / TestFlight:

```bash
cd apps/mobile
npm run cap:sync:prod
```

## CI

`.github/workflows/ci.yml` runs on every non-markdown PR / `main` push:

| Job | What it does |
| --- | --- |
| **Capacitor Android** | `npm ci` in `apps/mobile`, `cap:sync:prod`, `./gradlew assembleDebug`, uploads the debug APK artifact (7 days) |
| **Capacitor iOS** | Same sync on `macos-15`, then unsigned `xcodebuild` for the iOS Simulator |

Both gate **CI passed**. Store signing and Play/App Store upload stay manual (TestFlight / Play Console).

## Native plugins

Installed in `apps/mobile`: App, Geolocation, Push Notifications, Local Notifications, Preferences, Camera.

Purpose strings / permissions are in:

- iOS: `apps/mobile/ios/App/App/Info.plist`
- Android: `apps/mobile/android/app/src/main/AndroidManifest.xml`

## Push

Phones register tokens at `POST /api/family/push/`. When `PUSH_DISPATCH_URL` is set, the server POSTs title/body/token there (optional `PUSH_DISPATCH_SECRET` Bearer). Without it, notify calls still succeed for tests but nothing leaves the server.

## Presence

Opt-in on `/m/presence/`. Home place is seeded from the dashboard location. Named places (school, work) are admin-managed. Outside known places, TomTom reverse geocode (same `TOMTOM_API_KEY` as commute) labels the nearest street; coordinates never reach the wall feed.

## Store checklist

1. Apple Developer + Google Play accounts (days to approve — start early).
2. Clerk: allow the Cap bundle / deep links if using native OAuth later; email OTP works in the WebView today.
3. Privacy Policy: location + push (see `/privacy/`).
4. App Review notes: “Remote for the Everydaypane wall — shopping, meals, timers, presence. Not a website wrapper; uses GPS, push, camera QR.”
5. Screenshots of `/m/` shopping, timers, presence, unlock.

## Out of scope (v1)

Views drag-and-drop editor (use Household on the web), Expo/React Native, granting `family` role full `/api/display/*`, replacing Home Assistant presence.
