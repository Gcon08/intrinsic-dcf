# Third-party notices

## Fonts (self-hosted, bundled into the site)

| Font | Package | License |
| --- | --- | --- |
| Newsreader | `@fontsource/newsreader` | SIL Open Font License 1.1 (Copyright 2020 The Newsreader Project Authors) |
| IBM Plex Mono | `@fontsource/ibm-plex-mono` | SIL Open Font License 1.1 (Copyright IBM Corp.) |
| Instrument Sans | `@fontsource-variable/instrument-sans` | SIL Open Font License 1.1 (Copyright The Instrument Sans Project Authors) |

The OFL allows bundling and serving these fonts with a website, including commercial ones, as long as the fonts aren't sold on their own. Full license texts ship in each package's `LICENSE` file under `node_modules`.

## Images and icons

The site uses no image files, icon sets or stock art. Charts are drawn in SVG by this project's own code.

## Software

Runtime packages and their licenses (from `npm ls --omit=dev`): Next.js, React and React DOM (MIT); `@swc/helpers`, `styled-jsx`, `postcss` and other Next.js dependencies (MIT, Apache-2.0, ISC, BSD-3-Clause, 0BSD); `caniuse-lite` (CC-BY-4.0, build-time browser data); `sharp` and its `libvips` binaries (Apache-2.0 and LGPL-3.0-or-later, used unmodified by Next.js on the server for image optimization; this site serves no optimized images).

## Data

| Source | Terms |
| --- | --- |
| SEC EDGAR (company facts, ticker list) | U.S. government data, public domain. Access must follow the SEC's fair-access policy: a declared User-Agent with contact details, and no more than 10 requests per second. The app sends `SEC_USER_AGENT` and throttles itself to 5 requests per second per server instance. |
| U.S. Treasury daily yield curve | U.S. government data, public domain. |
| Finnhub (price, beta, company profile) | Governed by Finnhub's terms of service. Their free plan is for personal use; a public or commercial site may need a paid plan. See docs/LAUNCH-REVIEW.md. |
