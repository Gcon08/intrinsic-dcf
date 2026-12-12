"use client";

import { useEffect, useState } from "react";

/**
 * An editable assumption. Values are stored as decimals (0.08) but shown and
 * typed as percentages (8.0) unless `unit` is "x" (plain number, e.g. beta).
 */
export default function Control({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit = "%",
  note,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: "%" | "x";
  note?: string;
}) {
  const scale = unit === "%" ? 100 : 1;
  const dp = unit === "%" ? (step * 100 < 0.1 ? 2 : 1) : 2;
  const [draft, setDraft] = useState((value * scale).toFixed(dp));
  useEffect(() => setDraft((value * scale).toFixed(dp)), [value, scale, dp]);

  const commit = (raw: string) => {
    const n = Number(raw);
    if (Number.isFinite(n)) onChange(n / scale);
    else setDraft((value * scale).toFixed(dp));
  };

  return (
    <div className="control">
      <div className="control-head">
        <span className="control-label">{label}</span>
        <span className="control-value">
          <input
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && commit((e.target as HTMLInputElement).value)}
            aria-label={label}
            style={{ width: `${Math.max(draft.length, 3) + 0.5}ch` }}
          />
          {unit === "%" && <span className="control-unit">%</span>}
        </span>
      </div>
      <input
        type="range"
        min={min * scale}
        max={max * scale}
        step={step * scale}
        value={Math.min(max, Math.max(min, value)) * scale}
        onChange={(e) => onChange(Number(e.target.value) / scale)}
        aria-label={`${label} slider`}
      />
      {note && <p className="control-note">{note}</p>}
    </div>
  );
}
