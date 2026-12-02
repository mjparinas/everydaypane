# Clerk authentication

Everydaypane uses [Clerk](https://clerk.com) for household and platform-staff identity. Turso stays the source of truth for household membership (`accounts` / `account_members`, admin vs family). Wall display unlock (`/display/unlock/` QR / phone code, `ep_wall` + `ep_display`) is unchanged and does not use Clerk.

## Dashboard setup

1. Create an application (or `vercel integration add clerk`).
2. **User & authentication:** enable email address, verify at sign-up with **Email verification code**, sign-in with email code. Disable passwords unless you want them.
3. **Staff:** `ADMIN_EMAILS` use that same Clerk sign-in. A second factor, if you want one, is turned on in the Clerk Dashboard. This app does not run its own.
4. **Account Portal:** production sign-in and sign-up buttons use `NEXT_PUBLIC_CLERK_SIGN_IN_URL` (`https://accounts.everydaypane.com/sign-in`) and `NEXT_PUBLIC_CLERK_SIGN_UP_URL` (`https://accounts.everydaypane.com/sign-up`). Leave the Dashboard component paths unset so the portal stays on. `/signin/` remains the local and CI page.
5. **Webhook:** `user.created` → `https://www.everydaypane.com/api/clerk/webhook/` with `CLERK_WEBHOOK_SIGNING_SECRET`. On create, we call `createAccount` when the email is new (household name from `unsafeMetadata.householdName`).
6. Brand Clerk emails to match Everydaypane (mark blue `#3b5bdb`); alert mail still goes through Resend (`src/lib/email.ts`).

## Env

See `.env.example`: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`.

### Production DNS (Frontend API)

Clerk production instances usually serve the Frontend API on a subdomain such as `https://clerk.everydaypane.com`
(CNAME in your DNS → Clerk). The browser calls that host for sign-in/sign-up. Our CSP lists it in
`connect-src` / `script-src` / `frame-src` (set `NEXT_PUBLIC_CLERK_FRONTEND_API` if the host isn’t the default).
Document CSP also uses `'strict-dynamic'`, so those hosts do not actually authorize scripts — `AppClerkProvider`
must pass the per-request nonce from `x-nonce` (and `dynamic`) so `clerk.browser.js` can load.

If you see `ClerkJS: Network error … Failed to fetch` against `clerk.everydaypane.com`, check:

1. DNS + SSL for that host (it should answer Clerk’s API, not a parking page).
2. CSP includes that exact origin (not only `*.clerk.com`).
3. The app does not proxy `/__clerk`. That path returns `host_invalid` unless the Dashboard proxy URL is set. Leave `frontendApiProxy` off while the CNAME is in use.

## Import existing members

```bash
node scripts/clerk-export-users.mjs > clerk-users.json
npx clerk@latest migrate import ./clerk-users.json --source --dry-run
npx clerk@latest migrate import ./clerk-users.json --source --yes
```

Users have no passwords; they sign in with an email code after import.

## Local / CI without Clerk

Set `AUTH_TEST_MODE=1` and leave Clerk keys empty. Sign-in uses `/api/auth/test-signin/` and an `ep_test_session` cookie. Playwright (`scripts/e2e.mjs`) does this automatically. Never enable `AUTH_TEST_MODE` in production.

## People's names

The household header and the marketing site's account chip show the person's name from their Clerk profile (full
name, else first and last, else username) and fall back to the email only when there is none (Melvin, 2026-11-27).
Email-code sign-in doesn't ask for a name unless **First and last name** is turned on under User & authentication in
the Clerk Dashboard; anyone can add theirs on the Account Portal's profile page (`accounts.everydaypane.com/user`).

## Capacitor companion

The Everydaypane app (`docs/mobile-app.md`) uses the same Clerk application. The Cap WebView on
`https://www.everydaypane.com/app/` keeps cookies. Cross-origin Cap HTTP may send `Authorization: Bearer <session JWT>`;
`requestSession` verifies it with `@clerk/backend`. In `AUTH_TEST_MODE`, Bearer may carry the same signed test-session
payload as the cookie.

### Google sign-in (system browser handoff)

Google blocks OAuth inside the Cap WebView (`authorization_invalid`). Flow: tapping **Continue with Google** opens
`https://www.everydaypane.com/signin/native-handoff/` in **Chrome Custom Tabs / Safari (`ASWebAuthenticationSession`)**.
If the browser isn't signed in yet, that page redirects to Clerk's Account Portal (`accounts.everydaypane.com/sign-in`,
standard web Google/email/passkey OAuth — no Clerk Native SSO allowlist needed). Once signed in,
`/signin/native-handoff/` mints a 120-second single-use Clerk sign-in token via `clerkClient.signInTokens.createSignInToken`
and returns to the app via `everydaypane://sso-callback?ticket=…` (with an Android `intent://` **Continue to Everydaypane**
HTTP redirect so Chrome returns to the app automatically; the rendered button remains a fallback for other clients). The native shell loads `/signin/sso-callback/?ticket=…` in the WebView, which
calls `signIn.ticket({ ticket })` + `signIn.finalize()` to establish a first-party Clerk session cookie in the WebView.

Native phones always land on `/signin/` (not the Account Portal) so **Continue with Google** can launch that flow;
email codes keep working there too. The Cap shell does not allow-navigate `accounts.everydaypane.com`, so Account
Portal Google cannot run in the WebView by mistake.
