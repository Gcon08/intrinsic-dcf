import type { Assumptions } from "./dcf";
import type { Fundamentals, YearRow } from "./types";

/** Fallbacks, used only when live data is missing. Kept in one place so they're easy to update. */
export const FALLBACK_RISK_FREE = 0.049; // 10-year Treasury, ~4.9% in mid-December 2026
export const DEFAULT_ERP = 0.045; // Long-run equity risk premium, in line with Damodaran's implied ERP
export const DEFAULT_TERMINAL_GROWTH = 0.025;
export const STATUTORY_TAX = 0.21;

export type HistoryRow = YearRow & {
  taxRate: number | null;
  /** Unlevered free cash flow: CFO + after-tax interest − capex. */
  fcf: number | null;
  fcfMargin: number | null;
};

export function effectiveTaxRate(row: YearRow): number | null {
  if (row.incomeTaxExpense == null || row.pretaxIncome == null || row.pretaxIncome <= 0) return null;
  return clamp(row.incomeTaxExpense / row.pretaxIncome, 0, 0.4);
}

/**
 * Operating cash flow is measured after the company has paid interest. A DCF
 * that discounts at WACC values the whole firm (debt and equity holders), so
 * we add the after-tax interest back to get "unlevered" free cash flow.
 */
export function unleveredFcf(row: YearRow, taxRate: number): number | null {
  if (row.operatingCashFlow == null || row.capex == null) return null;
  const interestAddBack = (row.interestExpense ?? 0) * (1 - taxRate);
  return row.operatingCashFlow + interestAddBack - row.capex;
}

export function buildHistory(f: Fundamentals): HistoryRow[] {
  const fallbackTax = medianTax(f.history) ?? STATUTORY_TAX;
  return f.history.map((row) => {
    const taxRate = effectiveTaxRate(row);
    const fcf = unleveredFcf(row, taxRate ?? fallbackTax);
    return {
      ...row,
      taxRate,
      fcf,
      fcfMargin: fcf != null && row.revenue ? fcf / row.revenue : null,
    };
  });
}

export function cagr(first: number, last: number, years: number): number | null {
  if (years <= 0 || first <= 0 || last <= 0) return null;
  return Math.pow(last / first, 1 / years) - 1;
}

export function revenueCagr(history: YearRow[]): number | null {
  const rows = history.filter((r) => r.revenue != null && r.revenue > 0);
  if (rows.length < 2) return null;
  const first = rows[0];
  const last = rows[rows.length - 1];
  return cagr(first.revenue!, last.revenue!, last.year - first.year);
}

export function fcfCagr(history: HistoryRow[]): number | null {
  const rows = history.filter((r) => r.fcf != null);
  if (rows.length < 2) return null;
  const first = rows[0];
  const last = rows[rows.length - 1];
  return cagr(first.fcf!, last.fcf!, last.year - first.year);
}

export type FcfBasis = "latest" | "average";

export function baseFcfFor(history: HistoryRow[], basis: FcfBasis): number | null {
  const withFcf = history.filter((r) => r.fcf != null);
  if (!withFcf.length) return null;
  if (basis === "latest") return withFcf[withFcf.length - 1].fcf;
  const lastThree = withFcf.slice(-3);
  return lastThree.reduce((s, r) => s + r.fcf!, 0) / lastThree.length;
}

export type DefaultSet = {
  assumptions: Assumptions;
  basis: FcfBasis;
  /** Where each default came from, shown in the margin notes. */
  provenance: {
    growth: string;
    beta: string;
    costOfDebt: string;
    taxRate: string;
    riskFree: string;
  };
};

export function deriveDefaults(f: Fundamentals, history: HistoryRow[]): DefaultSet {
  const revCagr = revenueCagr(f.history);
  // Start from revenue growth, which is far less noisy than FCF growth, and keep
  // it inside a range that a mature public company can plausibly sustain for five years.
  const revenueGrowth = revCagr == null ? 0.05 : clamp(revCagr, 0, 0.15);
  const revenueNote =
    revCagr == null
      ? "Not enough revenue history, so we start at 5%."
      : revCagr === revenueGrowth
        ? `Matches revenue growth over the last ${spanYears(f.history)} years.`
        : `Revenue grew ${pct(revCagr)} a year; we capped the starting point at ${pct(revenueGrowth)}.`;

  const latest = history[history.length - 1];
  const basis: FcfBasis = latest?.fcf != null && latest.fcf > 0 ? "latest" : "average";
  const startingFcf = baseFcfFor(history, basis) ?? 0;
  // Growing a negative cash flow only digs the hole deeper, so start such companies flat.
  const burning = startingFcf < 0;
  const growth = burning ? 0 : revenueGrowth;
  const growthNote = burning
    ? "Starting free cash flow is negative, so we hold it flat rather than grow the loss."
    : revenueNote;
  const taxRate = medianTax(f.history) ?? STATUTORY_TAX;
  const taxNote =
    medianTax(f.history) == null
      ? "Couldn't measure it from filings, so we use the 21% federal rate."
      : "Median effective rate paid over the years shown.";

  let costOfDebt: number;
  let debtNote: string;
  const interest = [...f.history].reverse().find((r) => r.interestExpense != null)?.interestExpense;
  if (interest != null && f.totalDebt > 0) {
    costOfDebt = clamp(interest / f.totalDebt, 0.02, 0.12);
    debtNote = "Latest interest expense divided by total debt.";
  } else {
    costOfDebt = (f.riskFreeRate ?? FALLBACK_RISK_FREE) + 0.015;
    debtNote = "No interest expense reported, so Treasury yield + 1.5%.";
  }

  const beta = f.beta ?? 1;
  const riskFree = f.riskFreeRate ?? FALLBACK_RISK_FREE;

  return {
    basis,
    assumptions: {
      baseFcf: startingFcf,
      growth: round(growth),
      terminalGrowth: DEFAULT_TERMINAL_GROWTH,
      riskFree: round(riskFree),
      equityRiskPremium: DEFAULT_ERP,
      beta: round(beta, 2),
      costOfDebt: round(costOfDebt),
      taxRate: round(taxRate),
    },
    provenance: {
      growth: growthNote,
      beta: f.beta == null ? "No beta available, so we assume market risk (1.0)." : "Five-year beta versus the market.",
      costOfDebt: debtNote,
      taxRate: taxNote,
      riskFree: f.riskFreeAsOf
        ? `10-year Treasury yield on ${f.riskFreeAsOf}.`
        : "10-year Treasury yield, mid-December 2026 (couldn't fetch today's).",
    },
  };
}

function medianTax(history: YearRow[]): number | null {
  const rates = history.map(effectiveTaxRate).filter((x): x is number => x != null).sort((a, b) => a - b);
  if (!rates.length) return null;
  const mid = Math.floor(rates.length / 2);
  return rates.length % 2 ? rates[mid] : (rates[mid - 1] + rates[mid]) / 2;
}

function spanYears(history: YearRow[]) {
  const rows = history.filter((r) => r.revenue != null);
  return rows.length ? rows[rows.length - 1].year - rows[0].year : 0;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const round = (x: number, dp = 4) => Math.round(x * 10 ** dp) / 10 ** dp;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
