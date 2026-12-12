/** One fiscal year of the figures a DCF needs. All money values are in dollars. */
export type YearRow = {
  /** Calendar year in which the fiscal year ended (Apple's Sept-2024 year is 2024). */
  year: number;
  periodEnd: string;
  revenue: number | null;
  netIncome: number | null;
  operatingCashFlow: number | null;
  /** Positive number: cash spent on property, plant and equipment. */
  capex: number | null;
  interestExpense: number | null;
  incomeTaxExpense: number | null;
  pretaxIncome: number | null;
};

export type Fundamentals = {
  ticker: string;
  name: string;
  exchange: string | null;
  currency: "USD";
  price: number;
  priceAsOf: string;
  beta: number | null;
  sharesOutstanding: number;
  sharesAsOf: string | null;
  totalDebt: number;
  cash: number;
  balanceSheetDate: string | null;
  /** Oldest first. */
  history: YearRow[];
  /** 10-year Treasury yield as a decimal, if we could fetch it. */
  riskFreeRate: number | null;
  riskFreeAsOf: string | null;
  source: "live" | "sample";
  notes: string[];
};

export type SearchHit = { ticker: string; name: string };
