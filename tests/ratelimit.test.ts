import { describe, expect, it } from "vitest";
import { clientKey, makeThrottle, overLimit } from "@/lib/ratelimit";

describe("overLimit", () => {
  it("allows up to the limit in a window, then asks the caller to wait", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(overLimit("a", 3, 60_000, t)).toBe(0);
    expect(overLimit("a", 3, 60_000, t + 1000)).toBe(59);
    expect(overLimit("b", 3, 60_000, t + 1000)).toBe(0);
    expect(overLimit("a", 3, 60_000, t + 60_000)).toBe(0);
  });
});

describe("clientKey", () => {
  it("uses the first forwarded address", () => {
    const req = new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } });
    expect(clientKey(req)).toBe("1.2.3.4");
  });
});

describe("makeThrottle", () => {
  it("spaces calls out", async () => {
    const wait = makeThrottle(20);
    const start = Date.now();
    await Promise.all([wait(), wait(), wait(), wait()]);
    expect(Date.now() - start).toBeGreaterThanOrEqual(140);
  });
});
