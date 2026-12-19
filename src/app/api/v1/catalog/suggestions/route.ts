import { prisma } from "@/lib/db";
import { storefrontPackageWhere } from "@/lib/storefront";

export async function GET(request: Request) {
  const category = new URL(request.url).searchParams.get("category");
  const select = { name: true, slug: true };
  const [packages, services] = await Promise.all([
    category ? [] : prisma.package.findMany({ where: storefrontPackageWhere, select, orderBy: { name: "asc" } }),
    prisma.service.findMany({
      where: { status: "PUBLISHED", salePricePaise: { not: null }, ...(category ? { category: {slug: category} } : {}) },
      select, orderBy: { name: "asc" },
    }),
  ]);
  return Response.json([
    ...packages.map(p => ({ name: p.name, kind: "Package", href: "/packages/item/" + p.slug })),
    ...services.map(s => ({ name: s.name, kind: "Service", href: "/services/" + s.slug })),
  ]);
}
