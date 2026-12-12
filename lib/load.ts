import { companyFactsFor, extract, NotFoundError } from "./edgar";
import { marketSnapshot, tenYearYield } from "./market";
import type { Fundamentals } from "./types";

/** Assemble everything the model needs for one ticker. Runs on the server only. */
export async function loadFundamentals(rawTicker: string): Promise<Fundamentals> {
  const ticker = rawTicker.trim().toUpperCase();
  if (!/^[A-Z0-9.\-]{1,10}$/.test(ticker)) throw new NotFoundError("That doesn't look like a ticker.");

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
  const shares = ex.sharesOutstanding ?? market.sharesOutstanding;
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
    sharesAsOf: ex.sharesOutstanding ? ex.sharesAsOf : null,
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
