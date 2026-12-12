import { NextResponse } from "next/server";
import { searchTickers } from "@/lib/edgar";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  try {
    return NextResponse.json(await searchTickers(q));
  } catch {
    // Suggestions are a convenience; never block the search box on them.
    return NextResponse.json([]);
  }
}
