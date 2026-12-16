/**
 * Fundamentals from SEC EDGAR's XBRL "company facts" API.
 *
 * Every US-listed company files its 10-K with machine-readable tags. The SEC
 * publishes all of them, free and without an API key, at
 *   https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json
 * The catch is that companies don't all use the same tag for the same line
 * item, and they switch tags over the years. So for each line item we list the
 * common tags in priority order and merge them year by year.
 */
import type { SearchHit, YearRow } from "./types";
import { makeThrottle } from "./ratelimit";

type Fact = {
  start?: string;
  end: string;
  val: number;
  accn: string;
  fy?: number;
  fp?: string;
  form: string;
  filed: string;
  frame?: string;
};

export type CompanyFacts = {
  cik: number | string; // the SEC sends a number today, but be lenient
  entityName: string;
  facts: Record<string, Record<string, { units: Record<string, Fact[]> }>>;
};

export const TAGS = {
  // Revenue tags are compared, not ranked: REITs and utilities tag only part of their
  // revenue as "from contracts with customers", so the largest total-revenue tag wins.
  revenue: [
    "Revenues",
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "SalesRevenueNet",
    "SalesRevenueGoodsNet",
    "RegulatedAndUnregulatedOperatingRevenue",
  ],
  // Gross of excise taxes, so only used when none of the above is tagged.
  revenueFallback: ["RevenueFromContractWithCustomerIncludingAssessedTax"],
  netIncome: ["NetIncomeLoss", "ProfitLoss", "NetIncomeLossAvailableToCommonStockholdersBasic"],
  operatingCashFlow: [
    "NetCashProvidedByUsedInOperatingActivities",
    "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
  ],
  capex: [
    "PaymentsToAcquirePropertyPlantAndEquipment",
    "PaymentsToAcquireProductiveAssets",
    "PaymentsForCapitalImprovements",
    "PaymentsToAcquireOtherPropertyPlantAndEquipment",
    "PaymentsToAcquireOtherProductiveAssets",
  ],
  interestExpense: [
    "InterestExpense",
    "InterestExpenseNonoperating",
    "InterestExpenseDebt",
    "InterestAndDebtExpense",
    "InterestPaidNet",
    "InterestPaid",
  ],
  incomeTaxExpense: ["IncomeTaxExpenseBenefit"],
  pretaxIncome: [
    "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
    "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
    "IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic",
  ],
  cash: [
    "CashAndCashEquivalentsAtCarryingValue",
    "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
    "CashAndDueFromBanks",
  ],
  shortTermInvestments: [
    "MarketableSecuritiesCurrent",
    "ShortTermInvestments",
    "AvailableForSaleSecuritiesDebtSecuritiesCurrent",
  ],
  longTermDebtTotal: [
    "LongTermDebt",
    "LongTermDebtAndCapitalLeaseObligations",
    "DebtLongtermAndShorttermCombinedAmount",
    "NotesPayable",
    "LongTermNotesPayable",
    "SeniorNotes",
    "ConvertibleNotesPayable",
    "ConvertibleLongTermNotesPayable",
    "UnsecuredDebt",
  ],
  longTermDebtNoncurrent: [
    "LongTermDebtNoncurrent",
    "LongTermDebtAndCapitalLeaseObligationsNoncurrent",
    "ConvertibleDebtNoncurrent",
    "ConvertibleNotesPayableNoncurrent",
    "LongTermNotesPayableNoncurrent",
    "SeniorLongTermNotes",
    "UnsecuredLongTermDebt",
    "OtherLongTermDebtNoncurrent",
  ],
  longTermDebtCurrent: [
    "LongTermDebtCurrent",
    "LongTermDebtAndCapitalLeaseObligationsCurrent",
    "ConvertibleDebtCurrent",
    "ConvertibleNotesPayableCurrent",
  ],
  shortTermDebt: ["CommercialPaper", "ShortTermBorrowings"],
  /** All debt due within a year: short-term borrowings plus the current part of long-term debt. */
  debtCurrent: ["DebtCurrent"],
} as const;

const ANNUAL_FORMS = new Set(["10-K", "10-K/A", "10-KT", "20-F", "40-F"]);

function usd(facts: CompanyFacts, tag: string): Fact[] {
  return facts.facts["us-gaap"]?.[tag]?.units?.USD ?? [];
}

function days(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

/**
 * Full-year values for one tag, keyed by period end date. A 10-K repeats the
 * prior two years for comparison, so the same period shows up in several
 * filings; we keep the most recently filed number (it reflects restatements).
 */
export function annualSeries(facts: CompanyFacts, tag: string): Map<string, number> {
  const best = new Map<string, Fact>();
  for (const f of usd(facts, tag)) {
    if (!ANNUAL_FORMS.has(f.form) || !f.start) continue;
    const d = days(f.start, f.end);
    if (d < 350 || d > 380) continue; // full fiscal years only (52/53-week years included)
    const prev = best.get(f.end);
    if (!prev || f.filed > prev.filed) best.set(f.end, f);
  }
  return new Map([...best].map(([end, f]) => [end, f.val]));
}

/** Merge several tags: for each period, take the first tag in priority order that has it. */
export function mergedAnnual(facts: CompanyFacts, tags: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const tag of tags) {
    for (const [end, val] of annualSeries(facts, tag)) {
      if (!out.has(end)) out.set(end, val);
    }
  }
  return out;
}

/** Point-in-time (balance sheet) values keyed by date. Tags merge in priority order; latest filing wins within a tag. */
export function instantSeries(facts: CompanyFacts, tags: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const tag of tags) {
    const best = new Map<string, Fact>();
    for (const f of usd(facts, tag)) {
      if (f.start) continue;
      if (!/^(10-K|10-Q|20-F|40-F)/.test(f.form)) continue;
      const prev = best.get(f.end);
      if (!prev || f.filed > prev.filed) best.set(f.end, f);
    }
    for (const [end, f] of best) if (!out.has(end)) out.set(end, f.val);
  }
  return out;
}

/**
 * The value at `date`, or failing that the most recent value in the year
 * before it. Many companies tag debt only in their annual 10-K, so a strict
 * same-date match would silently treat their debt as zero after each 10-Q.
 */
function latestOn(series: Map<string, number>, date: string, windowDays = 370): { val: number; date: string } | null {
  let best: string | null = null;
  for (const d of series.keys()) {
    if (d > date) continue;
    if ((Date.parse(date) - Date.parse(d)) / 86_400_000 > windowDays) continue;
    if (!best || d > best) best = d;
  }
  return best ? { val: series.get(best)!, date: best } : null;
}

export type EdgarExtract = {
  name: string;
  history: YearRow[];
  cash: number;
  totalDebt: number;
  balanceSheetDate: string | null;
  sharesOutstanding: number | null;
  sharesAsOf: string | null;
  notes: string[];
};

/** For each period, the largest value any of the tags reports. */
export function maxAnnual(facts: CompanyFacts, tags: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const tag of tags) {
    for (const [end, val] of annualSeries(facts, tag)) {
      if (!out.has(end) || val > out.get(end)!) out.set(end, val);
    }
  }
  return out;
}

/**
 * The fiscal year a period belongs to. Companies on 52/53-week calendars sometimes
 * end their year on January 1st or 2nd (Johnson & Johnson's 2022 ended 2023-01-01),
 * so a week of slack keeps those years from colliding with the next one.
 */
export function fiscalYear(periodEnd: string): number {
  return new Date(Date.parse(periodEnd) - 7 * 86_400_000).getUTCFullYear();
}

export function extract(facts: CompanyFacts, maxYears = 5): EdgarExtract {
  const notes: string[] = [];
  const revenue = maxAnnual(facts, TAGS.revenue);
  for (const [end, val] of mergedAnnual(facts, TAGS.revenueFallback)) if (!revenue.has(end)) revenue.set(end, val);
  const series = {
    revenue,
    netIncome: mergedAnnual(facts, TAGS.netIncome),
    operatingCashFlow: mergedAnnual(facts, TAGS.operatingCashFlow),
    capex: mergedAnnual(facts, TAGS.capex),
    interestExpense: mergedAnnual(facts, TAGS.interestExpense),
    incomeTaxExpense: mergedAnnual(facts, TAGS.incomeTaxExpense),
    pretaxIncome: mergedAnnual(facts, TAGS.pretaxIncome),
  };

  // Anchor the years on operating cash flow: without it there's no DCF.
  const ends = [...series.operatingCashFlow.keys()].sort().slice(-maxYears);
  const history: YearRow[] = ends.map((end) => ({
    year: fiscalYear(end),
    periodEnd: end,
    revenue: series.revenue.get(end) ?? null,
    netIncome: series.netIncome.get(end) ?? null,
    operatingCashFlow: series.operatingCashFlow.get(end) ?? null,
    capex: series.capex.get(end) ?? (series.operatingCashFlow.has(end) ? 0 : null),
    interestExpense: series.interestExpense.get(end) ?? null,
    incomeTaxExpense: series.incomeTaxExpense.get(end) ?? null,
    pretaxIncome: series.pretaxIncome.get(end) ?? null,
  }));
  if (history.some((r) => !series.capex.has(r.periodEnd))) {
    notes.push("Capital spending wasn't tagged in some years, so it's treated as zero there.");
  }

  // Balance sheet: use the most recent date the company reported cash.
  const cashSeries = instantSeries(facts, TAGS.cash);
  const balanceSheetDate = [...cashSeries.keys()].sort().at(-1) ?? null;
  let cash = 0;
  let totalDebt = 0;
  if (balanceSheetDate) {
    cash =
      (latestOn(cashSeries, balanceSheetDate, 0)?.val ?? 0) +
      (latestOn(instantSeries(facts, TAGS.shortTermInvestments), balanceSheetDate, 0)?.val ?? 0);

    const debt = debtAt(facts, balanceSheetDate);
    totalDebt = debt.total;
    const recentInterest = history.at(-1)?.interestExpense ?? 0;
    if (!debt.date) {
      notes.push(
        recentInterest > 0
          ? "The filings don't tag debt in a standard way, so debt is treated as zero even though the company pays interest. Check its balance sheet: if it carries debt, the value per share here is too high."
          : "No debt was tagged in the last year of filings; treated as zero.",
      );
    } else if (debt.date !== balanceSheetDate) {
      notes.push(`Debt is from the ${debt.date} balance sheet, the latest that broke it out.`);
    }
  }

  // Shares: the cover page of each filing states shares outstanding, sometimes one line per share class.
  const { shares, asOf } = sharesOutstanding(facts, balanceSheetDate);

  return {
    name: facts.entityName,
    history,
    cash,
    totalDebt,
    balanceSheetDate,
    sharesOutstanding: shares,
    sharesAsOf: asOf,
    notes,
  };
}

/**
 * Debt at a balance sheet date. Companies present debt in several ways (one total,
 * current + noncurrent, convertible notes, "notes payable"), so we build each
 * presentation and keep the largest. Each candidate is a subset of the true total,
 * so the largest one is the closest without double counting.
 */
export function debtAt(facts: CompanyFacts, balanceSheetDate: string): { total: number; date: string | null } {
  // The most recent value across a family of tags; if several report that date, the largest.
  const family = (tags: readonly string[], windowDays = 370) => {
    let best: { val: number; date: string } | null = null;
    for (const tag of tags) {
      const hit = latestOn(instantSeries(facts, [tag]), balanceSheetDate, windowDays);
      if (!hit) continue;
      if (!best || hit.date > best.date || (hit.date === best.date && hit.val > best.val)) best = hit;
    }
    return best;
  };
  const shortTerm = TAGS.shortTermDebt
    .map((t) => latestOn(instantSeries(facts, [t]), balanceSheetDate, 0)?.val ?? 0)
    .reduce((a, b) => a + b, 0);
  const total = family(TAGS.longTermDebtTotal);
  const non = family(TAGS.longTermDebtNoncurrent);
  const cur = family(TAGS.longTermDebtCurrent);
  const allCurrent = family(TAGS.debtCurrent);
  const sameDate = (a: { date: string } | null, b: { date: string } | null) => !a || !b || a.date === b.date;

  const candidates: { total: number; date: string }[] = [];
  if (total) candidates.push({ total: total.val + shortTerm, date: total.date });
  if (non || cur) {
    // Current and noncurrent parts only add up if they come from the same balance sheet.
    const date = [non?.date, cur?.date].filter(Boolean).sort().at(-1)!;
    const part = (x: typeof non) => (x && x.date === date ? x.val : 0);
    candidates.push({ total: part(non) + part(cur) + shortTerm, date });
  }
  if (allCurrent && sameDate(allCurrent, non)) {
    candidates.push({ total: allCurrent.val + (non?.val ?? 0), date: non?.date ?? allCurrent.date });
  }
  if (!candidates.length) return { total: shortTerm, date: shortTerm > 0 ? balanceSheetDate : null };
  // Prefer the most recent balance sheet. Fall back to an older, larger figure only when the
  // recent one is so much smaller that it's probably a partial tag (e.g. convertible notes only).
  const largest = (xs: typeof candidates) => xs.reduce((a, b) => (b.total > a.total ? b : a));
  const newestDate = candidates.map((c) => c.date).sort().at(-1)!;
  const newest = largest(candidates.filter((c) => c.date === newestDate));
  const overall = largest(candidates);
  return newest.total >= 0.6 * overall.total ? newest : overall;
}

export function sharesOutstanding(
  facts: CompanyFacts,
  asOfDate: string | null = null,
): { shares: number | null; asOf: string | null } {
  const all = facts.facts["dei"]?.["EntityCommonStockSharesOutstanding"]?.units?.shares ?? [];
  // Companies with several share classes report them by class, which the SEC's
  // company-facts file leaves out; what remains can be a stale count from years ago.
  const cutoff = asOfDate ? Date.parse(asOfDate) - 450 * 86_400_000 : -Infinity;
  const entries = all.filter((e) => Date.parse(e.end) >= cutoff && e.val > 0);
  if (!entries.length) return { shares: null, asOf: null };
  const latestFiled = entries.reduce((m, e) => (e.filed > m ? e.filed : m), "");
  const fromLatest = entries.filter((e) => e.filed === latestFiled);
  const latestEnd = fromLatest.reduce((m, e) => (e.end > m ? e.end : m), "");
  const total = fromLatest.filter((e) => e.end === latestEnd).reduce((s, e) => s + e.val, 0);
  return { shares: total || null, asOf: latestEnd || null };
}

// ---------- Network ----------

function userAgent() {
  const ua = process.env.SEC_USER_AGENT;
  if (!ua) throw new ConfigError("SEC_USER_AGENT is not set. See .env.example.");
  return ua;
}

export class ConfigError extends Error {}
export class NotFoundError extends Error {}
/** A failure upstream whose message is written for visitors and safe to show them. */
export class UpstreamError extends Error {}

// SEC fair-access policy: no more than 10 requests a second. Stay well under it.
const secThrottle = makeThrottle(5);

/** GET from the SEC, retrying once on rate limiting or a server hiccup. */
async function secFetch(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    await secThrottle();
    const res = await fetch(url, {
      headers: { "User-Agent": userAgent() },
      cache: "no-store", // company facts files can be 10MB+, too big for Next's data cache
      signal: AbortSignal.timeout(15_000),
    });
    if ((res.status === 429 || res.status >= 500) && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1200));
      continue;
    }
    if (res.status === 429) throw new UpstreamError("The SEC is limiting requests right now. Wait a minute and try again.");
    return res;
  }
}

type TickerEntry = { cik_str: number; ticker: string; title: string };
let tickerCache: { at: number; list: TickerEntry[] } | null = null;

export async function tickerList(): Promise<TickerEntry[]> {
  if (tickerCache && Date.now() - tickerCache.at < 24 * 3600_000) return tickerCache.list;
  const res = await secFetch("https://www.sec.gov/files/company_tickers.json");
  if (!res.ok) throw new Error(`SEC ticker list returned ${res.status}`);
  const json = (await res.json()) as Record<string, TickerEntry>;
  const list = Object.values(json);
  tickerCache = { at: Date.now(), list };
  return list;
}

export async function searchTickers(q: string, limit = 8): Promise<SearchHit[]> {
  const query = secSymbol(q);
  if (!query) return [];
  const list = await tickerList();
  const exact: SearchHit[] = [];
  const prefix: { hit: SearchHit; rank: number }[] = [];
  const name: SearchHit[] = [];
  // The SEC's list is ordered roughly by company size, so list position is a good tie-breaker.
  list.forEach((e, i) => {
    const hit = { ticker: e.ticker, name: titleCase(e.title) };
    if (e.ticker === query) exact.push(hit);
    else if (e.ticker.startsWith(query)) {
      // "BRK" should offer BRK-B and BRK-A before BRKR: share classes of the exact symbol first.
      const sameBase = e.ticker.split("-")[0] === query;
      prefix.push({ hit, rank: (sameBase ? 0 : 1e6) + i });
    } else if (query.length > 2 && e.title.toUpperCase().includes(q.trim().toUpperCase())) name.push(hit);
  });
  prefix.sort((a, b) => a.rank - b.rank);
  return [...exact, ...prefix.map((p) => p.hit), ...name].slice(0, limit);
}

const factsCache = new Map<number, { at: number; facts: CompanyFacts }>();

/** SEC writes share classes with a dash (BRK-B); people type BRK.B, BRK/B or BRK B. */
export const secSymbol = (t: string) => t.trim().toUpperCase().replace(/[./ ]/g, "-");

/** Throws NotFoundError unless the symbol is on the SEC's list of filers. */
export async function findFiler(ticker: string): Promise<TickerEntry> {
  const list = await tickerList();
  const entry = list.find((e) => e.ticker === secSymbol(ticker));
  if (!entry) {
    // "BRK" alone isn't a listed symbol, but BRK-A and BRK-B are.
    const classes = list.filter((e) => e.ticker.split("-")[0] === secSymbol(ticker)).map((e) => e.ticker.replace(/-/g, "."));
    throw new NotFoundError(
      classes.length
        ? `${ticker.toUpperCase()} trades as separate share classes. Try ${classes.slice(0, 3).join(" or ")}.`
        : `No SEC filer found for ${ticker.toUpperCase()}. Check the symbol, or search by company name.`,
    );
  }
  return entry;
}

export async function companyFactsFor(ticker: string): Promise<CompanyFacts> {
  const entry = await findFiler(ticker);
  const cached = factsCache.get(entry.cik_str);
  if (cached && Date.now() - cached.at < 6 * 3600_000) return cached.facts;
  const facts = await factsByCik(entry.cik_str);
  if (!facts) throw new NotFoundError(`${ticker.toUpperCase()} has no XBRL financial data at the SEC.`);
  // Each parsed file can be tens of MB; keep the cache small so one instance can't run out of memory.
  if (factsCache.size > 20) factsCache.clear();
  factsCache.set(entry.cik_str, { at: Date.now(), facts });
  return facts;
}

async function factsByCik(cik: number): Promise<CompanyFacts | null> {
  const res = await secFetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, "0")}.json`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`SEC company facts returned ${res.status}`);
  return (await res.json()) as CompanyFacts;
}

/** "Exxon Mobil Corp" and "ExxonMobil Holdings Corporation" both become "EXXONMOBIL". */
export function coreName(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\b(THE|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|HOLDINGS?|GROUP|LTD|LLC|PLC|NEW|DE)\b/g, " ")
    .replace(/\s+/g, "");
}

/**
 * Filers whose accession numbers appear in these facts other than the company itself.
 * When a company reorganizes under a new holding company (ExxonMobil did in 2026) the
 * new registrant starts with no annual history, but its first filings are made under the
 * old company's CIK, which shows up here.
 */
export function otherFilerCiks(facts: CompanyFacts): number[] {
  const counts = new Map<number, number>();
  for (const tags of Object.values(facts.facts)) {
    for (const t of Object.values(tags)) {
      for (const arr of Object.values(t.units)) {
        for (const f of arr) {
          const cik = Number(f.accn.slice(0, 10));
          if (cik && cik !== Number(facts.cik)) counts.set(cik, (counts.get(cik) ?? 0) + 1);
        }
      }
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([cik]) => cik);
}

/** Facts of the company this one succeeded, if we can find it with confidence. */
export async function predecessorFacts(facts: CompanyFacts): Promise<CompanyFacts | null> {
  const ours = coreName(facts.entityName);
  for (const cik of otherFilerCiks(facts).slice(0, 2)) {
    const prior = await factsByCik(cik).catch(() => null);
    if (!prior) continue; // filing agents have no financial data of their own
    const theirs = coreName(prior.entityName);
    if (ours.length >= 4 && theirs.length >= 4 && (ours.startsWith(theirs) || theirs.startsWith(ours))) return prior;
  }
  return null;
}

/** Combine two companies' facts; the newest filing still wins wherever periods overlap. */
export function mergeFacts(older: CompanyFacts, newer: CompanyFacts): CompanyFacts {
  const out: CompanyFacts = { cik: newer.cik, entityName: newer.entityName, facts: {} };
  for (const src of [older, newer]) {
    for (const [tax, tags] of Object.entries(src.facts)) {
      const dstTax = (out.facts[tax] ??= {});
      for (const [tag, def] of Object.entries(tags)) {
        const dstTag = (dstTax[tag] ??= { units: {} });
        for (const [unit, arr] of Object.entries(def.units)) {
          dstTag.units[unit] = [...(dstTag.units[unit] ?? []), ...arr];
        }
      }
    }
  }
  return out;
}

/** Banks fund themselves with deposits, which a free-cash-flow model can't separate from operations. */
export function isBank(facts: CompanyFacts): boolean {
  const cutoff = new Date(Date.now() - 2 * 365 * 86_400_000).toISOString().slice(0, 10);
  return usd(facts, "Deposits").some((f) => !f.start && f.end >= cutoff && f.val > 0);
}

export function filesUnderIfrs(facts: CompanyFacts): boolean {
  return Boolean(facts.facts["ifrs-full"]);
}

function titleCase(s: string) {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Ii|Iii|Iv)\b/g, (m) => m.toUpperCase());
}
