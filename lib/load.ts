import {
  companyFactsFor,
  extract,
  findFiler,
  filesUnderIfrs,
  isBank,
  mergeFacts,
  NotFoundError,
  predecessorFacts,
  secSymbol,
} from "./edgar";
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

  // Check the symbol against the SEC's list first, so made-up tickers never spend Finnhub calls.
  await findFiler(ticker);
  const [ownFacts, market, rf] = await Promise.all([
    companyFactsFor(ticker),
    marketSnapshot(ticker),
    tenYearYield(),
  ]);
  let facts = ownFacts;
  let ex = extract(facts);
  const notes: string[] = [];

  if (isBank(facts)) {
    throw new NotFoundError(
      `${ticker} is a bank. Banks lend out their customers' deposits, so their cash flow doesn't separate operations from financing and a free-cash-flow DCF gives meaningless results. Banks are usually valued on earnings, dividends or book value instead.`,
    );
  }
  if (ex.history.length < 2) {
    // A new holding company (e.g. ExxonMobil's 2026 reorganization) starts with no annual
    // filings of its own; borrow the history of the company it replaced.
    const prior = await predecessorFacts(facts).catch(() => null);
    if (prior) {
      facts = mergeFacts(prior, facts);
      ex = extract(facts);
      notes.push(`Earlier years come from ${prior.entityName}, the company ${facts.entityName} replaced.`);
    }
  }
  if (ex.history.length < 2) {
    throw new NotFoundError(
      filesUnderIfrs(facts)
        ? `${ticker} is a foreign company that reports to the SEC under international accounting rules (IFRS), usually in its home currency. This app reads US-GAAP filings in dollars, so it can't model ${ticker} yet.`
        : `${ticker} hasn't filed enough annual cash flow data with the SEC to build a model. Recent listings need at least two annual reports, and some foreign companies don't file them in a form we can read.`,
    );
  }
  const latestYear = ex.history.at(-1)!.year;
  if (latestYear < new Date().getUTCFullYear() - 3) {
    throw new NotFoundError(
      `The most recent annual report from ${ticker} that we can read is from ${latestYear}, too old to value the company today. This usually means it now files under international accounting rules or stopped filing with the SEC.`,
    );
  }
  if (!market.price) throw new NotFoundError(`No current price found for ${ticker}.`);

  notes.push(...ex.notes);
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
