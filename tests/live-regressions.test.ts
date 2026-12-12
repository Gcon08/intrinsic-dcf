// Cases found by running the extractor against real SEC filings for ~90 companies (Dec 2026).
// Each fixture is a trimmed-down copy of the shape the real filing had.
import { describe, expect, it } from "vitest";
import {
  coreName,
  debtAt,
  extract,
  fiscalYear,
  isBank,
  mergeFacts,
  otherFilerCiks,
  sharesOutstanding,
  type CompanyFacts,
} from "@/lib/edgar";
import { deriveDefaults, buildHistory } from "@/lib/defaults";
import { runDcf, sensitivity } from "@/lib/dcf";
import { explain } from "@/lib/narrative";
import type { Fundamentals } from "@/lib/types";

const fy = (start: string, end: string, val: number, filed: string, form = "10-K", accn = filed) => ({ start, end, val, filed, form, accn });
const inst = (end: string, val: number, filed: string, form = "10-Q", accn = filed) => ({ end, val, filed, form, accn });
const company = (gaap: Record<string, unknown[]>, extra: Partial<CompanyFacts> = {}): CompanyFacts => ({
  cik: 1,
  entityName: "Example Corp",
  facts: { "us-gaap": Object.fromEntries(Object.entries(gaap).map(([k, v]) => [k, { units: { USD: v } }])) } as never,
  ...extra,
});

describe("fiscal year labels", () => {
  it("doesn't give a 52/53-week year ending January 1st the next year's label (J&J)", () => {
    expect(fiscalYear("2023-01-01")).toBe(2022);
    expect(fiscalYear("2023-12-31")).toBe(2023);
    // Retailers whose year ends in late January keep the calendar year they name it by.
    expect(fiscalYear("2026-01-31")).toBe(2026);
  });

  it("never produces two rows with the same year", () => {
    const f = company({
      NetCashProvidedByUsedInOperatingActivities: [
        fy("2022-01-03", "2023-01-01", 10, "2023-02-15"),
        fy("2023-01-02", "2023-12-31", 11, "2024-02-15"),
      ],
    });
    expect(extract(f).history.map((r) => r.year)).toEqual([2022, 2023]);
  });
});

describe("revenue", () => {
  it("uses total revenues when contract revenue is only part of it (REITs: American Tower)", () => {
    const f = company({
      NetCashProvidedByUsedInOperatingActivities: [fy("2025-01-01", "2025-12-31", 5.5, "2026-02-20")],
      RevenueFromContractWithCustomerExcludingAssessedTax: [fy("2025-01-01", "2025-12-31", 0.94, "2026-02-20")],
      Revenues: [fy("2025-01-01", "2025-12-31", 10.64, "2026-02-20")],
    });
    expect(extract(f).history[0].revenue).toBe(10.64);
  });

  it("only falls back to revenue including excise taxes when nothing else is tagged", () => {
    const f = company({
      NetCashProvidedByUsedInOperatingActivities: [fy("2025-01-01", "2025-12-31", 1, "2026-02-20")],
      RevenueFromContractWithCustomerIncludingAssessedTax: [fy("2025-01-01", "2025-12-31", 4.2, "2026-02-20")],
      RevenueFromContractWithCustomerExcludingAssessedTax: [fy("2025-01-01", "2025-12-31", 3.9, "2026-02-20")],
    });
    expect(extract(f).history[0].revenue).toBe(3.9);
  });
});

describe("debt", () => {
  const bs = "2026-09-30";

  it("finds notes payable when 'LongTermDebt' covers only a term loan (Realty Income)", () => {
    const f = company({ LongTermDebt: [inst(bs, 1.5, "2026-11-01")], NotesPayable: [inst(bs, 26.45, "2026-11-01")] });
    expect(debtAt(f, bs).total).toBe(26.45);
  });

  it("counts convertible notes (Snowflake, Unity)", () => {
    const f = company({ ConvertibleDebtNoncurrent: [inst(bs, 1.68, "2026-11-01")], ConvertibleDebtCurrent: [inst(bs, 0.56, "2026-11-01")] });
    expect(debtAt(f, bs).total).toBeCloseTo(2.24);
  });

  it("uses 'debt due within one year' alongside noncurrent debt without double counting (P&G)", () => {
    const f = company({
      DebtCurrent: [inst(bs, 17.03, "2026-11-01")],
      LongTermDebtNoncurrent: [inst(bs, 21.9, "2026-11-01")],
      LongTermDebtCurrent: [inst("2026-06-30", 6.46, "2026-08-01", "10-K")],
      CommercialPaper: [inst("2026-06-30", 4.84, "2026-08-01", "10-K")],
    });
    expect(debtAt(f, bs)).toEqual({ total: 17.03 + 21.9, date: bs });
  });

  it("prefers this quarter's balance sheet over a larger year-end figure (J&J)", () => {
    const f = company({
      LongTermDebt: [inst("2025-12-28", 41.44, "2026-02-10", "10-K")],
      LongTermDebtNoncurrent: [inst("2026-09-27", 35.8, "2026-10-25")],
      ShortTermBorrowings: [inst("2026-09-27", 8.85, "2026-10-25")],
    });
    expect(debtAt(f, "2026-09-27")).toEqual({ total: 35.8 + 8.85, date: "2026-09-27" });
  });

  it("warns when a company pays interest but tags no debt (Ford, GM, Berkshire use custom tags)", () => {
    const f = company({
      NetCashProvidedByUsedInOperatingActivities: [fy("2025-01-01", "2025-12-31", 21, "2026-02-05")],
      InterestExpense: [fy("2025-01-01", "2025-12-31", 1.2, "2026-02-05")],
      CashAndCashEquivalentsAtCarryingValue: [inst(bs, 34, "2026-10-25")],
    });
    const ex = extract(f);
    expect(ex.totalDebt).toBe(0);
    expect(ex.notes.join(" ")).toMatch(/pays interest/);
  });
});

describe("shares outstanding", () => {
  it("ignores a cover-page count from years ago (Ford, Berkshire report by class now)", () => {
    const f = {
      cik: 1,
      entityName: "Ford",
      facts: { dei: { EntityCommonStockSharesOutstanding: { units: { shares: [inst("2011-04-28", 3.7e9, "2011-05-10")] } } } },
    } as unknown as CompanyFacts;
    expect(sharesOutstanding(f, "2026-09-30")).toEqual({ shares: null, asOf: null });
  });
});

describe("banks", () => {
  it("are recognised by their deposits", () => {
    const recent = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
    expect(isBank(company({ Deposits: [inst(recent, 2e12, recent)] }))).toBe(true);
    expect(isBank(company({ Deposits: [inst("2015-12-31", 1e9, "2016-02-01")] }))).toBe(false);
    expect(isBank(company({}))).toBe(false);
  });
});

describe("successor companies (ExxonMobil's 2026 holding-company reorganization)", () => {
  const newCo = company(
    { NetCashProvidedByUsedInOperatingActivities: [fy("2026-01-01", "2026-09-30", 58, "2026-11-02", "10-Q", "0002115436-26-000020"), fy("2026-01-01", "2026-06-30", 32, "2026-08-03", "10-Q", "0000034088-26-000093")] },
    { cik: 2115436, entityName: "ExxonMobil Holdings Corporation" },
  );
  const oldCo = company(
    {
      NetCashProvidedByUsedInOperatingActivities: [
        fy("2024-01-01", "2024-12-31", 55, "2025-02-19", "10-K", "0000034088-25-000010"),
        fy("2025-01-01", "2025-12-31", 52, "2026-02-18", "10-K", "0000034088-26-000010"),
      ],
    },
    { cik: 34088, entityName: "Exxon Mobil Corporation" },
  );

  it("spots the old company's CIK in the new company's filings", () => {
    expect(otherFilerCiks(newCo)[0]).toBe(34088);
    expect(coreName(newCo.entityName)).toBe(coreName(oldCo.entityName));
  });

  it("borrows the old company's annual history", () => {
    expect(extract(newCo).history).toHaveLength(0);
    const merged = extract(mergeFacts(oldCo, newCo));
    expect(merged.history.map((r) => [r.year, r.operatingCashFlow])).toEqual([
      [2024, 55],
      [2025, 52],
    ]);
  });
});

describe("cash-burning companies (Rivian, Lucid)", () => {
  const f: Fundamentals = {
    ticker: "BURN",
    name: "Burn Motors",
    exchange: null,
    currency: "USD",
    price: 12,
    priceAsOf: "2026-12-11",
    beta: 1.8,
    sharesOutstanding: 1.2e9,
    sharesAsOf: null,
    totalDebt: 4.4e9,
    cash: 5.5e9,
    balanceSheetDate: "2026-09-30",
    history: [2023, 2024, 2025].map((year, i) => ({
      year,
      periodEnd: `${year}-12-31`,
      revenue: 4e9 * 1.3 ** i,
      netIncome: -3e9,
      operatingCashFlow: -1e9,
      capex: 1.5e9,
      interestExpense: 0.3e9,
      incomeTaxExpense: 0,
      pretaxIncome: -3e9,
    })),
    riskFreeRate: 0.0488,
    riskFreeAsOf: "2026-12-11",
    source: "live",
    notes: [],
  };

  it("start flat instead of growing the loss", () => {
    const d = deriveDefaults(f, buildHistory(f));
    expect(d.assumptions.baseFcf).toBeLessThan(0);
    expect(d.assumptions.growth).toBe(0);
    expect(d.provenance.growth).toMatch(/negative/);
  });

  it("explain a below-zero value instead of quoting it as a target", () => {
    const d = deriveDefaults(f, buildHistory(f));
    const cap = { price: f.price, sharesOutstanding: f.sharesOutstanding, totalDebt: f.totalDebt, cash: f.cash };
    const r = runDcf(d.assumptions, cap)!;
    expect(r.perShare).toBeLessThan(0);
    const text = explain({ name: f.name, ticker: f.ticker, price: f.price, a: d.assumptions, r, implied: null, historicalGrowth: null, grid: sensitivity(d.assumptions, cap, r.wacc.wacc) })
      .map((p) => p.body)
      .join(" ");
    expect(text).toMatch(/below zero/);
    expect(text).not.toMatch(/NaN|Infinity/);
  });
});
