// Security headers on every response. The display needs camera snapshots and photos from our own origin only
// (they're proxied), so img-src stays 'self' plus data: and blob: for the QR code and offline copies. The one page from
// Earth, TradingView, YouTube, Vimeo, Google Maps and Instagram embeds need their origins in frame-src; 'self' is also
// allowed so the admin Views tab can embed /household/preview/ (Melvin, 2026-11-22: live draft preview).
//
// script-src never allows 'unsafe-inline': Next.js pages get a per-request nonce from proxy.ts; the display shell only
// loads /display/display.js from our origin (src/server/displayHtml.ts). 'strict-dynamic' ignores host allowlists, so
// Clerk's clerk.browser.js must carry that nonce (AppClerkProvider). style-src still needs 'unsafe-inline' because
// both the admin panel and the display set style attributes (theme colours, grid placement).
//
// Wall displays (/d/…) stay unframeable (frame-ancestors 'none'). Admin preview HTML allows frame-ancestors 'self'
// so the Views tab can show a live draft without opening a new tab.
//
// The internet widget measures the home connection from the screen itself, so connect-src allows Cloudflare's speed
// test servers (src/lib/internet.ts).

export function contentSecurityPolicy(opts: {
  nonce?: string;
  script: "nonce" | "self";
  /** Who may embed this document. Default: nobody. Preview pages use 'self'. */
  frameAncestors?: "'none'" | "'self'";
  /**
   * When the page itself was served over HTTPS. Off for http://localhost e2e/dev — otherwise the browser upgrades
   * every asset to https://localhost and Chromium logs net::ERR_SSL_PROTOCOL_ERROR (plain HTTP has no cert).
   */
  upgradeInsecureRequests?: boolean;
}): string {
  const isDev = process.env.NODE_ENV === "development";
  // Dev-only allowance so impeccable live mode can load. Never reaches production.
  const impeccableLiveDev = isDev ? " http://localhost:8400" : "";
  const script =
    opts.script === "nonce" && opts.nonce
      ? `'self' 'nonce-${opts.nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}${impeccableLiveDev}`
      : `'self' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}${impeccableLiveDev}`;
  // Clerk Frontend API (and Cloudflare Turnstile challenges). Production uses a DNS Frontend API host
  // (clerk.everydaypane.com); `*.clerk.com` does not cover that, so list it explicitly. Optional
  // NEXT_PUBLIC_CLERK_FRONTEND_API overrides for another custom host.
  const clerkFapi =
    process.env.NEXT_PUBLIC_CLERK_FRONTEND_API?.replace(/\/$/, "") ||
    (process.env.NEXT_PUBLIC_SITE_URL?.includes("everydaypane.com") ? "https://clerk.everydaypane.com" : "");
  const clerkExtra = clerkFapi ? ` ${clerkFapi}` : "";
  const clerkScript = `https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com https://*.protect.clerk.com${clerkExtra}`;
  const clerkConnect = `https://*.clerk.accounts.dev https://*.clerk.com https://api.clerk.com https://clerk-telemetry.com https://challenges.cloudflare.com https://*.protect.clerk.com:*${clerkExtra}`;
  const clerkFrame = `https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com https://*.protect.clerk.com${clerkExtra}`;
  // Optional Rhasspy Piper Amy voice caching on the display downloads ONNX/WASM assets from Hugging Face and CDNs.
  const piperConnect =
    "https://huggingface.co https://*.hf.co https://*.huggingface.co https://cdnjs.cloudflare.com https://cdn.jsdelivr.net";
  const directives = [
    "default-src 'self'",
    `script-src ${script} ${clerkScript}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://img.clerk.com",
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self' https://speed.cloudflare.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io ${piperConnect} ${clerkConnect}${impeccableLiveDev}`,
    [
      "frame-src 'self'",
      clerkFrame,
      "https://earth.nullschool.net",
      "https://embed.windy.com",
      "https://s.tradingview.com",
      "https://www.tradingview-widget.com",
      "https://www.youtube.com",
      "https://www.youtube-nocookie.com",
      "https://player.vimeo.com",
      "https://www.google.com",
      "https://maps.google.com",
      "https://www.instagram.com",
    ].join(" "),
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    `frame-ancestors ${opts.frameAncestors ?? "'none'"}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  if (opts.upgradeInsecureRequests !== false) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

/** Baseline CSP (no nonce): APIs, the display shell, and anything that isn't a Next.js document. */
export const CSP = contentSecurityPolicy({ script: "self" });

/** Admin preview shell: same as CSP, but the Views tab may embed it same-origin. */
export const CSP_PREVIEW = contentSecurityPolicy({ script: "self", frameAncestors: "'self'" });

/** Display/preview CSP with upgrade-insecure-requests only when the page was served over HTTPS. */
export function displayCsp(opts: { preview: boolean; https: boolean }): string {
  return contentSecurityPolicy({
    script: "self",
    frameAncestors: opts.preview ? "'self'" : "'none'",
    upgradeInsecureRequests: opts.https,
  });
}

/** Headers that don't need a per-request nonce. CSP for HTML documents is set in proxy.ts / displayHtml. */
export const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

/** Same as SECURITY_HEADERS, but allow same-origin framing (admin live preview). */
export const SECURITY_HEADERS_PREVIEW = SECURITY_HEADERS.map((h) =>
  h.key === "X-Frame-Options" ? { key: "X-Frame-Options", value: "SAMEORIGIN" } : h,
);
