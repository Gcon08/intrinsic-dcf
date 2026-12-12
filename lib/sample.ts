import type { Fundamentals } from "./types";

/**
 * A bundled example so the app works before any API keys are set up.
 * Figures are Apple's reported fiscal 2020–2024 results (years ending in late
 * September), rounded to the nearest million. Price and beta are fixed
 * illustrative values, not live quotes.
 */
const M = 1e6;

export const SAMPLE: Fundamentals = {
  ticker: "AAPL",
  name: "Apple Inc.",
  exchange: "NASDAQ",
  currency: "USD",
  price: 230,
  priceAsOf: "sample",
  beta: 1.2,
  sharesOutstanding: 15_116 * M,
  sharesAsOf: "2024-10-18",
  totalDebt: 106_629 * M,
  cash: 65_171 * M,
  balanceSheetDate: "2024-09-28",
  riskFreeRate: null,
  riskFreeAsOf: null,
  source: "sample",
  notes: [
    "This is bundled sample data: Apple's fiscal 2020–2024 filings with a fixed $230 share price. Add your API keys to value any company live.",
  ],
  history: [
    { year: 2020, periodEnd: "2020-09-26", revenue: 274_515 * M, netIncome: 57_411 * M, operatingCashFlow: 80_674 * M, capex: 7_309 * M, interestExpense: 2_873 * M, incomeTaxExpense: 9_680 * M, pretaxIncome: 67_091 * M },
    { year: 2021, periodEnd: "2021-09-25", revenue: 365_817 * M, netIncome: 94_680 * M, operatingCashFlow: 104_038 * M, capex: 11_085 * M, interestExpense: 2_645 * M, incomeTaxExpense: 14_527 * M, pretaxIncome: 109_207 * M },
    { year: 2022, periodEnd: "2022-09-24", revenue: 394_328 * M, netIncome: 99_803 * M, operatingCashFlow: 122_151 * M, capex: 10_708 * M, interestExpense: 2_931 * M, incomeTaxExpense: 19_300 * M, pretaxIncome: 119_103 * M },
    { year: 2023, periodEnd: "2023-09-30", revenue: 383_285 * M, netIncome: 96_995 * M, operatingCashFlow: 110_543 * M, capex: 10_959 * M, interestExpense: 3_933 * M, incomeTaxExpense: 16_741 * M, pretaxIncome: 113_736 * M },
    { year: 2024, periodEnd: "2024-09-28", revenue: 391_035 * M, netIncome: 93_736 * M, operatingCashFlow: 118_254 * M, capex: 9_447 * M, interestExpense: null, incomeTaxExpense: 29_749 * M, pretaxIncome: 123_485 * M },
  ],
};
