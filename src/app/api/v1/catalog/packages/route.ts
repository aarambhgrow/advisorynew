import { jsonOk } from "@/lib/http";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publicPackage } from "@/modules/catalog/public";

export async function GET() {
  const industries = await prisma.industry.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: {
      packages: {
        where: { status: "PUBLISHED", finalPricePaise: { not: null }, OR: [{ tier: { not: "ULTIMATE_TECHNO" } }, { technoEnabled: true }] },
        include: { items: { include: { service: true } }, industry: true },
      },
    },
  });
  const cs = await prisma.package.findMany({
    where: { kind: "CS_COMPLIANCE", status: "PUBLISHED", finalPricePaise: { not: null } },
    include: { items: { include: { service: true } }, industry: true },
  });
  return await jsonOk({
    industries: await Promise.all(
      industries.map(async (industry) => ({
        ...industry,
        packages: await Promise.all(industry.packages.map((pkg) => publicPackage(pkg))),
      })),
    ),
    csPackages: await Promise.all(cs.map((pkg) => publicPackage(pkg))),
  });
}
