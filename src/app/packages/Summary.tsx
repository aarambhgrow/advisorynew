import { formatInr } from "@/lib/money";
import { summariseCheckout } from "@/modules/pricing/engine";

export function Summary({ totals, pending }: { totals: ReturnType<typeof summariseCheckout>; pending: boolean }) {
  return <div className="space-y-3 border-t pt-5 text-sm tabular-nums" aria-live="polite">
    <p className="flex justify-between">Professional fees <span>{formatInr(totals.professionalPaise)}</span></p>
    <p className="flex justify-between">GST <span>{formatInr(totals.gstPaise)}</span></p>
    <p className="flex justify-between">Fixed government fees <span>{formatInr(totals.governmentPaise)}</span></p>
    <p className="flex flex-wrap justify-between border-t pt-4 text-xl font-bold text-primary">Estimated total <span>{formatInr(totals.payablePaise)}</span></p>
    {pending && <p className="text-muted-foreground">Additional government fees may apply once confirmed.</p>}
  </div>;
}
