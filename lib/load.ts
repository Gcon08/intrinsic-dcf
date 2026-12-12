import { companyFactsFor, extract, NotFoundError, secSymbol } from "./edgar";
import { marketSnapshot, tenYearYield } from "./market";
import type { Fundamentals } from "./types";

/** Assemble everything the model needs for one ticker. Runs on the server only. */
export async function loadFundamentals(rawTicker: string): Promise<Fundamentals> {
  const cleaned = rawTicker.trim().toUpperCase().replace(/^\$/, "");
  if (!/^[A-Z0-9][A-Z0-9./ \-]{0,9}$/.test(cleaned)) {
    throw new NotFoundError("That doesn't look like a ticker. Try something like AAPL or BRK.B.");
  }
  // Finnhub writes share classes with a dot (BRK.B); the SEC with a dash (BRK-B).
  const ticker = secSymbol(cleaned).replace(/-/g, ".");

  const [facts, market, rf] = await Promise.all([
    companyFactsFor(ticker),
    marketSnapshot(ticker),
    tenYearYield(),
  ]);
  const ex = extract(facts);

  if (ex.history.length < 2) {
    throw new NotFoundError(
      `${ticker} hasn't filed enough annual cash flow data with the SEC to build a model (new listings and foreign filers often haven't).`,
    );
  }
  if (!market.price) throw new NotFoundError(`No current price found for ${ticker}.`);

  const notes = [...ex.notes];
  if (market.currency && market.currency !== "USD") {
    notes.push(`Price is quoted in ${market.currency} but filings are in USD; per-share comparisons may be off.`);
  }
  let shares = ex.sharesOutstanding ?? market.sharesOutstanding;
  // Cross-check the SEC cover-page count against Finnhub. A big mismatch usually means
  // the cover page counts only one share class, or the filer reports in ADR terms.
  if (ex.sharesOutstanding && market.sharesOutstanding) {
    const ratio = ex.sharesOutstanding / market.sharesOutstanding;
    if (ratio < 0.5 || ratio > 2) {
      shares = market.sharesOutstanding;
      notes.push("The SEC filing's share count didn't match the market's, so shares outstanding come from Finnhub.");
    }
  }
  const latestYear = ex.history.at(-1)!.year;
  if (latestYear < new Date().getUTCFullYear() - 2) {
    notes.push(`The most recent annual filing with cash flow data is from ${latestYear}, so this model is out of date.`);
  }
  if (!shares) throw new NotFoundError(`Couldn't find shares outstanding for ${ticker}.`);
  if (!ex.sharesOutstanding) notes.push("Shares outstanding come from Finnhub because the SEC cover page didn't list them.");

  return {
    ticker,
    name: market.name || ex.name,
    exchange: market.exchange,
    currency: "USD",
    price: market.price,
    priceAsOf: market.priceAsOf ?? new Date().toISOString(),
    beta: market.beta,
    sharesOutstanding: shares,
    sharesAsOf: shares === ex.sharesOutstanding ? ex.sharesAsOf : null,
    totalDebt: ex.totalDebt,
    cash: ex.cash,
    balanceSheetDate: ex.balanceSheetDate,
    history: ex.history,
    riskFreeRate: rf?.rate ?? null,
    riskFreeAsOf: rf?.asOf ?? null,
    source: "live",
    notes,
  };
}
