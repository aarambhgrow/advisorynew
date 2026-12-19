import { chargedPrice, gstOn } from "@/lib/money";
import { packageTotals, type PricedService } from "@/modules/packages/totals";

export type CheckoutLineInput = {
  title: string;
  quantity: number;
  service?: PricedService & { gstRateBps: number; gstTreatment: string };
  packageFinalPricePaise?: number | null;
  packageGstRateBps?: number;
  packageGstTreatment?: string;
  packageServices?: { quantity: number; service: PricedService & { gstRateBps: number; gstTreatment: string } }[];
};

export function priceCheckoutLine(line: CheckoutLineInput) {
  if (line.packageServices) {
    const totals = packageTotals(line.packageServices);
    const charged = line.packageFinalPricePaise ?? 0;
    const gst = gstOn(charged, line.packageGstRateBps ?? 1800, line.packageGstTreatment ?? "EXCLUSIVE");
    const governmentCollectNow = totals.totalGovernmentPaise;
    return {
      chargedPricePaise: charged,
      salePricePaise: totals.totalSalePaise,
      discountedPricePaise: totals.totalDiscountedPaise,
      governmentFeePaise: governmentCollectNow,
      governmentLater: totals.governmentNotes.length > 0,
      costPaise: totals.totalCostPaise,
      gstPaise: gst,
      professionalPayablePaise: (line.packageGstTreatment === "INCLUSIVE" ? charged - gst : charged) ,
    };
  }

  const service = line.service!;
  const charged = chargedPrice(service.salePricePaise, service.discountedPricePaise) * line.quantity;
  const gst = gstOn(charged, service.gstRateBps, service.gstTreatment);
  const government =
    service.governmentFeeMode === "FIXED" ? (service.governmentFeePaise ?? 0) * line.quantity : 0;
  return {
    chargedPricePaise: charged,
    salePricePaise: (service.salePricePaise ?? 0) * line.quantity,
    discountedPricePaise: service.discountedPricePaise,
    governmentFeePaise: government,
    governmentLater: service.governmentFeeMode !== "FIXED",
    costPaise: service.costPaise * line.quantity,
    gstPaise: gst,
    professionalPayablePaise: service.gstTreatment === "INCLUSIVE" ? charged - gst : charged,
  };
}

export function summariseCheckout(
  lines: ReturnType<typeof priceCheckoutLine>[],
  couponDiscountPaise = 0,
) {
  const professionalPaise = lines.reduce((sum, line) => sum + line.professionalPayablePaise, 0);
  const governmentPaise = lines.reduce((sum, line) => sum + line.governmentFeePaise, 0);
  const gstPaise = lines.reduce((sum, line) => sum + line.gstPaise, 0);
  const discountPaise = Math.min(couponDiscountPaise, professionalPaise);
  const payablePaise = professionalPaise - discountPaise + gstPaise + governmentPaise;
  return { professionalPaise, governmentPaise, gstPaise, discountPaise, payablePaise };
}
