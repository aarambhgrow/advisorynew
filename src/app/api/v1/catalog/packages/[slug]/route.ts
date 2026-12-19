import { jsonOk } from "@/lib/http";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publicPackage } from "@/modules/catalog/public";

export async function GET(_: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const pkg = await prisma.package.findFirst({
    where: { slug, status: "PUBLISHED", finalPricePaise: { not: null } },
    include: { items: { include: { service: true } }, industry: true },
  });
  if (!pkg || (pkg.tier === "ULTIMATE_TECHNO" && !pkg.technoEnabled)) return await jsonOk({ error: "Package not found" }, { status: 404 });
  return await jsonOk({ package: await publicPackage(pkg) });
}
