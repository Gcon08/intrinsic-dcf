import { describe, expect, it } from "vitest";
import { extract, sharesOutstanding, type CompanyFacts } from "@/lib/edgar";
import { parseTreasuryCsv } from "@/lib/market";

const fy = (start: string, end: string, val: number, filed: string, form = "10-K") => ({ start, end, val, filed, form, accn: filed });
const inst = (end: string, val: number, filed: string, form = "10-Q") => ({ end, val, filed, form, accn: filed });

const facts: CompanyFacts = {
  cik: 1,
  entityName: "Example Corp",
  facts: {
    dei: {
      EntityCommonStockSharesOutstanding: {
        units: {
          shares: [
            inst("2024-01-20", 900, "2024-02-01", "10-K"),
            // two share classes reported on the latest cover page
            inst("2024-10-20", 600, "2024-11-01", "10-Q"),
            inst("2024-10-20", 400, "2024-11-01", "10-Q"),
          ],
        },
      },
    } as never,
    "us-gaap": {
      // Company switched revenue tags in 2023
      Revenues: { units: { USD: [fy("2021-01-01", "2021-12-31", 100, "2022-02-01"), fy("2022-01-01", "2022-12-31", 110, "2023-02-01")] } },
      RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [fy("2023-01-01", "2023-12-31", 125, "2024-02-01")] } },
      NetCashProvidedByUsedInOperatingActivities: {
        units: {
          USD: [
            fy("2021-01-01", "2021-12-31", 30, "2022-02-01"),
            fy("2022-01-01", "2022-12-31", 33, "2023-02-01"),
            // restated in the next year's 10-K: the later filing wins
            fy("2022-01-01", "2022-12-31", 34, "2024-02-01"),
            fy("2023-01-01", "2023-12-31", 40, "2024-02-01"),
            // a quarter should be ignored
            fy("2023-10-01", "2023-12-31", 12, "2024-02-01"),
            // a 10-Q year-to-date figure should be ignored
            fy("2024-01-01", "2024-09-30", 31, "2024-11-01", "10-Q"),
          ],
        },
      },
      PaymentsToAcquirePropertyPlantAndEquipment: {
        units: { USD: [fy("2021-01-01", "2021-12-31", 5, "2022-02-01"), fy("2022-01-01", "2022-12-31", 6, "2023-02-01"), fy("2023-01-01", "2023-12-31", 7, "2024-02-01")] },
      },
      CashAndCashEquivalentsAtCarryingValue: { units: { USD: [inst("2023-12-31", 20, "2024-02-01", "10-K"), inst("2024-09-30", 22, "2024-11-01")] } },
      MarketableSecuritiesCurrent: { units: { USD: [inst("2024-09-30", 8, "2024-11-01")] } },
      LongTermDebtNoncurrent: { units: { USD: [inst("2024-09-30", 50, "2024-11-01")] } },
      LongTermDebtCurrent: { units: { USD: [inst("2024-09-30", 5, "2024-11-01")] } },
      // stale tag from an older balance sheet: must not leak into the latest date
      CommercialPaper: { units: { USD: [inst("2022-12-31", 99, "2023-02-01", "10-K")] } },
    },
  },
};

describe("EDGAR extraction", () => {
  const ex = extract(facts);

  it("keeps full fiscal years only and prefers the latest filing", () => {
    expect(ex.history.map((r) => r.year)).toEqual([2021, 2022, 2023]);
    expect(ex.history.map((r) => r.operatingCashFlow)).toEqual([30, 34, 40]);
  });

  it("merges revenue across tag changes", () => {
    expect(ex.history.map((r) => r.revenue)).toEqual([100, 110, 125]);
  });

  it("builds cash and debt from the latest balance sheet only", () => {
    expect(ex.balanceSheetDate).toBe("2024-09-30");
    expect(ex.cash).toBe(30);
    expect(ex.totalDebt).toBe(55);
  });

  it("sums share classes from the latest cover page", () => {
    expect(sharesOutstanding(facts)).toEqual({ shares: 1000, asOf: "2024-10-20" });
  });
});

describe("Treasury CSV", () => {
  it("reads the newest 10-year yield", () => {
    const csv = `Date,"1 Mo","2 Mo","3 Mo","10 Yr","30 Yr"\n12/11/2026,4.20,4.18,4.15,4.88,5.01\n12/10/2026,4.21,4.19,4.16,4.86,5.00`;
    expect(parseTreasuryCsv(csv)).toEqual({ rate: 0.0488, asOf: "2026-12-11" });
  });
});

import { secSymbol } from "@/lib/edgar";

describe("ticker normalisation", () => {
  it("maps share-class spellings to the SEC's dash form", () => {
    expect(secSymbol("brk.b")).toBe("BRK-B");
    expect(secSymbol(" BRK/B ")).toBe("BRK-B");
    expect(secSymbol("BF-B")).toBe("BF-B");
    expect(secSymbol("aapl")).toBe("AAPL");
  });
});

describe("debt reported only annually", () => {
  it("falls back to the latest 10-K debt figure when the 10-Q doesn't tag it", () => {
    const f: CompanyFacts = {
      cik: 2,
      entityName: "Annual Debt Co",
      facts: {
        "us-gaap": {
          NetCashProvidedByUsedInOperatingActivities: { units: { USD: [fy("2022-01-01", "2022-12-31", 10, "2023-02-01"), fy("2023-01-01", "2023-12-31", 12, "2024-02-01")] } },
          CashAndCashEquivalentsAtCarryingValue: { units: { USD: [inst("2023-12-31", 5, "2024-02-01", "10-K"), inst("2024-06-30", 6, "2024-08-01")] } },
          LongTermDebt: { units: { USD: [inst("2023-12-31", 40, "2024-02-01", "10-K")] } },
        },
      },
    };
    const ex = extract(f);
    expect(ex.balanceSheetDate).toBe("2024-06-30");
    expect(ex.cash).toBe(6);
    expect(ex.totalDebt).toBe(40);
    expect(ex.notes.join(" ")).toMatch(/2023-12-31/);
  });
});
