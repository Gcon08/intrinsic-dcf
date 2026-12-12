import { describe, expect, it } from "vitest";
import { impliedGrowth, runDcf, sensitivity, type Assumptions } from "@/lib/dcf";
import { explain } from "@/lib/narrative";

// Every combination of extreme slider positions must either produce finite numbers
// or a clean "no result" (null), and the narrative must never throw or print NaN.
const grid = {
  baseFcf: [-5e9, 0, 1e6, 1e11],
  growth: [-0.1, 0, 0.3, 2],
  terminalGrowth: [0, 0.025, 0.05],
  riskFree: [0, 0.08],
  equityRiskPremium: [0.02, 0.09],
  beta: [0, 3],
  costOfDebt: [0, 0.15],
  taxRate: [0, 0.4],
};
const caps = [
  { price: 230, sharesOutstanding: 15e9, totalDebt: 1e11, cash: 6e10 },
  { price: 0.5, sharesOutstanding: 1e6, totalDebt: 0, cash: 0 },
  { price: 900, sharesOutstanding: 1e8, totalDebt: 5e10, cash: 1e9 },
];

function* combos(): Generator<Assumptions> {
  const keys = Object.keys(grid) as (keyof typeof grid)[];
  const idx = keys.map(() => 0);
  while (true) {
    yield Object.fromEntries(keys.map((k, i) => [k, grid[k][idx[i]]])) as Assumptions;
    let i = 0;
    while (i < keys.length && ++idx[i] === grid[keys[i]].length) idx[i++] = 0;
    if (i === keys.length) return;
  }
}

describe("extreme inputs", () => {
  it("never yields NaN/Infinity or throws", () => {
    let n = 0;
    for (const cap of caps) {
      for (const a of combos()) {
        n++;
        const r = runDcf(a, cap);
        const g = impliedGrowth(a, cap);
        if (g != null) expect(Number.isFinite(g)).toBe(true);
        if (!r) continue;
        for (const v of [r.perShare, r.enterpriseValue, r.wacc.wacc, r.terminalShare]) expect(Number.isFinite(v)).toBe(true);
        const s = sensitivity(a, cap, r.wacc.wacc);
        s.values.flat().forEach((v) => v == null || expect(Number.isFinite(v)).toBe(true));
        const text = explain({ name: "X", ticker: "X", price: cap.price, a, r, implied: g, historicalGrowth: 0.05, grid: s })
          .map((p) => p.lead + p.body)
          .join(" ");
        expect(text).not.toMatch(/NaN|Infinity|undefined/);
      }
    }
    expect(n).toBeGreaterThan(1000);
  });
});
