import { NextResponse } from "next/server";
import { ConfigError, NotFoundError } from "@/lib/edgar";
import { loadFundamentals } from "@/lib/load";
import { SAMPLE } from "@/lib/sample";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  const ticker = new URL(req.url).searchParams.get("ticker") ?? "";
  if (ticker.toLowerCase() === "sample") return NextResponse.json(SAMPLE);
  try {
    const data = await loadFundamentals(ticker);
    return NextResponse.json(data, { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong.";
    if (err instanceof ConfigError) return NextResponse.json({ error: message, setup: true }, { status: 503 });
    if (err instanceof NotFoundError) return NextResponse.json({ error: message }, { status: 404 });
    console.error(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
