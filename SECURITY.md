# Security

To report a security problem, email [FILL IN: contact email]. Please don't open a public issue.

How the app is protected:

- `FINNHUB_API_KEY` and `SEC_USER_AGENT` are read only on the server (`lib/market.ts`, `lib/edgar.ts`) and never sent to the browser. The Finnhub key travels in a request header, not the URL.
- Every page sends a Content-Security-Policy, HSTS, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a locked-down permissions policy (`next.config.ts`).
- `/api/valuation` allows 20 lookups per visitor per minute and `/api/search` 120; SEC calls are throttled to 5 a second (`lib/ratelimit.ts`).
- Tickers are validated against a strict pattern and the SEC's own filer list before any paid or rate-limited call. Upstream URLs are fixed hosts; user input only ever becomes an encoded query value or a CIK number from the SEC list.
- Unexpected errors are logged on the server and shown to visitors as a plain message.
- Dependabot opens weekly dependency update PRs. `npm audit` reported 0 vulnerabilities on 2026-12-16.
