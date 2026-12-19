import { describe, expect, it } from "vitest";
import { chargedPrice, gstOn } from "../src/lib/money";
import { packageTotals } from "../src/modules/packages/totals";
import { priceCheckoutLine, summariseCheckout } from "../src/modules/pricing/engine";
import { canDelegate } from "../src/lib/rbac";
import { laterGovernmentDue } from "../src/modules/checkout/service";

describe("pricing", () => {
  it("uses discounted price when present and keeps government fee separate", () => {
    const line = priceCheckoutLine({
      title: "GST registration",
      quantity: 1,
      service: {
        costPaise: 40000,
        salePricePaise: 149900,
        discountedPricePaise: 129900,
        governmentFeeMode: "NOT_ENTERED",
        governmentFeePaise: null,
        governmentFeeMinPaise: null,
        governmentFeeMaxPaise: null,
        gstRateBps: 1800,
        gstTreatment: "EXCLUSIVE",
      },
    });
    expect(line.chargedPricePaise).toBe(129900);
    expect(line.governmentFeePaise).toBe(0);
    expect(line.governmentLater).toBe(true);
    expect(line.gstPaise).toBe(gstOn(129900, 1800, "EXCLUSIVE"));
  });

  it("totals package charges and uses the admin final package price", () => {
    const services = [
      { quantity: 1, service: { costPaise: 50000, salePricePaise: 79900, discountedPricePaise: null, governmentFeeMode: "NOT_ENTERED", governmentFeePaise: null, governmentFeeMinPaise: null, governmentFeeMaxPaise: null, gstRateBps: 1800, gstTreatment: "EXCLUSIVE" } },
      { quantity: 1, service: { costPaise: 140000, salePricePaise: 149900, discountedPricePaise: 139900, governmentFeeMode: "FIXED", governmentFeePaise: 10000, governmentFeeMinPaise: null, governmentFeeMaxPaise: null, gstRateBps: 1800, gstTreatment: "EXCLUSIVE" } },
    ];
    const totals = packageTotals(services);
    expect(totals.totalCostPaise).toBe(190000);
    expect(totals.totalSalePaise).toBe(229800);
    expect(totals.totalDiscountedPaise).toBe(219800);
    expect(totals.totalGovernmentPaise).toBe(10000);
    const line = priceCheckoutLine({
      title: "Food Basic",
      quantity: 1,
      packageFinalPricePaise: 499900,
      packageServices: services,
    });
    expect(line.chargedPricePaise).toBe(499900);
    expect(summariseCheckout([line]).payablePaise).toBe(499900 + line.gstPaise + 10000);
  });

  it("does not treat a missing sale price as a charged amount", () => {
    expect(chargedPrice(null, null)).toBe(0);
  });
});

describe("later government due", () => {
  it("multiplies package RANGE fees by package and cart quantity and waits to enter pay-later amounts", () => {
    const due = laterGovernmentDue({
      items: [
        { quantity: 2, service: { governmentFeeMode: "RANGE", governmentFeeMinPaise: 200000 } },
        { quantity: 1, service: { governmentFeeMode: "NOT_ENTERED", governmentFeeMinPaise: null } },
        { quantity: 1, service: { governmentFeeMode: "PAY_LATER", governmentFeeMinPaise: null } },
        {
          quantity: 3,
          package: {
            items: [
              { quantity: 2, service: { governmentFeeMode: "RANGE", governmentFeeMinPaise: 10000 } },
              { quantity: 1, service: { governmentFeeMode: "FIXED", governmentFeeMinPaise: null } },
            ],
          },
        },
      ],
    });
    expect(due).toBe(200000 * 2 + 10000 * 2 * 3);
  });
});

describe("rbac delegation", () => {
  it("blocks granting a permission the actor does not hold", () => {
    expect(canDelegate(new Set(["orders.view"]), ["orders.view", "refunds.financial"], false)).toBe(false);
    expect(canDelegate(new Set(["orders.view"]), ["orders.view"], false)).toBe(true);
  });
});
