import { NextResponse } from "next/server";
import { searchTickers } from "@/lib/edgar";
import { clientKey, overLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // Company names and tickers are short; anything longer is not a real search.
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
  // The search box asks as you type, so this limit is generous.
  if (overLimit(`search:${clientKey(req)}`, 120, 60_000)) return NextResponse.json([], { status: 429 });
  try {
    return NextResponse.json(await searchTickers(q));
  } catch {
    // Suggestions are a convenience; never block the search box on them.
    return NextResponse.json([]);
  }
}
