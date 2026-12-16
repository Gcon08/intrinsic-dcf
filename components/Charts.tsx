"use client";

import type { ProjectionYear, SensitivityGrid } from "@/lib/dcf";
import type { HistoryRow } from "@/lib/defaults";
import { money, pct } from "@/lib/format";

/* ---------- Cash flow: history and forecast on one axis ---------- */

export function CashFlowChart({
  history,
  projection,
  lastYear,
}: {
  history: HistoryRow[];
  projection: ProjectionYear[];
  lastYear: number;
}) {
  const W = 720;
  const H = 280;
  const pad = { l: 52, r: 112, t: 18, b: 34 };
  const hist = history.filter((h) => h.fcf != null).map((h) => ({ year: h.year, fcf: h.fcf! }));
  const proj = projection.map((p) => ({ year: lastYear + p.year, fcf: p.fcf, pv: p.presentValue }));
  const all = [...hist.map((h) => h.fcf), ...proj.map((p) => p.fcf), ...proj.map((p) => p.pv)];
  const max = Math.max(0, ...all);
  const min = Math.min(0, ...all);
  const ticks = niceTicks(min, max, 4);
  const top = ticks.at(-1)!;
  const bottom = ticks[0];
  const n = hist.length + proj.length;
  const gap = 18; // visual break between actuals and forecast
  const innerW = W - pad.l - pad.r - gap;
  const slot = innerW / n;
  const bw = slot * 0.62;
  const y = (v: number) => pad.t + ((top - v) / (top - bottom)) * (H - pad.t - pad.b);
  const x = (i: number) => pad.l + i * slot + (i >= hist.length ? gap : 0) + (slot - bw) / 2;
  const dividerX = pad.l + hist.length * slot + gap / 2;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Free cash flow, reported and projected">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? "axis-zero" : "grid"} />
            <text x={pad.l - 8} y={y(t)} className="tick" textAnchor="end" dominantBaseline="middle">
              {money(t, { dp: ticks.every((v) => v % (Math.abs(v) >= 1e9 ? 1e9 : 1e6) === 0) ? 0 : 1 })}
            </text>
          </g>
        ))}
        <line x1={dividerX} x2={dividerX} y1={pad.t - 6} y2={H - pad.b + 4} className="divider" />
        <text x={dividerX - 8} y={pad.t - 4} className="chart-tag" textAnchor="end">
          reported
        </text>
        <text x={dividerX + 8} y={pad.t - 4} className="chart-tag">
          projected
        </text>

        {hist.map((h, i) => (
          <g key={h.year}>
            <rect x={x(i)} width={bw} y={Math.min(y(h.fcf), y(0))} height={Math.abs(y(h.fcf) - y(0))} className="bar-actual" />
            <text x={x(i) + bw / 2} y={H - pad.b + 18} className="tick" textAnchor="middle">
              {String(h.year).slice(2).padStart(3, "’")}
            </text>
          </g>
        ))}
        {proj.map((p, j) => {
          const i = hist.length + j;
          return (
            <g key={p.year}>
              <rect x={x(i)} width={bw} y={Math.min(y(p.fcf), y(0))} height={Math.abs(y(p.fcf) - y(0))} className="bar-projected" />
              <rect x={x(i) + bw * 0.22} width={bw * 0.56} y={Math.min(y(p.pv), y(0))} height={Math.abs(y(p.pv) - y(0))} className="bar-pv" />
              <text x={x(i) + bw / 2} y={H - pad.b + 18} className="tick" textAnchor="middle">
                {String(p.year).slice(2).padStart(3, "’")}
              </text>
            </g>
          );
        })}
        {proj.length > 0 && (() => {
          const i = hist.length + proj.length - 1;
          const last = proj.at(-1)!;
          const lx = x(i) + bw + 8;
          const yF = y(last.fcf);
          const yP = Math.max(y(last.pv), yF + 30);
          return (
            <g className="direct-labels">
              <text x={lx} y={yF + 4} className="chart-note">forecast</text>
              <text x={lx} y={yP + 4} className="chart-note chart-note-pv">worth today</text>
            </g>
          );
        })()}
      </svg>
    </figure>
  );
}

/* ---------- Enterprise value to equity value, as a ledger with bars ---------- */

export function Bridge({
  pvForecast,
  pvTerminal,
  debt,
  cash,
  equity,
}: {
  pvForecast: number;
  pvTerminal: number;
  debt: number;
  cash: number;
  equity: number;
}) {
  const ev = pvForecast + pvTerminal;
  const steps = [
    { label: "Ten years of cash flow, today’s value", from: 0, to: pvForecast, kind: "add" },
    { label: "Everything after year ten, today’s value", from: pvForecast, to: ev, kind: "add" },
    { label: "Enterprise value", from: 0, to: ev, kind: "total" },
    { label: "Less debt owed to lenders", from: ev, to: ev - debt, kind: "sub" },
    { label: "Plus cash and short-term investments", from: ev - debt, to: ev - debt + cash, kind: "add" },
    { label: "Equity value: what shareholders own", from: 0, to: equity, kind: "total" },
  ] as const;
  const hi = Math.max(...steps.flatMap((s) => [s.from, s.to]), 1);
  const lo = Math.min(0, ...steps.flatMap((s) => [s.from, s.to]));
  const pos = (v: number) => ((v - lo) / (hi - lo)) * 100;

  return (
    <div className="bridge" role="table" aria-label="Enterprise value to equity value">
      {steps.map((s) => {
        const a = pos(Math.min(s.from, s.to));
        const b = pos(Math.max(s.from, s.to));
        const delta = s.kind === "total" ? s.to : s.to - s.from;
        return (
          <div key={s.label} className={`bridge-row bridge-${s.kind}`} role="row">
            <span className="bridge-label" role="cell">{s.label}</span>
            <span className="bridge-track" role="cell" aria-hidden>
              <span className="bridge-bar" style={{ left: `${a}%`, width: `${Math.max(b - a, 0.4)}%` }} />
            </span>
            <span className="bridge-num" role="cell">
              {s.kind === "sub" ? money(-Math.abs(delta)) : money(delta)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Price vs. value on a single scale ---------- */

export function RangeLine({ value, price, lo, hi }: { value: number; price: number; lo: number; hi: number }) {
  const min = Math.min(lo, value, price) * 0.85;
  const max = Math.max(hi, value, price) * 1.1;
  const frac = (v: number) => Math.min(1, Math.max(0, (v - Math.max(min, 0)) / (max - Math.max(min, 0))));
  const p = (v: number) => `${frac(v) * 100}%`;
  const near = Math.abs(value - price) / (max - min) < 0.14;
  const flipValue = (near && value < price) || frac(value) > 0.72;
  const flipPrice = (near && price < value) || frac(price) > 0.72;
  return (
    <div className="rangeline" aria-label={`Estimated value ${money(value, { compact: false })}, price ${money(price, { compact: false })}`}>
      <div className="rl-track">
        <span className="rl-band" style={{ left: p(lo), width: `calc(${p(hi)} - ${p(lo)})` }} />
        <span className="rl-mark rl-value" style={{ left: p(value) }}>
          <span className={`rl-label ${flipValue ? "rl-left" : ""}`}>value {money(value, { compact: false })}</span>
        </span>
        <span className="rl-mark rl-price" style={{ left: p(price) }}>
          <span className={`rl-label rl-below ${flipPrice ? "rl-left" : ""}`}>price {money(price, { compact: false })}</span>
        </span>
      </div>
      <div className="rl-caption">
        Shaded: the range from the sensitivity table, {money(lo, { compact: false })} to {money(hi, { compact: false })}
      </div>
    </div>
  );
}

/* ---------- Sensitivity table ---------- */

export function SensitivityTable({ grid, price }: { grid: SensitivityGrid; price: number }) {
  return (
    <div className="sens-wrap">
      <table className="sens">
        <caption className="sr-only">Value per share by discount rate and terminal growth</caption>
        <thead>
          <tr>
            <th className="sens-corner">
              <span>WACC ↓</span>
              <span>growth →</span>
            </th>
            {grid.terminalGrowths.map((g) => (
              <th key={g} scope="col">{pct(g)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.waccs.map((w, i) => (
            <tr key={w}>
              <th scope="row">{pct(w)}</th>
              {grid.values[i].map((v, j) => {
                const centre = i === 2 && j === 2;
                if (v == null) return <td key={j} className="sens-na">n/a</td>;
                const diff = (v - price) / price;
                const t = Math.min(Math.abs(diff) / 0.6, 1);
                const bg =
                  diff >= 0
                    ? `color-mix(in oklab, var(--good) ${Math.round(6 + t * 34)}%, var(--paper))`
                    : `color-mix(in oklab, var(--bad) ${Math.round(6 + t * 30)}%, var(--paper))`;
                return (
                  <td key={j} style={{ background: bg }} className={centre ? "sens-centre" : undefined}>
                    {v <= 0 ? "≤ 0" : money(v, { compact: false, dp: v >= 1000 ? 0 : 2 })}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sens-key">
        <span className="sw sw-good" /> above today&rsquo;s price <span className="sw sw-bad" /> below it. The outlined
        cell is the base case.
      </p>
    </div>
  );
}

function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) out.push(Math.round(v / step) * step);
  return out;
}
