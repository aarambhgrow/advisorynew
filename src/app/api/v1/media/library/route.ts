import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { hasPermission } from "@/lib/rbac";
import { saveUpload } from "@/modules/storage/service";
import { listMeta, matchesQuery, paginateRows, parseListQuery } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams);
    const mime = url.searchParams.get("mime") || "";
    const staffLibrary = user.kind === "STAFF" && ((await hasPermission(user, "media.view")) || (await hasPermission(user, "documents.view")));
    let assets = await prisma.mediaAsset.findMany({
      where: user.kind === "CUSTOMER" ? { uploadedById: user.id } : staffLibrary ? {} : { uploadedById: user.id },
      orderBy: { createdAt: "desc" },
      take: query.paged ? undefined : 100,
      select: { id: true, originalName: true, mimeType: true, sizeBytes: true, storageState: true, createdAt: true, checksum: true, visibility: true },
    });
    assets = assets.filter((asset) => (!mime || asset.mimeType.includes(mime)) && matchesQuery([asset.originalName, asset.mimeType, asset.storageState, asset.visibility], query.q));
    const page = paginateRows(assets, query);
    return await jsonOk({ assets: page.rows, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    if (user.kind !== "STAFF" || !(await hasPermission(user, "media.create"))) {
      return await jsonOk({ error: "Permission denied" }, { status: 403 });
    }
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return await jsonOk({ error: "File is required" }, { status: 400 });
    const visibility = form.get("visibility") === "CMS" ? "CMS" : "PRIVATE";
    const asset = await saveUpload(file, user.id, visibility);
    await prisma.mediaUsage.create({ data: { assetId: asset.id, usageType: "LIBRARY", refId: user.id } });
    return await jsonOk({ asset });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    if (user.kind !== "STAFF" || !(await hasPermission(user, "media.edit"))) {
      return await jsonOk({ error: "Permission denied" }, { status: 403 });
    }
    const body = await request.json() as { assetId?: string; usageType?: string; refId?: string };
    if (!body.assetId || !body.usageType || !body.refId) return await jsonOk({ error: "Asset, usage and record are required" }, { status: 400 });
    const asset = await prisma.mediaAsset.findUnique({ where: { id: body.assetId } });
    if (!asset) return await jsonOk({ error: "File not found" }, { status: 404 });
    if (body.usageType === "SERVICE_IMAGE") {
      await prisma.service.update({ where: { id: body.refId }, data: { imageAssetId: body.assetId } });
    } else if (body.usageType === "PACKAGE_IMAGE") {
      await prisma.package.update({ where: { id: body.refId }, data: { imageAssetId: body.assetId } });
    } else if (body.usageType === "CMS_FILE") {
      await prisma.cmsPage.update({ where: { id: body.refId }, data: { imageAssetId: body.assetId } });
    }
    await prisma.mediaUsage.create({ data: { assetId: body.assetId, usageType: body.usageType, refId: body.refId } });
    return await jsonOk({ ok: true });
  } catch (error) {
    return await handleRouteError(error);
  }
}
