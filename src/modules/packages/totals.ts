import { chargedPrice } from "@/lib/money";

export type PricedService = {
  costPaise: number;
  salePricePaise: number | null;
  discountedPricePaise: number | null;
  governmentFeeMode: string;
  governmentFeePaise: number | null;
  governmentFeeMinPaise: number | null;
  governmentFeeMaxPaise: number | null;
};

export type PackageLine = {
  quantity: number;
  service: PricedService;
};

export function packageTotals(lines: PackageLine[]) {
  let totalCostPaise = 0;
  let totalSalePaise = 0;
  let totalDiscountedPaise = 0;
  let totalGovernmentPaise = 0;
  const governmentNotes: string[] = [];

  for (const line of lines) {
    const qty = line.quantity || 1;
    totalCostPaise += line.service.costPaise * qty;
    totalSalePaise += (line.service.salePricePaise ?? 0) * qty;
    totalDiscountedPaise += chargedPrice(line.service.salePricePaise, line.service.discountedPricePaise) * qty;
    if (line.service.governmentFeeMode === "FIXED" && line.service.governmentFeePaise) {
      totalGovernmentPaise += line.service.governmentFeePaise * qty;
    } else if (line.service.governmentFeeMode === "RANGE") {
      governmentNotes.push(
        `Range ${line.service.governmentFeeMinPaise ?? 0}-${line.service.governmentFeeMaxPaise ?? 0}`,
      );
    } else if (line.service.governmentFeeMode === "NOT_ENTERED" || line.service.governmentFeeMode === "PAY_LATER") {
      governmentNotes.push("Government fee not entered or payable later");
    }
  }

  return {
    totalCostPaise,
    totalSalePaise,
    totalDiscountedPaise,
    totalGovernmentPaise,
    governmentNotes,
  };
}
