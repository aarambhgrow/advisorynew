import { inr } from "@/lib/client";

export function PricingBreakdown({
  professionalPaise,
  governmentPaise,
  gstPaise,
  discountPaise,
  payablePaise,
  costPaise,
}: {
  professionalPaise: number;
  governmentPaise: number;
  gstPaise: number;
  discountPaise?: number;
  payablePaise: number;
  costPaise?: number;
}) {
  return (
    <dl className="space-y-2 text-sm">
      {costPaise != null ? <div className="flex justify-between gap-3"><dt>B2B cost</dt><dd>{inr(costPaise)}</dd></div> : null}
      <div className="flex justify-between gap-3"><dt>Professional charges</dt><dd>{inr(professionalPaise)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Government fees</dt><dd>{inr(governmentPaise)}</dd></div>
      <div className="flex justify-between gap-3"><dt>GST</dt><dd>{inr(gstPaise)}</dd></div>
      {discountPaise ? <div className="flex justify-between gap-3"><dt>Discount</dt><dd>{inr(discountPaise)}</dd></div> : null}
      <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold"><dt>Payable</dt><dd>{inr(payablePaise)}</dd></div>
    </dl>
  );
}
