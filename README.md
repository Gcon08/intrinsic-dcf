# Intrinsic

A discounted cash flow worksheet. Type a ticker; it reads the company's SEC filings, projects free cash flow, discounts it at the weighted average cost of capital, and walks through every step with notes in the margin. Every assumption is editable, and a sensitivity table and a plain-language reading explain what the result means.

## Run it locally

You need Node.js 20 or newer (`node -v` to check; install from https://nodejs.org).

```bash
npm install
cp .env.example .env.local     # then fill in the two values, see below
npm run dev
```

Open http://localhost:3000. The "worked example" link works even before you add any keys.

### The two settings in `.env.local`

| Setting | What it is | Where to get it |
| --- | --- | --- |
| `FINNHUB_API_KEY` | Live share price, beta, and company name | Free account at https://finnhub.io/register; the key is on your dashboard |
| `SEC_USER_AGENT` | The SEC asks automated tools to say who they are | No sign-up. Write your name or app name and an email, e.g. `Intrinsic DCF you@example.com` |

Both stay on the server. The browser only ever talks to this app's own `/api` routes, so your key never ships to visitors.

## Deploy (Vercel, free)

1. Push this folder to a GitHub repository.
2. Sign in at https://vercel.com with GitHub, choose **Add New → Project**, and import the repository. Vercel detects Next.js; keep the defaults.
3. Under **Environment Variables**, add `FINNHUB_API_KEY` and `SEC_USER_AGENT` with the same values as your `.env.local`.
4. Click **Deploy**. Later pushes to `main` redeploy automatically.

## Before launch

Fill in every `[FILL IN]` in `lib/site.ts` (owner, contact email, governing law, effective date), `LICENSE` and `SECURITY.md`. The privacy policy (`/privacy`) and terms (`/terms`) read from `lib/site.ts`. See `docs/LAUNCH-REVIEW.md` for the full security and legal review.

## How it's built

```
app/page.tsx              search page and result states
app/api/valuation         server route: fetches and assembles one company's data
app/api/search            server route: ticker suggestions from the SEC's ticker list
components/Worksheet.tsx  the eight-step worksheet, all recalculation happens here in the browser
components/Charts.tsx     hand-drawn SVG charts (no chart library)
lib/dcf.ts                the valuation math, pure functions, fully tested
lib/defaults.ts           turns raw filings into starting assumptions
lib/edgar.ts              reads SEC XBRL "company facts" and handles tag differences between companies
lib/market.ts             Finnhub price/beta and the Treasury 10-year yield
lib/narrative.ts          writes the "What this means" paragraphs
lib/sample.ts             bundled Apple FY2020–24 data for the worked example
```

Data sources:

- **SEC EDGAR** (free, no key): revenue, operating cash flow, capital spending, interest, taxes, debt, cash, shares outstanding. Every US filer, 10+ years.
- **Finnhub** (free key, 60 calls/minute): price, beta, display name. Each lookup uses 3 calls.
- **US Treasury** (free, no key): the 10-year yield used as the risk-free rate. If it can't be fetched, the app falls back to the value in `lib/defaults.ts`.

## Tests

```bash
npm test
```

Covers the WACC, growth fade, discounting, Gordon growth terminal value, reverse DCF, sensitivity grid, and the SEC parser (tag switching, restatements, share classes, stale balance-sheet tags).

## Known limits

- Banks, insurers and REITs don't suit a free-cash-flow DCF; their numbers will look odd.
- Leases, pensions, minority interests and stock-based compensation aren't adjusted for.
- Foreign companies that file 20-F reports may have incomplete data.
- Companies with negative free cash flow get a value, but it isn't meaningful; the page says so.
