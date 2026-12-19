import type { PackageTierCode, PublishStatus } from "@prisma/client";

export function isStorefrontPackage(pkg: {
  status: PublishStatus | string;
  finalPricePaise: number | null;
  tier: PackageTierCode | string;
  technoEnabled: boolean;
}) {
  if (pkg.status !== "PUBLISHED" || pkg.finalPricePaise == null) return false;
  if (pkg.tier === "ULTIMATE_TECHNO" && !pkg.technoEnabled) return false;
  return true;
}

export const storefrontPackageWhere = {
  status: "PUBLISHED" as const,
  finalPricePaise: { not: null },
  OR: [{ tier: { not: "ULTIMATE_TECHNO" as const } }, { technoEnabled: true }],
};
