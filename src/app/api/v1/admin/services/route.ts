import { saveServiceImage } from "@/modules/storage/service-image";
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, hasPermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "services.view");
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams, { sort: "name" });
    const category = url.searchParams.get("category") || "";
    const status = url.searchParams.get("status") || "";
    const pricing = url.searchParams.get("pricing") || "";
    const id = url.searchParams.get("id") || "";
    let services = await prisma.service.findMany({ include: { category: true }, orderBy: { name: "asc" } });
    if (id) services = services.filter((service) => service.id === id);
    services = services.filter((service) => {
      if (category && service.categoryId !== category && service.category.slug !== category) return false;
      if (status && service.status !== status) return false;
      if (pricing === "priced" && service.salePricePaise == null) return false;
      if (pricing === "unpriced" && service.salePricePaise != null) return false;
      return matchesQuery([service.name, service.slug, service.category.name, service.status], query.q);
    });
    const summary = {
      total: services.length,
      published: services.filter((service) => service.status === "PUBLISHED").length,
      draft: services.filter((service) => service.status === "DRAFT").length,
      archived: services.filter((service) => service.status === "ARCHIVED").length,
    };
    services = sortRows(services, { ...query, direction: url.searchParams.get("direction") === "desc" ? "desc" : "asc" }, {
      name: (service) => service.name,
      status: (service) => service.status,
      salePricePaise: (service) => service.salePricePaise,
      updatedAt: (service) => service.updatedAt.getTime(),
    });
    const page = paginateRows(services, query);
    return await jsonOk({
      services: page.rows.map((service) => ({
        ...service,
        costPaise: canSeeCost ? service.costPaise : undefined,
      })),
      categories: await prisma.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
      summary,
      canSeeCost,
      canExport: await hasPermission(user, "services.export"),
      ...listMeta(query, page.total),
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}

const schema = z.object({
  id: z.string().optional(),
  categoryId: z.string(),
  name: z.string().min(2),
  slug: z.string().min(2),
  shortDescription: z.string(),
  fullDescription: z.string(),
  whoNeeds: z.string().optional(),
  included: z.string().optional(),
  requiredDocuments: z.string().optional(),
  processSteps: z.string().optional(),
  preparationTime: z.string().optional(),
  costPaise: z.number().int().nonnegative(),
  governmentFeeMode: z.enum(["FIXED", "RANGE", "NOT_ENTERED", "PAY_LATER"]),
  governmentFeePaise: z.number().int().nullable().optional(),
  governmentFeeMinPaise: z.number().int().nullable().optional(),
  governmentFeeMaxPaise: z.number().int().nullable().optional(),
  salePricePaise: z.number().int().nullable().optional(),
  discountedPricePaise: z.number().int().nullable().optional(),
  gstRateBps: z.number().int().optional(),
  gstTreatment: z.enum(["EXCLUSIVE", "INCLUSIVE", "EXEMPT"]).optional(),
  imageAssetId: z.string().nullable().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  workflowTemplateId: z.string().nullable().optional(),
  formId: z.string().nullable().optional(),
  applicability: z.string().optional(),
  terms: z.string().optional(),
  faqsJson: z.unknown().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    const form = request.headers.get("content-type")?.startsWith("multipart/form-data") ? await request.formData() : null;
    const body = schema.parse(form ? JSON.parse(String(form.get("service"))) : await request.json());
    const image = form?.get("image");
    if (body.id) await assertPermission(user, "services.edit");
    else await assertPermission(user, "services.create");
    if (body.salePricePaise != null || body.discountedPricePaise != null) await assertPermission(user, "selling_price.edit");
    await assertPermission(user, "internal_cost.edit");
    if (body.discountedPricePaise != null && body.salePricePaise != null && body.discountedPricePaise > body.salePricePaise) {
      return await jsonOk({ error: "Discounted price cannot be higher than sale price" }, { status: 400 });
    }
    if (body.status === "PUBLISHED" && body.salePricePaise == null) {
      return await jsonOk({ error: "A service cannot be published without a sale price" }, { status: 400 });
    }
    const existing = body.id ? await prisma.service.findUnique({ where: { id: body.id } }) : null;
    if (image instanceof File) {
      await assertPermission(user, "media.create");
      await assertPermission(user, "media.approve");
      body.imageAssetId = await saveServiceImage(image, user.id);
    }
    const data = {
      categoryId: body.categoryId,
      name: body.name,
      slug: body.slug,
      shortDescription: body.shortDescription,
      fullDescription: body.fullDescription,
      whoNeeds: body.whoNeeds ?? existing?.whoNeeds ?? "",
      included: body.included ?? existing?.included ?? body.shortDescription,
      requiredDocuments: body.requiredDocuments ?? existing?.requiredDocuments ?? "",
      processSteps: body.processSteps ?? existing?.processSteps ?? "",
      preparationTime: body.preparationTime ?? existing?.preparationTime ?? "",
      governmentDisclaimer: existing?.governmentDisclaimer || "Government processing time is controlled by the authority.",
      terms: body.terms ?? existing?.terms ?? "",
      applicability: body.applicability ?? existing?.applicability ?? "",
      faqsJson: body.faqsJson === undefined ? (existing?.faqsJson ?? []) : (body.faqsJson as Prisma.InputJsonValue),
      costPaise: body.costPaise,
      governmentFeeMode: body.governmentFeeMode,
      governmentFeePaise: body.governmentFeePaise ?? null,
      governmentFeeMinPaise: body.governmentFeeMinPaise ?? null,
      governmentFeeMaxPaise: body.governmentFeeMaxPaise ?? null,
      salePricePaise: body.salePricePaise ?? null,
      discountedPricePaise: body.discountedPricePaise ?? null,
      gstRateBps: body.gstRateBps ?? existing?.gstRateBps ?? 1800,
      gstTreatment: body.gstTreatment ?? existing?.gstTreatment ?? "EXCLUSIVE",
      imageAssetId: body.imageAssetId === undefined ? existing?.imageAssetId ?? null : body.imageAssetId,
      status: body.status ?? existing?.status ?? "DRAFT",
      workflowTemplateId: body.workflowTemplateId === undefined ? existing?.workflowTemplateId ?? null : body.workflowTemplateId,
      formId: body.formId === undefined ? existing?.formId ?? null : body.formId,
    };
    const service = body.id
      ? await prisma.service.update({ where: { id: body.id }, data })
      : await prisma.service.create({ data });
    await prisma.servicePrice.create({
      data: {
        serviceId: service.id,
        costPaise: service.costPaise,
        salePricePaise: service.salePricePaise,
        discountedPricePaise: service.discountedPricePaise,
        governmentFeePaise: service.governmentFeePaise,
        changedById: user.id,
      },
    });
    if (existing?.imageAssetId !== service.imageAssetId) {
      await prisma.mediaUsage.deleteMany({ where: { usageType: "SERVICE_IMAGE", refId: service.id } });
    }
    if (service.imageAssetId && existing?.imageAssetId !== service.imageAssetId) {
      await prisma.mediaUsage.create({ data: { assetId: service.imageAssetId, usageType: "SERVICE_IMAGE", refId: service.id } });
    }
    await writeAudit({
      actorId: user.id,
      action: body.id ? "service.update" : "service.create",
      entityType: "Service",
      entityId: service.id,
      before: existing ? { imageAssetId: existing.imageAssetId, salePricePaise: existing.salePricePaise, discountedPricePaise: existing.discountedPricePaise, gstTreatment: existing.gstTreatment, status: existing.status } : null,
      after: { imageAssetId: service.imageAssetId, salePricePaise: service.salePricePaise, discountedPricePaise: service.discountedPricePaise, gstTreatment: service.gstTreatment, status: service.status },
    });
    return await jsonOk({ service });
  } catch (error) {
    return await handleRouteError(error);
  }
}
