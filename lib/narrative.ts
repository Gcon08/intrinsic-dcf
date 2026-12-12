/**
 * Turns the numbers into a few short paragraphs a person can actually use.
 * Each paragraph is only included when it says something about this company.
 */
import type { Assumptions, DcfResult, SensitivityGrid } from "./dcf";
import { money, pct } from "./format";

export type Verdict = "undervalued" | "fair" | "overvalued";

export function verdictFor(upside: number): Verdict {
  if (upside > 0.15) return "undervalued";
  if (upside < -0.15) return "overvalued";
  return "fair";
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  undervalued: "Trades below this estimate",
  fair: "Close to this estimate",
  overvalued: "Trades above this estimate",
};

export type Paragraph = { lead: string; body: string };

export function explain(input: {
  name: string;
  ticker: string;
  price: number;
  a: Assumptions;
  r: DcfResult;
  implied: number | null;
  historicalGrowth: number | null;
  grid: SensitivityGrid;
}): Paragraph[] {
  const { name, ticker, price, a, r, implied, historicalGrowth, grid } = input;
  const out: Paragraph[] = [];
  const gap = Math.abs(r.upside);
  const v = verdictFor(r.upside);

  // 1. The headline, in words.
  if (r.perShare <= 0) {
    out.push({
      lead: "The short version.",
      body: `On these assumptions the model values ${name}'s shares below zero: the cash the business is expected to produce, less its debt, doesn't cover what it owes. A share can't actually be worth less than nothing, so read this as "the model can't justify any price" rather than as a target. The market at ${money(price, { compact: false })} is betting on a turnaround these inputs don't include.`,
    });
  } else if (v === "fair") {
    out.push({
      lead: "The short version.",
      body: `At ${money(price, { compact: false })}, ${ticker} sits within ${pct(gap, 0)} of the ${money(r.perShare, { compact: false })} this model arrives at. That's well inside the margin of error of any DCF, so the honest reading is that the market's expectations look about the same as the assumptions on this page.`,
    });
  } else {
    const cheap = v === "undervalued";
    out.push({
      lead: "The short version.",
      body: `This model puts ${name} at ${money(r.perShare, { compact: false })} a share, ${pct(gap, 0)} ${cheap ? "above" : "below"} the current ${money(price, { compact: false })}. ${
        cheap
          ? "If the assumptions above hold, you'd be paying less than the cash the business is expected to produce is worth today."
          : "To be worth today's price, the business would have to do better than the assumptions above, or investors would have to accept a lower return."
      }`,
    });
  }

  // 2. What the market is betting on (reverse DCF).
  if (implied != null) {
    const hist =
      historicalGrowth != null
        ? ` For reference, revenue grew ${pct(historicalGrowth)} a year over the period shown.`
        : "";
    const compare =
      implied > a.growth + 0.01
        ? "That's more than the model assumes, which is why the price looks rich."
        : implied < a.growth - 0.01
          ? "That's less than the model assumes, which is why the price looks cheap."
          : "That's almost exactly what the model assumes.";
    out.push({
      lead: "What the price implies.",
      body: `Run the model backwards and today's price makes sense if free cash flow grows about ${pct(implied)} a year for five years, then fades to ${pct(a.terminalGrowth)}. ${compare}${hist} The useful question isn't "is the model right" but "do I believe that growth rate".`,
    });
  } else if (a.baseFcf <= 0) {
    out.push({
      lead: "Why this one is hard.",
      body: `${name}'s starting free cash flow is negative, so growing it only makes the hole deeper. A DCF needs a business that already generates cash, or a separate forecast of when it will. Treat the value here as a placeholder rather than an estimate.`,
    });
  }

  // 3. How much rests on the terminal value.
  if (r.terminalShare > 0.6) {
    out.push({
      lead: "Most of the value is far away.",
      body: `${pct(r.terminalShare, 0)} of the total comes from the terminal value: the cash flows after year ten. That's normal for a healthy company, but it means the answer leans hard on two numbers no one can observe, the long-run growth rate and the discount rate. Small changes to either move the result a lot.`,
    });
  }

  // 4. The range.
  const values = grid.values.flat().filter((x): x is number => x != null && x > 0);
  if (values.length) {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const inside = price >= lo && price <= hi;
    out.push({
      lead: "A range, not a point.",
      body: `Moving the discount rate between ${pct(grid.waccs[0])} and ${pct(grid.waccs.at(-1)!)} and long-run growth between ${pct(grid.terminalGrowths[0])} and ${pct(grid.terminalGrowths.at(-1)!)} gives values from ${money(lo, { compact: false })} to ${money(hi, { compact: false })}. ${
        inside
          ? "The current price falls inside that range, so reasonable people using this method could disagree about whether it's cheap or expensive."
          : price < lo
            ? "The current price is below even the low end, which is a stronger signal than the point estimate alone, as long as the cash flow figures are representative."
            : "The current price is above even the high end. The market is pricing in something this model doesn't capture: faster growth, higher margins, or a lower required return."
      }`,
    });
  }

  return out;
}
