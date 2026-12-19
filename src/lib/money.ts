export function rupeesToPaise(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}

export function paiseToRupees(paise: number | null | undefined) {
  if (paise === null || paise === undefined) return null;
  return paise / 100;
}

export function formatInr(paise: number | null | undefined) {
  if (paise === null || paise === undefined) return "Not set";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export function governmentFeeLabel(service: {
  governmentFeeMode: string;
  governmentFeePaise: number | null;
  governmentFeeMinPaise?: number | null;
  governmentFeeMaxPaise?: number | null;
}) {
  if (service.governmentFeeMode === "FIXED") return formatInr(service.governmentFeePaise);
  if (service.governmentFeeMode === "RANGE") return `${formatInr(service.governmentFeeMinPaise)} to ${formatInr(service.governmentFeeMaxPaise)}`;
  if (service.governmentFeeMode === "PAY_LATER") return "Payable later";
  return "Shown separately when confirmed";
}

export function chargedPrice(salePricePaise: number | null | undefined, discountedPricePaise: number | null | undefined) {
  if (discountedPricePaise !== null && discountedPricePaise !== undefined) return discountedPricePaise;
  return salePricePaise ?? 0;
}

export function gstOn(amountPaise: number, gstRateBps: number, treatment: string) {
  if (treatment === "EXEMPT") return 0;
  if (treatment === "INCLUSIVE") {
    return Math.round(amountPaise - amountPaise / (1 + gstRateBps / 10000));
  }
  return Math.round((amountPaise * gstRateBps) / 10000);
}
