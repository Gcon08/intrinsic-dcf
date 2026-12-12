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
  cik: number;
  entityName: string;
  facts: Record<string, Record<string, { units: Record<string, Fact[]> }>>;
};

export const TAGS = {
  revenue: [
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "Revenues",
    "SalesRevenueNet",
    "RevenueFromContractWithCustomerIncludingAssessedTax",
    "SalesRevenueGoodsNet",
  ],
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
  longTermDebtTotal: ["LongTermDebt", "LongTermDebtAndCapitalLeaseObligations", "DebtLongtermAndShorttermCombinedAmount"],
  longTermDebtNoncurrent: ["LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligationsNoncurrent"],
  longTermDebtCurrent: ["LongTermDebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent"],
  shortTermDebt: ["CommercialPaper", "ShortTermBorrowings"],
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

export function extract(facts: CompanyFacts, maxYears = 5): EdgarExtract {
  const notes: string[] = [];
  const series = {
    revenue: mergedAnnual(facts, TAGS.revenue),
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
    year: Number(end.slice(0, 4)),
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

    const ltTotal = latestOn(instantSeries(facts, TAGS.longTermDebtTotal), balanceSheetDate);
    const ltNon = latestOn(instantSeries(facts, TAGS.longTermDebtNoncurrent), balanceSheetDate);
    const ltCur = latestOn(instantSeries(facts, TAGS.longTermDebtCurrent), balanceSheetDate);
    const splitDate = [ltNon?.date, ltCur?.date].filter(Boolean).sort().at(-1) ?? null;
    // Use whichever presentation of long-term debt was reported most recently.
    const useSplit = splitDate != null && (!ltTotal || splitDate > ltTotal.date);
    const longTerm = useSplit
      ? (ltNon && ltNon.date === splitDate ? ltNon.val : 0) + (ltCur && ltCur.date === splitDate ? ltCur.val : 0)
      : (ltTotal?.val ?? 0);
    const longTermDate = useSplit ? splitDate : (ltTotal?.date ?? null);
    const st = (["CommercialPaper", "ShortTermBorrowings"] as const)
      .map((t) => latestOn(instantSeries(facts, [t]), balanceSheetDate, 0)?.val ?? 0)
      .reduce((a, b) => a + b, 0);
    totalDebt = longTerm + st;
    if (!longTermDate) {
      notes.push("No long-term debt was tagged in the last year of filings; treated as zero.");
    } else if (longTermDate !== balanceSheetDate) {
      notes.push(`Long-term debt is from the ${longTermDate} balance sheet, the latest that broke it out.`);
    }
  }

  // Shares: the cover page of each filing states shares outstanding, sometimes one line per share class.
  const { shares, asOf } = sharesOutstanding(facts);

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

export function sharesOutstanding(facts: CompanyFacts): { shares: number | null; asOf: string | null } {
  const entries = facts.facts["dei"]?.["EntityCommonStockSharesOutstanding"]?.units?.shares ?? [];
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

type TickerEntry = { cik_str: number; ticker: string; title: string };
let tickerCache: { at: number; list: TickerEntry[] } | null = null;

export async function tickerList(): Promise<TickerEntry[]> {
  if (tickerCache && Date.now() - tickerCache.at < 24 * 3600_000) return tickerCache.list;
  const res = await fetch("https://www.sec.gov/files/company_tickers.json", {
    headers: { "User-Agent": userAgent() },
    cache: "no-store",
  });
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
  const prefix: SearchHit[] = [];
  const name: SearchHit[] = [];
  for (const e of list) {
    const hit = { ticker: e.ticker, name: titleCase(e.title) };
    if (e.ticker === query) exact.push(hit);
    else if (e.ticker.startsWith(query)) prefix.push(hit);
    else if (query.length > 2 && e.title.toUpperCase().includes(q.trim().toUpperCase())) name.push(hit);
  }
  prefix.sort((a, b) => a.ticker.length - b.ticker.length);
  return [...exact, ...prefix, ...name].slice(0, limit);
}

const factsCache = new Map<number, { at: number; facts: CompanyFacts }>();

/** SEC writes share classes with a dash (BRK-B); people type BRK.B, BRK/B or BRK B. */
export const secSymbol = (t: string) => t.trim().toUpperCase().replace(/[./ ]/g, "-");

export async function companyFactsFor(ticker: string): Promise<CompanyFacts> {
  const list = await tickerList();
  const entry = list.find((e) => e.ticker === secSymbol(ticker));
  if (!entry) throw new NotFoundError(`No SEC filer found for ${ticker.toUpperCase()}.`);
  const cached = factsCache.get(entry.cik_str);
  if (cached && Date.now() - cached.at < 6 * 3600_000) return cached.facts;
  const cik = String(entry.cik_str).padStart(10, "0");
  const res = await fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, {
    headers: { "User-Agent": userAgent() },
    cache: "no-store", // these files can be 10MB+, too big for Next's data cache
  });
  if (res.status === 404) throw new NotFoundError(`${ticker.toUpperCase()} has no XBRL financial data at the SEC.`);
  if (!res.ok) throw new Error(`SEC company facts returned ${res.status}`);
  const facts = (await res.json()) as CompanyFacts;
  if (factsCache.size > 50) factsCache.clear();
  factsCache.set(entry.cik_str, { at: Date.now(), facts });
  return facts;
}

function titleCase(s: string) {
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Ii|Iii|Iv)\b/g, (m) => m.toUpperCase());
}
