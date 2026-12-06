# Vercel CDN: pay as you go, stay on Vercel

Date: 2026-12-06 (Melvin). Team decision for Gradelings, Liftsmith and Everyday Pane on the Vercel team "Melvin's projects". The same record is in each repo (`docs/vercel-cdn.md` here, `docs/decisions/2026-12-06-vercel-cdn-billing.md` in Gradelings, `docs/decisions/vercel-cdn.md` in Liftsmith).

Vercel emailed that the team had outgrown Flat Rate CDN and would move to Flat Rate CDN 50M at $100 a month on 13 December 2026. Measured usage in that cycle, as of 6 December:

| Project | CDN requests | Data transfer |
| --- | --- | --- |
| Gradelings | 13.2M | 282.3 GB |
| Liftsmith | 2.5M | 27 GB |
| Everyday Pane | 350.1K | 15.5 GB |
| Team | 16.1M of a 10M cap | 326.3 GB of 50 TB |

## Decisions

- **Stay on Vercel.** Do not move these apps onto Cloudflare Workers, Cloudflare Pages, or another host to dodge this bill.
- **Cloudflare stays DNS only** for the sites (grey cloud on `gradelings.com` and `www`, October 2026). Do not turn the proxy, caching, or HTML rewriting (Rocket Loader, email obfuscation) back on. They add a hop and break Gradelings' hashed content-security policy. Everyday Pane's Home Assistant tunnel and its Cloudflare Access lock are a different thing and stay as they are.
- **Flat Rate CDN is off.** Melvin turned the toggle off on 6 December 2026. The tier already in force runs until the end of this billing cycle. The 13 December 2026 renewal bills CDN usage as you go. Do not turn Flat Rate back on unless a full month passes about 60 million requests or about 1.5 TB of transfer.
- **Spend Management budget is $50** for the team. Melvin set it on 6 December 2026. The intent is a cap so a crawler spike cannot run past what the $100 tier would have cost. Pause at 100% takes Gradelings, Liftsmith and Everyday Pane offline until the cap is raised. Alerts alone only notify.
- **Do not change HTML caching or robots.txt on a guess.** The next cut waits on Vercel Usage sorted by path for Gradelings. Observability Plus is off on the team, so path totals are not in the CLI. If a few bots, or Gradelings' `/api/live/` and `/api/sync/`, are most of that project's requests, block non-search crawlers and give public HTML a real cache lifetime. That work is not done.

## Why the bill is requests, not bandwidth

The email's cap that broke was 10 million CDN requests. Transfer was 326 GB against 50 TB, about 0.6% of that allowance. Cloudflare's unmetered bandwidth does not change the line that was about to become $100.

Every request that reaches Vercel counts as a CDN request, including a cache hit. Vercel's own pricing note: a cached response still incurs a CDN request and the same fast data transfer as an uncached one. An `ETag` can turn a repeat into a 304, which moves fewer bytes and still counts as a request.

A browser cache (`Cache-Control: max-age`) is the thing that stops the request from being made. A CDN hit does not.

## What the three projects are doing

**Gradelings is the bill.** 13.2 million of 16.1 million requests, and 282 of 326 GB. This is the same shape as November 2026, when that project used 9.3 million requests and 128 GB against the 1M Flat Rate tier. The fixes from that cycle are live: public links prefetch only on hover, and the voice files are immutable for a year. Usage still grew.

Checked live on 6 December 2026:

- Gradelings' public HTML answers `public, max-age=0, must-revalidate`. The home page, `/curriculum/`, a grade page and a unit page were CDN hits (`x-vercel-cache: HIT` or `PRERENDER`) with ages of hours, and the browser is still told to revalidate every time. Those revalidations are billable.
- Gradelings' sitemaps list 25,916 URLs: 283 pages, 17,811 curriculum, 6,765 guides, 757 teachers, 300 worksheets. Its robots file allows every bot onto `/` except the app, parents, API, account, shared links, teachers and admin.
- The Gradelings home page is about 151 KB with 17 scripts. A grade page is about 73 KB. Viewport prefetch is already off.
- The Gradelings app syncs while the tab is visible, every 2 minutes. A class live poll is every 3 seconds while a question is open and every 15 seconds when idle.
- The voice pack is the bandwidth. English is about 97 MB on the wire (14.8 MB onnx wasm, 18.1 MB phonemize data, 63.2 MB Amy). French and Spanish each add a 63.2 MB voice. A new device is about 100 MB, and that is the largest part of Gradelings' bandwidth. The files are immutable for a year, so a device that already has them should not download them again. A first download is a handful of requests. It accounts for the gigabytes. It does not account for 13 million requests.

About 509 requests per indexed Gradelings URL in this partial cycle, against about 47 per indexed Liftsmith URL. That ratio is the signal that Gradelings is re-requested far harder. The split between crawlers, HTML revalidation and the app polls was not measured. Top Paths is still the missing number.

**Liftsmith is not what tripped the cap.** 2.5 million requests and 27 GB. The sitemaps list about 6,515 site URLs plus 46,745 gym URLs. The gym finder page was `max-age=300`. A large catalogue with far fewer requests per URL.

**Everyday Pane is the displays.** 350 thousand requests and 15.5 GB, about 44 KB each. The public site has 82 sitemap URLs, so this is not crawlers. The homepage is `private, no-cache, no-store`. Wall displays poll settings about every 30 seconds and load photos. A small share of the request cap, and a no-store document so those screens never reuse a cached page.

## What pay as you go costs at this volume

Rates checked 6 December 2026.

Flat Rate tiers: 1 million requests and 1 TB included with Pro, $20 for 10 million and 50 TB, $100 for 50 million and 50 TB, $300 for 150 million and 50 TB. While it is on, it also covers fast data transfer, blob data transfer, sandbox data transfer, and observability events generated from CDN requests.

On-demand, Washington (`iad1`): $2.00 per million CDN requests and $0.15 per GB of fast data transfer, with no included amount printed on that regional card. Montréal (`yul1`): $2.20 per million requests, transfer still $0.15 per GB. Blob data transfer is $0.05 per GB. Pro has a $20 monthly credit across resources. The marketing pricing page still said Pro includes 10 million requests and 1 TB and then $2 per extra million. The CDN usage doc's Pro column says the inclusion is Flat Rate CDN. This decision uses the regional card, which is the more expensive reading, and pay as you go is still under $100.

This cycle, from the first unit, Washington rates: 16.1 million requests is about $32, and 326 GB is about $49, about $81 before the $20 credit and about $61 after. If the pace from 13 November through 6 December holds to the 13 December renewal, the month is about 21 million requests and 420 GB: about $105 before the credit and about $85 after. The $100 tier costs less only once requests pass about 60 million, or transfer passes about 1.5 TB, and only if the credit is already spent on other products. Neither is close. Observability Plus is off. Everyday Pane's photo bytes, even if they are blob transfer at $0.05 per GB, do not close the gap.

Flat Rate forgives an in-cycle spike and then ratchets the tier up at the next renewal if the cycle ends over the cap. That is how 9.3 million requests became the 10 million tier, and how 16.1 million was about to become $100. Pay as you go bills the spike. The $50 budget is the brake that Flat Rate was providing.

## Why a Cloudflare move does not pay

The expensive part of this invoice is requests for HTML that must revalidate, for an app that polls, and for a 26,000-URL catalogue that every bot may crawl. Those still need an origin. Cloudflare in front would serve files that can sit in cache. The voice files already can, and they are not the request problem. Pages sent with `max-age=0` would still be rechecked at the origin unless a Cloudflare cache rule ignored the origin header, which is the same class of rewrite that already broke the hashed CSP.

Leaving Vercel means re-hosting the Next.js servers, the crons, about 26,000 Gradelings prerendered URLs, about 47,000 Liftsmith gym pages, blob, and the native apps that call these hosts. That is weeks of work to save the gap between pay as you go and $100 a month.
