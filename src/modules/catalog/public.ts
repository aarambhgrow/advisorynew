import type { Package, Service } from "@prisma/client";
import { prisma } from "@/lib/db";
import { packageTotals } from "@/modules/packages/totals";

export function publicService(service: Service) {
  return {
    id: service.id,
    name: service.name,
    slug: service.slug,
    shortDescription: service.shortDescription,
    fullDescription: service.fullDescription,
    whoNeeds: service.whoNeeds,
    included: service.included,
    requiredDocuments: service.requiredDocuments,
    processSteps: service.processSteps,
    preparationTime: service.preparationTime,
    governmentDisclaimer: service.governmentDisclaimer,
    faqs: service.faqsJson,
    terms: service.terms,
    applicability: service.applicability,
    salePricePaise: service.salePricePaise,
    discountedPricePaise: service.discountedPricePaise,
    governmentFeeMode: service.governmentFeeMode,
    governmentFeePaise: service.governmentFeePaise,
    governmentFeeMinPaise: service.governmentFeeMinPaise,
    governmentFeeMaxPaise: service.governmentFeeMaxPaise,
    governmentFeeNote: service.governmentFeeNote,
    gstRateBps: service.gstRateBps,
    gstTreatment: service.gstTreatment,
    categoryId: service.categoryId,
  };
}

export async function publicPackage(pkg: Package & { items: { quantity: number; service: Service }[]; industry?: { name: string; slug: string } | null }) {
  const totals = packageTotals(pkg.items.map((item) => ({ quantity: item.quantity, service: item.service })));
  return {
    id: pkg.id,
    name: pkg.name,
    slug: pkg.slug,
    kind: pkg.kind,
    tier: pkg.tier,
    description: pkg.description,
    eligibility: pkg.eligibility,
    terms: pkg.terms,
    finalPricePaise: pkg.finalPricePaise,
    gstRateBps: pkg.gstRateBps,
    gstTreatment: pkg.gstTreatment,
    industry: pkg.industry,
    services: pkg.items.map((item) => ({
      quantity: item.quantity,
      ...publicService(item.service),
    })),
    totals: {
      totalSalePaise: totals.totalSalePaise,
      totalDiscountedPaise: totals.totalDiscountedPaise,
      totalGovernmentPaise: totals.totalGovernmentPaise,
      governmentNotes: totals.governmentNotes,
    },
  };
}

export async function listPublishedServices() {
  return prisma.service.findMany({
    where: { status: "PUBLISHED", salePricePaise: { not: null } },
    include: { category: true },
    orderBy: { name: "asc" },
  });
}
