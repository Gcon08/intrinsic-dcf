/**
 * The discounted cash flow engine. Everything here is a pure function of its
 * inputs, so the page can re-run the whole model on every slider movement.
 *
 * The model is a standard two-stage unlevered DCF:
 *   1. Years 1–5 grow free cash flow at the "stage one" rate.
 *   2. Years 6–10 fade that rate in a straight line down to the terminal rate,
 *      so the company doesn't fall off a cliff in year six.
 *   3. After year 10 the business is valued as a perpetuity growing at the
 *      terminal rate (the Gordon growth formula).
 *   4. Every cash flow is discounted back at WACC.
 *   5. Enterprise value − debt + cash = equity value; divide by shares.
 */

export const STAGE_ONE_YEARS = 5;
export const FORECAST_YEARS = 10;

export type Assumptions = {
  /** Starting (year 0) unlevered free cash flow, in dollars. */
  baseFcf: number;
  /** Annual FCF growth in years 1–5, e.g. 0.08 for 8%. */
  growth: number;
  /** Perpetual growth after year 10. Should sit at or below long-run GDP growth. */
  terminalGrowth: number;
  riskFree: number;
  equityRiskPremium: number;
  beta: number;
  /** Pre-tax cost of borrowing. */
  costOfDebt: number;
  taxRate: number;
};

export type CapitalStructure = {
  price: number;
  sharesOutstanding: number;
  totalDebt: number;
  cash: number;
};

export type WaccBreakdown = {
  costOfEquity: number;
  afterTaxCostOfDebt: number;
  marketCap: number;
  equityWeight: number;
  debtWeight: number;
  wacc: number;
};

export type ProjectionYear = {
  year: number; // 1..10
  growth: number;
  fcf: number;
  discountFactor: number;
  presentValue: number;
};

export type DcfResult = {
  wacc: WaccBreakdown;
  projection: ProjectionYear[];
  sumOfPv: number;
  terminalValue: number;
  pvTerminalValue: number;
  enterpriseValue: number;
  equityValue: number;
  perShare: number;
  /** (value − price) / price. Positive means the model says the stock is cheap. */
  upside: number;
  terminalShare: number;
  /** EV / year-10 FCF implied by the terminal value, a sanity check. */
  impliedTerminalMultiple: number;
};

export function computeWacc(a: Assumptions, cap: CapitalStructure): WaccBreakdown {
  // CAPM: what shareholders demand = risk-free + beta × the extra return for owning stocks.
  const costOfEquity = a.riskFree + a.beta * a.equityRiskPremium;
  // Interest is tax deductible, so debt is cheaper than its sticker rate.
  const afterTaxCostOfDebt = a.costOfDebt * (1 - a.taxRate);
  const marketCap = cap.price * cap.sharesOutstanding;
  const total = marketCap + Math.max(cap.totalDebt, 0);
  const equityWeight = total > 0 ? marketCap / total : 1;
  const debtWeight = 1 - equityWeight;
  const wacc = equityWeight * costOfEquity + debtWeight * afterTaxCostOfDebt;
  return { costOfEquity, afterTaxCostOfDebt, marketCap, equityWeight, debtWeight, wacc };
}

/** Growth rate used in a given forecast year (1-based). */
export function growthForYear(year: number, growth: number, terminalGrowth: number): number {
  if (year <= STAGE_ONE_YEARS) return growth;
  const fadeYears = FORECAST_YEARS - STAGE_ONE_YEARS;
  const step = year - STAGE_ONE_YEARS;
  return growth + ((terminalGrowth - growth) * step) / fadeYears;
}

type CoreInputs = {
  baseFcf: number;
  growth: number;
  terminalGrowth: number;
  wacc: number;
  cap: CapitalStructure;
};

/** Value per share for a given discount rate. Used directly by the sensitivity grid. */
export function valueAt(inputs: CoreInputs) {
  const { baseFcf, growth, terminalGrowth, wacc, cap } = inputs;
  if (!(wacc > terminalGrowth)) {
    // A perpetuity growing as fast as (or faster than) the discount rate is worth infinity.
    // That's a broken input, not a real answer.
    return null;
  }
  const projection: ProjectionYear[] = [];
  let fcf = baseFcf;
  let sumOfPv = 0;
  for (let year = 1; year <= FORECAST_YEARS; year++) {
    const g = growthForYear(year, growth, terminalGrowth);
    fcf = fcf * (1 + g);
    const discountFactor = 1 / Math.pow(1 + wacc, year);
    const presentValue = fcf * discountFactor;
    sumOfPv += presentValue;
    projection.push({ year, growth: g, fcf, discountFactor, presentValue });
  }
  const finalFcf = projection[projection.length - 1].fcf;
  const terminalValue = (finalFcf * (1 + terminalGrowth)) / (wacc - terminalGrowth);
  const pvTerminalValue = terminalValue * projection[projection.length - 1].discountFactor;
  const enterpriseValue = sumOfPv + pvTerminalValue;
  const equityValue = enterpriseValue - cap.totalDebt + cap.cash;
  const perShare = equityValue / cap.sharesOutstanding;
  return {
    projection,
    sumOfPv,
    terminalValue,
    pvTerminalValue,
    enterpriseValue,
    equityValue,
    perShare,
    terminalShare: enterpriseValue !== 0 ? pvTerminalValue / enterpriseValue : 0,
    impliedTerminalMultiple: finalFcf !== 0 ? terminalValue / finalFcf : 0,
  };
}

export function runDcf(a: Assumptions, cap: CapitalStructure): DcfResult | null {
  const wacc = computeWacc(a, cap);
  const v = valueAt({
    baseFcf: a.baseFcf,
    growth: a.growth,
    terminalGrowth: a.terminalGrowth,
    wacc: wacc.wacc,
    cap,
  });
  if (!v) return null;
  return { wacc, ...v, upside: (v.perShare - cap.price) / cap.price };
}

/**
 * Reverse DCF: what stage-one growth rate makes the model's value equal today's
 * price? Value rises monotonically with growth when base FCF is positive, so a
 * bisection search is enough. Returns null if no rate in [-50%, +100%] works.
 */
export function impliedGrowth(a: Assumptions, cap: CapitalStructure): number | null {
  if (a.baseFcf <= 0) return null;
  const wacc = computeWacc(a, cap).wacc;
  const f = (g: number) =>
    valueAt({ baseFcf: a.baseFcf, growth: g, terminalGrowth: a.terminalGrowth, wacc, cap })?.perShare;
  let lo = -0.5;
  let hi = 1.0;
  const vLo = f(lo);
  const vHi = f(hi);
  if (vLo === undefined || vHi === undefined) return null;
  if (cap.price < vLo || cap.price > vHi) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const v = f(mid)!;
    if (v < cap.price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export type SensitivityGrid = {
  waccs: number[];
  terminalGrowths: number[];
  /** values[i][j] = per-share value at waccs[i], terminalGrowths[j]; null when undefined. */
  values: (number | null)[][];
};

export function sensitivity(
  a: Assumptions,
  cap: CapitalStructure,
  centreWacc: number,
  waccStep = 0.005,
  growthStep = 0.005,
): SensitivityGrid {
  const offsets = [-2, -1, 0, 1, 2];
  const waccs = offsets.map((o) => (o === 0 ? centreWacc : round4(centreWacc + o * waccStep)));
  const terminalGrowths = offsets.map((o) => round4(a.terminalGrowth + o * growthStep));
  const values = waccs.map((w) =>
    terminalGrowths.map(
      (g) =>
        valueAt({ baseFcf: a.baseFcf, growth: a.growth, terminalGrowth: g, wacc: w, cap })?.perShare ??
        null,
    ),
  );
  return { waccs, terminalGrowths, values };
}

const round4 = (x: number) => Math.round(x * 10000) / 10000;
