"use client";

import { useMemo, useState } from "react";
import { FORECAST_YEARS, impliedGrowth, runDcf, sensitivity, STAGE_ONE_YEARS, type Assumptions } from "@/lib/dcf";
import { baseFcfFor, buildHistory, deriveDefaults, fcfCagr, revenueCagr, type FcfBasis } from "@/lib/defaults";
import { billions, longDate, money, pct, shares, signedPct } from "@/lib/format";
import { explain, verdictFor } from "@/lib/narrative";
import type { Fundamentals } from "@/lib/types";
import { Bridge, CashFlowChart, RangeLine, SensitivityTable } from "./Charts";
import Control from "./Control";

export default function Worksheet({ data }: { data: Fundamentals }) {
  const history = useMemo(() => buildHistory(data), [data]);
  const defaults = useMemo(() => deriveDefaults(data, history), [data, history]);
  const [a, setA] = useState<Assumptions>(defaults.assumptions);
  const [basis, setBasis] = useState<FcfBasis>(defaults.basis);

  const set = <K extends keyof Assumptions>(k: K) => (v: number) => setA((prev) => ({ ...prev, [k]: v }));
  const chooseBasis = (b: FcfBasis) => {
    setBasis(b);
    setA((prev) => ({ ...prev, baseFcf: baseFcfFor(history, b) ?? prev.baseFcf }));
  };
  const reset = () => {
    setA(defaults.assumptions);
    setBasis(defaults.basis);
  };
  const edited = JSON.stringify(a) !== JSON.stringify(defaults.assumptions);

  const cap = data;
  const r = useMemo(() => runDcf(a, cap), [a, cap]);
  const grid = useMemo(() => (r ? sensitivity(a, cap, r.wacc.wacc) : null), [a, cap, r]);
  const implied = useMemo(() => impliedGrowth(a, cap), [a, cap]);
  const histGrowth = revenueCagr(data.history);
  const histFcfGrowth = fcfCagr(history);
  const lastYear = data.history.at(-1)!.year;
  const latest = history.at(-1)!;

  const range = useMemo(() => {
    const vals = grid?.values.flat().filter((v): v is number => v != null && v > 0) ?? [];
    return vals.length ? { lo: Math.min(...vals), hi: Math.max(...vals) } : null;
  }, [grid]);

  const paragraphs = useMemo(
    () =>
      r && grid
        ? explain({ name: data.name, ticker: data.ticker, price: data.price, a, r, implied, historicalGrowth: histGrowth, grid })
        : [],
    [r, grid, a, implied, histGrowth, data],
  );

  const verdict = r ? verdictFor(r.upside) : null;

  return (
    <article className="worksheet">
      {/* ---------- Summary ---------- */}
      <header className="summary">
        <div className="summary-id">
          <h2 className="company">
            {data.name} <span className="company-ticker">{data.ticker}</span>
          </h2>
          <p className="asof">
            {data.exchange && <>Listed on {data.exchange}. </>}
            Latest annual filing is fiscal {lastYear}; price{" "}
            {data.source === "sample" ? "fixed for the example" : `as of ${longDate(data.priceAsOf)}`}.
            {data.source === "sample" && <span className="tag">Sample data</span>}
          </p>
        </div>

        {r ? (
          <div className="answer">
            <div className="answer-box">
              <span className="answer-label">Estimated value per share</span>
              <span className={`answer-num ${r.perShare > 0 ? "" : "is-negative"}`}>
                {money(r.perShare, { compact: false })}
              </span>
            </div>
            <p className="answer-vs">
              against a market price of <span className="num">{money(data.price, { compact: false })}</span>.{" "}
              {verdict === "fair" ? (
                <>
                  That&rsquo;s close, <span className="num">{signedPct(r.upside)}</span> from the price.
                </>
              ) : (
                <>
                  The estimate is{" "}
                  <span className={`num gap-${verdict}`}>{pct(Math.abs(r.upside), 0)} {r.upside < 0 ? "below" : "above"}</span>{" "}
                  what the market is paying.
                </>
              )}
            </p>
          </div>
        ) : (
          <p className="warn">
            The discount rate is at or below long-run growth, which values the company at infinity. Raise the discount
            rate or lower terminal growth below.
          </p>
        )}
        {r && range && <RangeLine value={r.perShare} price={data.price} lo={range.lo} hi={range.hi} />}
        {data.notes.length > 0 && (
          <ul className="notes">
            {data.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        {edited && (
          <button className="reset" onClick={reset}>
            Reset to starting assumptions
          </button>
        )}
      </header>

      {/* ---------- 1. Free cash flow ---------- */}
      <Step n={1} title="Start with the cash the business actually produced">
        <Main>
          <table className="statement">
            <thead>
              <tr>
                <th>$ billions, fiscal year</th>
                {history.map((h) => (
                  <th key={h.year}>{h.year}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row label="Revenue" values={history.map((h) => h.revenue)} />
              <Row label="Cash from operations" values={history.map((h) => h.operatingCashFlow)} />
              <Row label="+ Interest, after tax" values={history.map((h) => (h.interestExpense == null ? null : h.interestExpense * (1 - (h.taxRate ?? a.taxRate))))} muted />
              <Row label="− Capital spending" values={history.map((h) => (h.capex == null ? null : -h.capex))} muted />
              <Row label="Free cash flow" values={history.map((h) => h.fcf)} total />
              <tr className="statement-ratio">
                <td>as a share of revenue</td>
                {history.map((h) => (
                  <td key={h.year}>{pct(h.fcfMargin)}</td>
                ))}
              </tr>
            </tbody>
          </table>

          <div className="basis" role="radiogroup" aria-label="Starting free cash flow">
            <span className="basis-label">Start the forecast from</span>
            <button role="radio" aria-checked={basis === "latest"} className={basis === "latest" ? "on" : ""} onClick={() => chooseBasis("latest")}>
              {lastYear} only <em>{money(baseFcfFor(history, "latest"))}</em>
            </button>
            <button role="radio" aria-checked={basis === "average"} className={basis === "average" ? "on" : ""} onClick={() => chooseBasis("average")}>
              3-year average <em>{money(baseFcfFor(history, "average"))}</em>
            </button>
          </div>
        </Main>
        <Margin>
          <p>
            <b>Free cash flow</b> is the cash left after a company pays to run the business and to maintain and grow
            its buildings and equipment. It&rsquo;s what could, in principle, be handed back to the people who funded it.
          </p>
          <p>
            We add back interest because this model values the whole company, debt and equity together. Lenders get
            paid out of the same cash; we subtract what they&rsquo;re owed at step 6.
          </p>
          <p>
            Averaging three years smooths out a single unusually good or bad year.
            {histFcfGrowth != null && ` Free cash flow grew ${pct(histFcfGrowth)} a year over this period.`}
          </p>
        </Margin>
      </Step>

      {/* ---------- 2. Growth ---------- */}
      <Step n={2} title="Decide how fast that cash will grow">
        <Main>
          <div className="controls controls-2">
            <Control
              label={`Growth, years 1–${STAGE_ONE_YEARS}`}
              value={a.growth}
              onChange={set("growth")}
              min={-0.1}
              max={0.3}
              step={0.0025}
              note={defaults.provenance.growth}
            />
            <Control
              label="Long-run growth, after year 10"
              value={a.terminalGrowth}
              onChange={set("terminalGrowth")}
              min={0}
              max={0.05}
              step={0.0025}
              note="Close to long-run inflation plus real GDP growth. Above 3% implies the company eventually outgrows the economy."
            />
          </div>
          {r && <CashFlowChart history={history} projection={r.projection} lastYear={lastYear} />}
        </Main>
        <Margin>
          <p>
            Nobody knows the future, so the model makes it simple: one growth rate for the next {STAGE_ONE_YEARS} years,
            then a steady slide down to a long-run rate over years {STAGE_ONE_YEARS + 1}–{FORECAST_YEARS}.
          </p>
          <p>
            The slide matters. Fast growth can&rsquo;t last forever, and dropping straight from 12% to 2.5% in a single
            year would understate the company.
          </p>
          <p>
            The blue bars inside each forecast year show what that year&rsquo;s cash is worth in today&rsquo;s money.
            They shrink even as the cash grows. That&rsquo;s discounting, which steps 3 and 5 work through.
          </p>
        </Margin>
      </Step>

      {/* ---------- 3. WACC ---------- */}
      <Step n={3} title="Set the return an investor should demand">
        <Main>
          {r && (
            <div className="formula">
              <FormulaLine
                name="Cost of equity"
                expr={
                  <>
                    <Hl>{pct(a.riskFree, 2)}</Hl> + <Hl>{a.beta.toFixed(2)}</Hl> × <Hl>{pct(a.equityRiskPremium, 2)}</Hl>
                  </>
                }
                result={pct(r.wacc.costOfEquity, 2)}
                gloss="risk-free rate + beta × equity risk premium"
              />
              <FormulaLine
                name="Cost of debt, after tax"
                expr={
                  <>
                    <Hl>{pct(a.costOfDebt, 2)}</Hl> × (1 − <Hl>{pct(a.taxRate, 1)}</Hl>)
                  </>
                }
                result={pct(r.wacc.afterTaxCostOfDebt, 2)}
                gloss="interest is tax deductible, so borrowing costs less than its rate"
              />
              <FormulaLine
                name="Weights"
                expr={
                  <>
                    {money(r.wacc.marketCap)} equity, {money(data.totalDebt)} debt
                  </>
                }
                result={`${pct(r.wacc.equityWeight, 0)} / ${pct(r.wacc.debtWeight, 0)}`}
                gloss="market value of shares vs. debt on the balance sheet"
              />
              <FormulaLine
                name="WACC"
                expr={
                  <>
                    {pct(r.wacc.equityWeight, 0)} × {pct(r.wacc.costOfEquity, 2)} + {pct(r.wacc.debtWeight, 0)} ×{" "}
                    {pct(r.wacc.afterTaxCostOfDebt, 2)}
                  </>
                }
                result={pct(r.wacc.wacc, 2)}
                strong
              />
            </div>
          )}
          <div className="controls controls-3">
            <Control label="Risk-free rate" value={a.riskFree} onChange={set("riskFree")} min={0} max={0.08} step={0.0005} note={defaults.provenance.riskFree} />
            <Control label="Equity risk premium" value={a.equityRiskPremium} onChange={set("equityRiskPremium")} min={0.02} max={0.09} step={0.0025} note="Extra return investors expect for owning stocks over Treasuries." />
            <Control label="Beta" value={a.beta} onChange={set("beta")} min={0} max={3} step={0.05} unit="x" note={defaults.provenance.beta} />
            <Control label="Pre-tax cost of debt" value={a.costOfDebt} onChange={set("costOfDebt")} min={0} max={0.15} step={0.0025} note={defaults.provenance.costOfDebt} />
            <Control label="Tax rate" value={a.taxRate} onChange={set("taxRate")} min={0} max={0.4} step={0.005} note={defaults.provenance.taxRate} />
          </div>
        </Main>
        <Margin>
          <p>
            A dollar in ten years is worth less than a dollar today, and a risky dollar is worth less still. The
            <b> weighted average cost of capital</b> is the yearly return the company&rsquo;s investors, shareholders and
            lenders together, expect for taking that risk.
          </p>
          <p>
            <b>Beta</b> measures how much the stock has swung relative to the whole market. A beta of 1.2 means it
            tends to move about 20% more than the market, so shareholders ask for more.
          </p>
          <p>Highlighted numbers are assumptions you can change.</p>
        </Margin>
      </Step>

      {/* ---------- 4. Terminal value ---------- */}
      {r && (
        <Step n={4} title="Put a value on everything after year ten">
          <Main>
            <div className="formula">
              <FormulaLine
                name="Terminal value"
                expr={
                  <>
                    {money(r.projection.at(-1)!.fcf)} × (1 + <Hl>{pct(a.terminalGrowth)}</Hl>) ÷ ({pct(r.wacc.wacc, 2)} −{" "}
                    <Hl>{pct(a.terminalGrowth)}</Hl>)
                  </>
                }
                result={money(r.terminalValue)}
                gloss="year-10 cash flow, grown one more year, divided by (WACC − growth)"
              />
              <FormulaLine
                name="In today’s money"
                expr={
                  <>
                    {money(r.terminalValue)} × {r.projection.at(-1)!.discountFactor.toFixed(3)}
                  </>
                }
                result={money(r.pvTerminalValue)}
                gloss={`discounted back ${FORECAST_YEARS} years`}
                strong
              />
            </div>
            <p className="aside-inline">
              That works out to {r.impliedTerminalMultiple.toFixed(1)}× year-ten free cash flow, and{" "}
              <b>{pct(r.terminalShare, 0)}</b> of the company&rsquo;s total value.
            </p>
          </Main>
          <Margin>
            <p>
              Companies don&rsquo;t stop at year ten, but forecasting year by year forever is impossible. Instead we
              assume that from year eleven the cash grows at a steady rate forever and use the{" "}
              <b>Gordon growth formula</b> to value that stream in one step.
            </p>
            <p>
              The formula only works when the discount rate is above the growth rate; as they get close, the value
              shoots toward infinity. That&rsquo;s why small changes to either rate move the answer so much.
            </p>
          </Margin>
        </Step>
      )}

      {/* ---------- 5. Discounting ---------- */}
      {r && (
        <Step n={5} title="Bring every future dollar back to today">
          <Main>
            <div className="table-scroll">
              <table className="statement statement-wide">
                <thead>
                  <tr>
                    <th>Year</th>
                    {r.projection.map((p) => (
                      <th key={p.year}>{lastYear + p.year}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Growth</td>
                    {r.projection.map((p) => (
                      <td key={p.year}>{pct(p.growth)}</td>
                    ))}
                  </tr>
                  <Row label="Free cash flow, $B" values={r.projection.map((p) => p.fcf)} />
                  <tr className="statement-ratio">
                    <td>× discount factor</td>
                    {r.projection.map((p) => (
                      <td key={p.year}>{p.discountFactor.toFixed(3)}</td>
                    ))}
                  </tr>
                  <Row label="Present value, $B" values={r.projection.map((p) => p.presentValue)} total />
                </tbody>
              </table>
            </div>
            <p className="aside-inline">
              Sum of the ten present values: <b>{money(r.sumOfPv)}</b>. Add the terminal value&rsquo;s{" "}
              {money(r.pvTerminalValue)} and you have the enterprise value.
            </p>
          </Main>
          <Margin>
            <p>
              Each year&rsquo;s cash is divided by (1 + WACC) once for every year we have to wait for it. At{" "}
              {pct(r.wacc.wacc, 1)}, a dollar arriving in year ten is worth{" "}
              {money(r.projection.at(-1)!.discountFactor, { compact: false })} today.
            </p>
          </Margin>
        </Step>
      )}

      {/* ---------- 6. Bridge ---------- */}
      {r && (
        <Step n={6} title="From the whole company to one share">
          <Main>
            <Bridge pvForecast={r.sumOfPv} pvTerminal={r.pvTerminalValue} debt={data.totalDebt} cash={data.cash} equity={r.equityValue} />
            <p className="per-share">
              <span>
                {money(r.equityValue)} ÷ {shares(data.sharesOutstanding)} shares
              </span>
              <span className="per-share-eq">=</span>
              <span className="per-share-num">{money(r.perShare, { compact: false })}</span>
              <span className="per-share-cap">per share</span>
            </p>
          </Main>
          <Margin>
            <p>
              <b>Enterprise value</b> is what the whole business is worth to everyone who funded it. Shareholders only
              own what&rsquo;s left after lenders are repaid, plus any cash the company is sitting on.
            </p>
            <p>
              Debt and cash are from the balance sheet dated {longDate(data.balanceSheetDate)}. Leases and pension
              obligations aren&rsquo;t included, which flatters companies that have a lot of them.
            </p>
          </Margin>
        </Step>
      )}

      {/* ---------- 7. Sensitivity ---------- */}
      {r && grid && (
        <Step n={7} title="See how much the answer depends on two guesses">
          <Main>
            <SensitivityTable grid={grid} price={data.price} />
          </Main>
          <Margin>
            <p>
              The discount rate and long-run growth are the two assumptions with the most leverage and the least
              evidence behind them. Each cell reruns the whole model with one pair of values.
            </p>
            <p>If most of the table is one color, the conclusion is sturdier than any single estimate.</p>
          </Margin>
        </Step>
      )}

      {/* ---------- 8. Reading ---------- */}
      {paragraphs.length > 0 && (
        <section className="reading">
          <h3 className="reading-title">
            <span className="step-n">8</span>What this means
          </h3>
          {paragraphs.map((p) => (
            <p key={p.lead}>
              <b>{p.lead}</b> {p.body}
            </p>
          ))}
          {latest.fcf != null && latest.fcf < 0 && (
            <p>
              <b>A caution.</b> The latest year&rsquo;s free cash flow was negative. The model is only as good as its
              starting point, so try the 3-year average above or treat this as a rough sketch.
            </p>
          )}
        </section>
      )}
    </article>
  );
}

/* ---------- small layout pieces ---------- */

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="step">
      <h3 className="step-title">
        <span className="step-n">{n}</span>
        {title}
      </h3>
      <div className="step-body">{children}</div>
    </section>
  );
}
const Main = ({ children }: { children: React.ReactNode }) => <div className="step-main">{children}</div>;
const Margin = ({ children }: { children: React.ReactNode }) => <aside className="step-margin">{children}</aside>;
const Hl = ({ children }: { children: React.ReactNode }) => <mark className="hl">{children}</mark>;

function Row({ label, values, total, muted }: { label: string; values: (number | null)[]; total?: boolean; muted?: boolean }) {
  return (
    <tr className={total ? "statement-total" : muted ? "statement-muted" : undefined}>
      <td>{label}</td>
      {values.map((v, i) => (
        <td key={i}>{billions(v)}</td>
      ))}
    </tr>
  );
}

function FormulaLine({
  name,
  expr,
  result,
  gloss,
  strong,
}: {
  name: string;
  expr: React.ReactNode;
  result: string;
  gloss?: string;
  strong?: boolean;
}) {
  return (
    <div className={strong ? "fl fl-strong" : "fl"}>
      <span className="fl-name">{name}</span>
      <span className="fl-expr">
        {expr}
        {gloss && <span className="fl-gloss">{gloss}</span>}
      </span>
      <span className="fl-eq">=</span>
      <span className="fl-result">{result}</span>
    </div>
  );
}
