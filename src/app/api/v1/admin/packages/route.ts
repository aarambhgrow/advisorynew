import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, hasPermission } from "@/lib/rbac";
import { packageTotals } from "@/modules/packages/totals";
import { writeAudit } from "@/lib/audit";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "packages.view");
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams, { sort: "name" });
    const status = url.searchParams.get("status") || "";
    const tier = url.searchParams.get("tier") || "";
    const id = url.searchParams.get("id") || "";
    let packages = await prisma.package.findMany({
      include: { industry: true, items: { include: { service: true } } },
      orderBy: { name: "asc" },
    });
    if (id) packages = packages.filter((pkg) => pkg.id === id);
    packages = packages.filter((pkg) => (!status || pkg.status === status) && (!tier || pkg.tier === tier) && matchesQuery([pkg.name, pkg.slug, pkg.tier, pkg.status, pkg.industry?.name], query.q));
    packages = sortRows(packages, { ...query, direction: url.searchParams.get("direction") === "desc" ? "desc" : "asc" }, {
      name: (pkg) => pkg.name,
      status: (pkg) => pkg.status,
      finalPricePaise: (pkg) => pkg.finalPricePaise,
    });
    const page = paginateRows(packages, query);
    const mapPackage = (pkg: (typeof packages)[number]) => {
      const totals = packageTotals(pkg.items.map((item) => ({ quantity: item.quantity, service: item.service })));
      return {
        ...pkg,
        totals: {
          ...totals,
          totalCostPaise: canSeeCost ? totals.totalCostPaise : undefined,
        },
        items: pkg.items.map((item) => ({
          ...item,
          service: { ...item.service, costPaise: canSeeCost ? item.service.costPaise : undefined },
        })),
      };
    };
    return await jsonOk({
      services: (await prisma.service.findMany({ orderBy: { name: "asc" } })).map((service) => ({
        ...service,
        costPaise: canSeeCost ? service.costPaise : undefined,
      })),
      industries: await prisma.industry.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true } }),
      packages: page.rows.map(mapPackage),
      canSeeCost,
      ...listMeta(query, page.total),
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "packages.edit");
    const body = z.object({
      id: z.string().optional(),
      name: z.string().min(2),
      slug: z.string().min(2),
      kind: z.enum(["INDUSTRY", "CS_COMPLIANCE", "CUSTOM"]),
      tier: z.enum(["BASIC", "GROWTH", "ULTIMATE", "ULTIMATE_TECHNO", "CUSTOM", "CS"]),
      industryId: z.string().nullable().optional(),
      description: z.string().optional(),
      finalPricePaise: z.number().int().nullable().optional(),
      status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
      technoEnabled: z.boolean().optional(),
      gstRateBps: z.number().int().optional(),
      gstTreatment: z.enum(["EXCLUSIVE", "INCLUSIVE", "EXEMPT"]).optional(),
      referencePriceNote: z.string().nullable().optional(),
      imageAssetId: z.string().nullable().optional(),
      items: z.array(z.object({ serviceId: z.string(), quantity: z.number().int().positive() })),
    }).parse(await request.json());

    const serviceIds = body.items.map((item) => item.serviceId);
    const services = await prisma.service.findMany({ where: { id: { in: serviceIds } } });
    if (services.length !== new Set(serviceIds).size) {
      return await jsonOk({ error: "Packages can include only existing catalogue services" }, { status: 400 });
    }
    if (body.status === "PUBLISHED" && (body.finalPricePaise == null || body.items.length === 0)) {
      return await jsonOk({ error: "A package needs services and a final package price before publishing" }, { status: 400 });
    }

    const existing = body.id ? await prisma.package.findUnique({ where: { id: body.id } }) : null;
    const data = {
      name: body.name,
      slug: body.slug,
      kind: body.kind,
      tier: body.tier,
      industryId: body.industryId ?? existing?.industryId ?? null,
      description: body.description || existing?.description || "",
      eligibility: existing?.eligibility || "",
      terms: existing?.terms || "",
      inclusionsNote: services.map((service) => service.name).join("; "),
      finalPricePaise: body.finalPricePaise ?? existing?.finalPricePaise ?? null,
      gstRateBps: body.gstRateBps ?? existing?.gstRateBps ?? 1800,
      gstTreatment: body.gstTreatment ?? existing?.gstTreatment ?? "EXCLUSIVE",
      referencePriceNote: body.referencePriceNote === undefined ? existing?.referencePriceNote ?? null : body.referencePriceNote,
      imageAssetId: body.imageAssetId === undefined ? existing?.imageAssetId ?? null : body.imageAssetId,
      status: body.status ?? existing?.status ?? "DRAFT",
      technoEnabled: body.technoEnabled ?? existing?.technoEnabled ?? false,
    };
    const pkg = body.id ? await prisma.package.update({ where: { id: body.id }, data }) : await prisma.package.create({ data });
    await prisma.packageService.deleteMany({ where: { packageId: pkg.id } });
    for (const item of body.items) {
      await prisma.packageService.create({ data: { packageId: pkg.id, serviceId: item.serviceId, quantity: item.quantity } });
    }
    const saved = await prisma.package.findUniqueOrThrow({ where: { id: pkg.id }, include: { items: { include: { service: true } } } });
    if (pkg.imageAssetId) {
      await prisma.mediaUsage.create({ data: { assetId: pkg.imageAssetId, usageType: "PACKAGE_IMAGE", refId: pkg.id } });
    }
    await writeAudit({
      actorId: user.id,
      action: "package.save",
      entityType: "Package",
      entityId: pkg.id,
      before: existing ? { finalPricePaise: existing.finalPricePaise, gstTreatment: existing.gstTreatment, status: existing.status } : null,
      after: { finalPricePaise: pkg.finalPricePaise, gstTreatment: pkg.gstTreatment, status: pkg.status },
    });
    const totals = packageTotals(saved.items.map((item) => ({ quantity: item.quantity, service: item.service })));
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    return await jsonOk({
      package: saved,
      totals: { ...totals, totalCostPaise: canSeeCost ? totals.totalCostPaise : undefined },
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}
