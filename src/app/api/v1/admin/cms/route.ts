import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { getSetting, setSetting } from "@/lib/settings";
import { hasPermission, isSuperAdmin } from "@/lib/rbac";
import { listMeta, matchesQuery, paginateRows, parseListQuery } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "cms.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams, { sort: "slug" });
    const id = url.searchParams.get("id") || "";
    let pages = await prisma.cmsPage.findMany({ orderBy: { slug: "asc" } });
    if (id) pages = pages.filter((page) => page.id === id);
    pages = pages.filter((page) => matchesQuery([page.title, page.slug, page.status], query.q));
    const canReadSeo = isSuperAdmin(user) || await hasPermission(user, "settings.view");
    const enriched = await Promise.all(pages.map(async (page) => ({
      ...page,
      seoTitle: canReadSeo ? await getSetting(`cms.seo.${page.id}.title`) : "",
      seoDescription: canReadSeo ? await getSetting(`cms.seo.${page.id}.description`) : "",
      seoEditable: isSuperAdmin(user),
    })));
    const page = paginateRows(enriched, query);
    const revisions = id ? await prisma.auditLog.findMany({ where: { entityType: "CmsPage", entityId: id, action: "cms.save" }, orderBy: { createdAt: "desc" }, take: 20, include: { actor: { select: { name: true } } } }) : [];
    return await jsonOk({ pages: page.rows, revisions, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "cms.edit");
    const body = z.object({
      id: z.string().optional(),
      slug: z.string().min(2),
      title: z.string().min(2),
      body: z.string().min(2),
      status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
      imageAssetId: z.string().nullable().optional(),
      seoTitle: z.string().optional(),
      seoDescription: z.string().optional(),
    }).parse(await request.json());
    const { seoTitle, seoDescription, ...pageData } = body;
    const page = body.id
      ? await prisma.cmsPage.update({ where: { id: body.id }, data: pageData })
      : await prisma.cmsPage.create({ data: pageData });
    if (isSuperAdmin(user) && (seoTitle !== undefined || seoDescription !== undefined)) {
      if (seoTitle !== undefined) await setSetting(`cms.seo.${page.id}.title`, seoTitle);
      if (seoDescription !== undefined) await setSetting(`cms.seo.${page.id}.description`, seoDescription);
    }
    if (page.imageAssetId) {
      await prisma.mediaUsage.create({ data: { assetId: page.imageAssetId, usageType: "CMS_FILE", refId: page.id } });
    }
    await writeAudit({ actorId: user.id, action: "cms.save", entityType: "CmsPage", entityId: page.id, after: { slug: page.slug, status: page.status } });
    return await jsonOk({ page });
  } catch (error) {
    return await handleRouteError(error);
  }
}
