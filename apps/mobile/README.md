# Everydaypane Capacitor companion

See [`docs/mobile-app.md`](../../docs/mobile-app.md).

```bash
npm install
npx cap sync
npm run cap:sync:prod          # store / CI URL → www.everydaypane.com/m/
npm run android:assemble       # debug APK (same as CI)
npx cap open ios
npx cap open android
```

CI runs `cap:sync:prod` plus Android `assembleDebug` and an unsigned iOS Simulator build (see `.github/workflows/ci.yml`).
