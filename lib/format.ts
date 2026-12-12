export function money(x: number | null | undefined, opts: { compact?: boolean; dp?: number } = {}): string {
  if (x == null || !Number.isFinite(x)) return "—";
  const { compact = true, dp } = opts;
  const sign = x < 0 ? "−" : "";
  const a = Math.abs(x);
  if (!compact) return `${sign}$${a.toLocaleString("en-US", { minimumFractionDigits: dp ?? 2, maximumFractionDigits: dp ?? 2 })}`;
  if (a >= 1e12) return `${sign}$${(a / 1e12).toFixed(dp ?? 2)}T`;
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(dp ?? 1)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(dp ?? 0)}M`;
  return `${sign}$${a.toFixed(dp ?? 2)}`;
}

/** Numbers in a statement table: billions with one decimal, negatives in parentheses like an accountant would. */
export function billions(x: number | null | undefined): string {
  if (x == null || !Number.isFinite(x)) return "—";
  const v = (Math.abs(x) / 1e9).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return x < 0 ? `(${v})` : v;
}

export function pct(x: number | null | undefined, dp = 1): string {
  if (x == null || !Number.isFinite(x)) return "—";
  const v = (x * 100).toFixed(dp);
  return `${x < 0 ? "−" : ""}${v.replace("-", "")}%`;
}

export function signedPct(x: number, dp = 0): string {
  const v = Math.abs(x * 100).toFixed(dp);
  return `${x >= 0 ? "+" : "−"}${v}%`;
}

export function shares(x: number): string {
  if (x >= 1e9) return `${(x / 1e9).toFixed(2)}B`;
  if (x >= 1e6) return `${(x / 1e6).toFixed(1)}M`;
  return x.toLocaleString("en-US");
}

export function longDate(iso: string | null): string {
  if (!iso || iso === "sample") return "sample";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
