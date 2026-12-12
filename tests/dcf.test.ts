import { describe, expect, it } from "vitest";
import { computeWacc, growthForYear, impliedGrowth, runDcf, sensitivity, valueAt } from "@/lib/dcf";
import { buildHistory, deriveDefaults, unleveredFcf } from "@/lib/defaults";
import { SAMPLE } from "@/lib/sample";

const cap = { price: 50, sharesOutstanding: 10, totalDebt: 100, cash: 40 };

describe("WACC", () => {
  it("blends CAPM cost of equity with after-tax cost of debt by market weights", () => {
    const w = computeWacc(
      { baseFcf: 0, growth: 0, terminalGrowth: 0, riskFree: 0.04, equityRiskPremium: 0.05, beta: 1.2, costOfDebt: 0.06, taxRate: 0.25 },
      { price: 30, sharesOutstanding: 10, totalDebt: 100, cash: 0 },
    );
    expect(w.costOfEquity).toBeCloseTo(0.1, 10); // 4% + 1.2 × 5%
    expect(w.afterTaxCostOfDebt).toBeCloseTo(0.045, 10);
    expect(w.equityWeight).toBeCloseTo(0.75, 10); // 300 / 400
    expect(w.wacc).toBeCloseTo(0.75 * 0.1 + 0.25 * 0.045, 10);
  });
});

describe("growth path", () => {
  it("holds stage-one growth for five years then fades linearly to terminal", () => {
    expect(growthForYear(1, 0.1, 0.02)).toBe(0.1);
    expect(growthForYear(5, 0.1, 0.02)).toBe(0.1);
    expect(growthForYear(6, 0.1, 0.02)).toBeCloseTo(0.084, 10);
    expect(growthForYear(10, 0.1, 0.02)).toBeCloseTo(0.02, 10);
  });
});

describe("valuation", () => {
  it("matches a hand calculation with zero growth", () => {
    // Flat FCF of 10 at 10%: PV of 10 years = 10 × annuity factor; TV = 10/0.1 = 100 discounted 10 years.
    const v = valueAt({ baseFcf: 10, growth: 0, terminalGrowth: 0, wacc: 0.1, cap })!;
    const annuity = (1 - 1.1 ** -10) / 0.1;
    expect(v.sumOfPv).toBeCloseTo(10 * annuity, 8);
    expect(v.pvTerminalValue).toBeCloseTo(100 / 1.1 ** 10, 8);
    // A flat perpetuity is worth FCF / r = 100 in total.
    expect(v.enterpriseValue).toBeCloseTo(100, 8);
    expect(v.equityValue).toBeCloseTo(100 - 100 + 40, 8);
    expect(v.perShare).toBeCloseTo(4, 8);
  });

  it("refuses a discount rate at or below terminal growth", () => {
    expect(valueAt({ baseFcf: 10, growth: 0, terminalGrowth: 0.05, wacc: 0.05, cap })).toBeNull();
  });

  it("reverse DCF finds the growth rate at which value equals the price", () => {
    const a = { baseFcf: 30, growth: 0.07, terminalGrowth: 0.025, riskFree: 0.04, equityRiskPremium: 0.05, beta: 1, costOfDebt: 0.05, taxRate: 0.21 };
    const g = impliedGrowth(a, cap)!;
    expect(runDcf({ ...a, growth: g }, cap)!.perShare).toBeCloseTo(cap.price, 6);
  });

  it("sensitivity grid centre equals the base case", () => {
    const a = { baseFcf: 30, growth: 0.07, terminalGrowth: 0.025, riskFree: 0.04, equityRiskPremium: 0.05, beta: 1, costOfDebt: 0.05, taxRate: 0.21 };
    const r = runDcf(a, cap)!;
    const grid = sensitivity(a, cap, r.wacc.wacc);
    // centre wacc is rounded to 4dp in the grid, so allow a little slack
    expect(grid.values[2][2]!).toBeCloseTo(r.perShare, 0);
    // higher discount rate → lower value; higher terminal growth → higher value
    expect(grid.values[0][2]!).toBeGreaterThan(grid.values[4][2]!);
    expect(grid.values[2][4]!).toBeGreaterThan(grid.values[2][0]!);
  });
});

describe("free cash flow", () => {
  it("adds back after-tax interest to get unlevered FCF", () => {
    const f = unleveredFcf(
      { year: 2024, periodEnd: "", revenue: null, netIncome: null, operatingCashFlow: 100, capex: 30, interestExpense: 10, incomeTaxExpense: null, pretaxIncome: null },
      0.2,
    );
    expect(f).toBe(100 + 8 - 30);
  });

  it("sample data produces a sensible Apple valuation", () => {
    const h = buildHistory(SAMPLE);
    const d = deriveDefaults(SAMPLE, h);
    const r = runDcf(d.assumptions, SAMPLE)!;
    expect(h.at(-1)!.fcf! / 1e9).toBeGreaterThan(100);
    expect(r.wacc.wacc).toBeGreaterThan(0.07);
    expect(r.wacc.wacc).toBeLessThan(0.12);
    expect(r.perShare).toBeGreaterThan(50);
    expect(r.perShare).toBeLessThan(500);
    console.log({ assumptions: d.assumptions, wacc: r.wacc.wacc, perShare: r.perShare, tvShare: r.terminalShare, implied: impliedGrowth(d.assumptions, SAMPLE) });
  });
});
