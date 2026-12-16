import { NextResponse } from "next/server";
import { ConfigError, NotFoundError, UpstreamError } from "@/lib/edgar";
import { loadFundamentals } from "@/lib/load";
import { clientKey, overLimit } from "@/lib/ratelimit";
import { SAMPLE } from "@/lib/sample";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const ticker = (new URL(req.url).searchParams.get("ticker") ?? "").slice(0, 16);
  if (ticker.toLowerCase() === "sample") return NextResponse.json(SAMPLE);

  // Each lookup costs up to 3 Finnhub calls and 2 SEC calls; keep one visitor to 20 a minute.
  const wait = overLimit(`valuation:${clientKey(req)}`, 20, 60_000);
  if (wait) {
    return NextResponse.json(
      { error: `Too many lookups in a short time. Try again in ${wait} seconds.` },
      { status: 429, headers: { ...noStore, "Retry-After": String(wait) } },
    );
  }

  try {
    const data = await loadFundamentals(ticker);
    return NextResponse.json(data, { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" } });
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(err.message);
      // Say that setup is incomplete without telling visitors which secret is missing.
      return NextResponse.json(
        { error: "Live data isn't set up on this server yet.", setup: true },
        { status: 503, headers: noStore },
      );
    }
    if (err instanceof NotFoundError) return NextResponse.json({ error: err.message }, { status: 404, headers: noStore });
    if (err instanceof UpstreamError) return NextResponse.json({ error: err.message }, { status: 502, headers: noStore });
    // Anything else could carry internal details (URLs, stack text); log it, show a plain message.
    console.error(err);
    return NextResponse.json(
      { error: "Something went wrong reading the data. Try again in a moment." },
      { status: 502, headers: noStore },
    );
  }
}
