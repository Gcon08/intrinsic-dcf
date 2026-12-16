/**
 * Market data: the things SEC filings can't tell us.
 *  - Price, beta and display name come from Finnhub (free key, 60 calls/minute).
 *  - The risk-free rate is the 10-year Treasury yield, published daily by the
 *    US Treasury as a CSV (no key needed).
 */
import { ConfigError, UpstreamError } from "./edgar";

const FINNHUB = "https://finnhub.io/api/v1";

async function finnhub<T>(path: string): Promise<T> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) throw new ConfigError("FINNHUB_API_KEY is not set. See .env.example.");
  // The key goes in a header, not the URL, so it can't end up in logs or error messages.
  const res = await fetch(`${FINNHUB}${path}`, {
    headers: { "X-Finnhub-Token": key },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401 || res.status === 403) throw new ConfigError("Finnhub rejected the API key.");
  if (res.status === 429) throw new UpstreamError("The price service is busy. Wait a minute and try again.");
  if (!res.ok) throw new UpstreamError("The price service is having trouble right now. Try again in a moment.");
  return (await res.json()) as T;
}

export type MarketSnapshot = {
  price: number | null;
  priceAsOf: string | null;
  beta: number | null;
  name: string | null;
  exchange: string | null;
  currency: string | null;
  sharesOutstanding: number | null;
};

export async function marketSnapshot(ticker: string): Promise<MarketSnapshot> {
  const symbol = encodeURIComponent(ticker.toUpperCase());
  const [quote, profile, metric] = await Promise.all([
    finnhub<{ c: number; t: number }>(`/quote?symbol=${symbol}`),
    finnhub<{ name?: string; exchange?: string; currency?: string; shareOutstanding?: number }>(
      `/stock/profile2?symbol=${symbol}`,
    ).catch(() => ({}) as Record<string, never>),
    finnhub<{ metric?: { beta?: number } }>(`/stock/metric?symbol=${symbol}&metric=all`).catch(
      () => ({}) as Record<string, never>,
    ),
  ]);
  return {
    price: quote?.c ? quote.c : null,
    priceAsOf: quote?.t ? new Date(quote.t * 1000).toISOString() : null,
    beta: typeof metric.metric?.beta === "number" ? metric.metric.beta : null,
    name: profile.name ?? null,
    exchange: profile.exchange ?? null,
    currency: profile.currency ?? null,
    // Finnhub reports shares in millions.
    sharesOutstanding: profile.shareOutstanding ? profile.shareOutstanding * 1e6 : null,
  };
}

let treasuryCache: { at: number; value: { rate: number; asOf: string } | null } | null = null;

/** Latest 10-year par yield from Treasury's daily yield curve CSV. Returns null on any failure. */
export async function tenYearYield(): Promise<{ rate: number; asOf: string } | null> {
  if (treasuryCache && Date.now() - treasuryCache.at < 6 * 3600_000) return treasuryCache.value;
  const now = new Date();
  const months = [0, 1].map((back) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  let value: { rate: number; asOf: string } | null = null;
  for (const ym of months) {
    try {
      const url =
        `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/all/${ym}` +
        `?type=daily_treasury_yield_curve&field_tdr_date_value_month=${ym}&page&_format=csv`;
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (!res.ok) continue;
      value = parseTreasuryCsv(await res.text());
      if (value) break;
    } catch {
      // fall through to the next month, then to the hard-coded fallback
    }
  }
  treasuryCache = { at: Date.now(), value };
  return value;
}

export function parseTreasuryCsv(csv: string): { rate: number; asOf: string } | null {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const header = lines[0].split(",").map((h) => h.replace(/"/g, "").trim());
  const col = header.indexOf("10 Yr");
  if (col < 0) return null;
  // Rows are newest first.
  for (const line of lines.slice(1)) {
    const cells = line.split(",").map((c) => c.replace(/"/g, "").trim());
    const rate = Number(cells[col]);
    if (Number.isFinite(rate) && rate > 0) {
      const [m, d, y] = cells[0].split("/");
      const asOf = y && m && d ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : cells[0];
      return { rate: Math.round(rate * 100) / 10000, asOf };
    }
  }
  return null;
}
