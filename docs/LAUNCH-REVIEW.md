# Launch review: security and legal (2026-12-16)

This is a technical review, not legal advice. Items marked **[FILL IN]** need your details; nothing here invents legal facts about you.

## What the app is

| Question | Answer from the code |
| --- | --- |
| Stack | Next.js 16 (App Router), React 19, TypeScript, hosted on Vercel. No database, no accounts, no payments, no email, no analytics, no cookies. Fonts self-hosted from npm (`@fontsource`). |
| Data collected | The ticker or company name typed into the search box (`components/SearchBar.tsx`, `app/page.tsx`). Every request also carries IP address, user agent, URL and time, which Vercel logs. The new rate limiter holds the IP in memory for about 60 seconds (`lib/ratelimit.ts`). |
| Where it is sent | Ticker → SEC EDGAR (`lib/edgar.ts`) and Finnhub (`lib/market.ts`), from the server only. Treasury CSV gets no user data. Request metadata → Vercel (host). The browser talks only to this site (enforced by the new CSP). |
| What is sold | Nothing. No prices, plans or checkout in the code. **[FILL IN: confirm it stays free; say if you plan ads, donations or paid plans]** |
| Countries | None named in the code; the site is reachable worldwide. **[FILL IN: target countries]** |

## The 20 points

| # | Point | Problem? | Where | Fix |
| --- | --- | --- | --- | --- |
| 1 | Privacy policy from real data | Yes, there was none | — | Added `app/privacy/page.tsx`, written from the data table above. Owner, email, log retention and EU/UK basis left as [FILL IN]. |
| 2 | Terms of use | Yes, there were none | — | Added `app/terms/page.tsx`: not investment advice, data accuracy, personal non-commercial use, no scraping, minimum age, no warranty, liability limit, governing law [FILL IN]. |
| 3 | Refund rules before payment | Not applicable | — | No payments. |
| 4 | Cookie banner Reject = Accept | Not applicable | — | No cookies or trackers, so no banner is needed. If you turn on any analytics that sets cookies, this becomes applicable. |
| 5 | Consent boxes unticked, newsletter separate | Not applicable | — | No forms, consent boxes or newsletter. |
| 6 | Collect only needed fields | No problem | `components/SearchBar.tsx` | The only field is the ticker. Added `maxLength={60}` and server-side length caps (`app/api/search/route.ts`, `app/api/valuation/route.ts`). |
| 7 | Third-party scripts, none before consent | No problem | `next.config.ts` | No third-party scripts. The new CSP (`script-src 'self'`, `connect-src 'self'`) blocks any from loading. |
| 8 | Unsubscribe without login | Not applicable | — | No email. |
| 9 | One-click cancel | Not applicable | — | No subscriptions. |
| 10 | Full price, no hidden fees | Not applicable | — | Free, no prices. |
| 11 | Invented reviews and counters | No problem | — | None in the app. |
| 12 | Promises the product doesn't keep | Small problem | `app/page.tsx:111` (was "Follow the setup steps in the README") | Visitors were told to follow a README they can't use; now says live data isn't available right now. The footer disclaimer was strengthened (below). Valuation wording ("Trades below this estimate") already avoids buy/sell calls. |
| 13 | Alt text for images | Small problem | `components/Charts.tsx:148` | No `<img>` files. Charts have `role="img"` + `aria-label`; the price range line had a label but no role, now fixed. |
| 14 | Text contrast | Yes | `app/globals.css:12` | Secondary text `#7c766a` was 3.96:1 on the paper colour (WCAG AA needs 4.5:1). Darkened to `#665f54` (5.5:1 on paper, 4.7:1 on the yellow highlighter). Note: the open redesign PR #2 uses its own palette; its red step numbers (`--margin #cf6f63`, 3.0:1) also fail and need darkening to about `#a8443a`. |
| 15 | Works from the keyboard | Mostly fine | `components/SearchBar.tsx:93` | Tabbed through the whole worked example: every button, input and slider is reachable, Enter submits, arrows move through suggestions. Added proper combobox semantics (`role="combobox"`, `aria-expanded`, `aria-activedescendant`) so screen readers announce the suggestions. |
| 16 | Who owns it, how to get in touch | Yes, nowhere on the site | `components/SiteFooter.tsx`, `lib/site.ts` | New footer on every page: Terms, Privacy, Contact, copyright with owner. All owner details live in `lib/site.ts` as [FILL IN]. |
| 17 | Parental consent for children | Not applicable (with a guard) | `app/terms/page.tsx`, `app/privacy/page.tsx` | No personal data is asked for, and the site isn't aimed at children. Terms set a minimum age of 13 (`lib/site.ts`, change if you want 18). |
| 18 | Image and icon licences | No problem | — | No image or icon files; charts are hand-drawn SVG. Recorded in `THIRD_PARTY_NOTICES.md`. |
| 19 | Font licences | No problem | `app/layout.tsx` | Newsreader, IBM Plex Mono, Instrument Sans: all SIL OFL 1.1, self-hosted, fine for web use. Recorded in `THIRD_PARTY_NOTICES.md`. |
| 20 | Delete account button | Not applicable | — | No accounts. Privacy policy explains how to ask about server logs. |

## Other checks (hacking, data leaks)

| Check | Result | Fix |
| --- | --- | --- |
| Secrets in code and git history | None. `.env*` is git-ignored; only empty `.env.example` committed. | — |
| API keys reaching the browser | No. Both keys are server-only. But the Finnhub key was sent in the URL query string, where it can land in logs and error text. | Key now sent in the `X-Finnhub-Token` header (`lib/market.ts:16`). |
| Dependency vulnerabilities | `npm audit`: 0. | Added `.github/dependabot.yml` for weekly update PRs. |
| Security headers | None were set. | `next.config.ts`: CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP; removed `X-Powered-By`. Checked in a browser: no CSP errors, worked example still runs. |
| Error messages leaking internals | Unknown errors were sent to visitors verbatim (`app/api/valuation/route.ts`), and setup errors named the missing secret. | Only messages written for visitors are shown; everything else is logged and replaced with a plain message. |
| Abuse of free APIs (cost, bans) | No limits; anyone could loop the API and burn the Finnhub quota or get the server's IP blocked by the SEC. Made-up tickers still spent 3 Finnhub calls. | Per-visitor limits (20 valuations/min, 120 searches/min), SEC throttle 5 req/s (`lib/ratelimit.ts`, `lib/edgar.ts:360`), ticker checked against the SEC list before Finnhub (`lib/load.ts:25`). |
| Memory exhaustion | Up to 50 company files (10 MB+ each) cached per instance. | Cache capped at 20 (`lib/edgar.ts:442`). |
| Injection / SSRF / XSS | None found. Upstream hosts are fixed; user input only becomes an encoded query value or an SEC-supplied CIK. No `dangerouslySetInnerHTML`; React escapes output. GET-only API, no auth, so no CSRF or IDOR surface. | — |
| SEC fair-access rules | User-Agent with contact is required and sent; 10 req/s cap now respected. | — |

Rate limits are per server instance (in memory). For a hard global limit, turn on Vercel Firewall rate limiting or Bot Protection in the dashboard.

## Picky-lawyer walkthrough

| What I found | What I fixed | What I need from you |
| --- | --- | --- |
| No privacy policy, no terms | Wrote both from the actual code | Owner name, location, contact email, effective date (`lib/site.ts`) |
| Valuation could read as advice; disclaimer was one soft line | Footer now says "education only, not investment advice", on every page; terms have a full section | Decide if you also want the disclaimer next to the final valuation figure (touches the worksheet the redesign is changing) |
| No owner or contact on the site | Footer with copyright, contact, links | Same details as above |
| Finnhub free key is for personal use only; a public launch may breach their terms | Attribution link added; terms forbid resale of market data | Check Finnhub's terms and decide: paid plan, or ask Finnhub in writing |
| Vercel Hobby plan is for non-commercial use | — | Confirm the site is non-commercial, or move to Vercel Pro |
| No LICENSE in the repo | Added "All rights reserved" `LICENSE` | Owner name; tell me if you'd rather open-source it (MIT) |
| Data sources not credited | SEC, Finnhub and Treasury credited in the footer and notices | — |
| Error text told public visitors to read the README | Replaced | — |
| Grey text below accessibility contrast | Fixed on the live palette; flagged for PR #2 | — |
| Vercel request-log retention unknown | Placeholder in privacy policy | Your Vercel plan's log retention; whether Vercel Analytics or Speed Insights is on |

## Questions for a real lawyer

1. Is an "education only" disclaimer enough for a tool that shows a per-share "estimated value" next to the market price, or does the comparison risk being treated as personalised investment advice or a research report in the countries you target?
2. Do the liability limitation and "as is" wording hold up under consumer law where you launch (EU, UK and some US states limit them)?
3. Which governing law and courts should the terms name, and do you need an arbitration clause or class-action waiver?
4. Does Finnhub's licence allow showing its price and beta to the public on a free site, and what attribution does it require?
5. If EU or UK visitors are in scope: is "legitimate interests" the right basis for server logs and rate limiting, and do you need an EU/UK representative?
6. Do any US state privacy laws (for example California's CCPA) apply at your size, given you collect no accounts and sell nothing?
7. Should the business be run through an LLC rather than in your own name, to keep personal liability apart?
8. Is "Intrinsic" free to use as a product name (trademark search)?
