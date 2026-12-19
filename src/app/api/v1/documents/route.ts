import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { saveUpload } from "@/modules/storage/service";
import { hasPermission, permissionScope, orderScopeWhere } from "@/lib/rbac";
import { stripStoragePaths } from "@/lib/asset-safe";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

async function reusableApprovedAsset(userId: string, reuseDocumentId: string, category: string) {
  const source = await prisma.document.findUnique({
    where: { id: reuseDocumentId },
    include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 }, order: true, business: { include: { customer: true } } },
  });
  if (!source) throw Object.assign(new Error("Reusable document not found"), { status: 404 });
  const owns = source.order?.userId === userId || source.business?.customer.userId === userId || source.versions[0]?.uploadedById === userId;
  if (!owns) throw Object.assign(new Error("You can reuse only your own documents"), { status: 403 });
  if (source.status !== "APPROVED") throw Object.assign(new Error("Only approved documents can be reused"), { status: 400 });
  if (source.category !== category) throw Object.assign(new Error("Reuse a document of the same type"), { status: 400 });
  if (source.expiresAt && source.expiresAt < new Date()) throw Object.assign(new Error("This document has expired"), { status: 400 });
  if (!source.versions[0]) throw Object.assign(new Error("Reusable file not found"), { status: 404 });
  return source.versions[0].assetId;
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const query = parseListQuery(new URL(request.url).searchParams, { sort: "updatedAt" });
    if (user.kind === "CUSTOMER") {
      let documents = await prisma.document.findMany({
        where: {
          OR: [
            { order: { userId: user.id } },
            { business: { customer: { userId: user.id } } },
            { versions: { some: { uploadedById: user.id } } },
          ],
        },
        include: { versions: { include: { asset: true }, orderBy: { versionNumber: "desc" } }, order: { select: { orderNumber: true } } },
        orderBy: { updatedAt: "desc" },
      });
      documents = documents.filter((document) => matchesQuery([document.name, document.category, document.status, document.order?.orderNumber], query.q));
      documents = sortRows(documents, query, {
        updatedAt: (document) => document.updatedAt.toISOString(),
        name: (document) => document.name,
        status: (document) => document.status,
      });
      const page = paginateRows(documents, query);
      return await jsonOk({ documents: stripStoragePaths(page.rows), ...listMeta(query, page.total) });
    }
    if (!(await hasPermission(user, "documents.view"))) return await jsonOk({ error: "Permission denied" }, { status: 403 });
    const scope = await permissionScope(user, "documents.view");
    let documents = await prisma.document.findMany({
      where: scope === "ALL" || !scope ? {} : { OR: [{ order: orderScopeWhere(user, scope) }, { versions: { some: { uploadedById: user.id } } }] },
      include: { versions: { include: { asset: true }, orderBy: { versionNumber: "desc" } }, order: { select: { orderNumber: true, userId: true } } },
      orderBy: { updatedAt: "desc" },
      take: query.paged ? undefined : 200,
    });
    documents = documents.filter((document) => matchesQuery([document.name, document.category, document.status, document.order?.orderNumber], query.q));
    documents = sortRows(documents, query, {
      updatedAt: (document) => document.updatedAt.toISOString(),
      name: (document) => document.name,
      status: (document) => document.status,
    });
    const page = paginateRows(documents, query);
    return await jsonOk({ documents: stripStoragePaths(page.rows), ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    const form = await request.formData();
    const file = form.get("file");
    const documentId = String(form.get("documentId") || "");
    const reuseAssetId = String(form.get("reuseAssetId") || "");
    const reuseDocumentId = String(form.get("reuseDocumentId") || "");
    if (!documentId && user.kind === "CUSTOMER") {
      const name = String(form.get("name") || (file instanceof File ? file.name : "Vault document"));
      const category = String(form.get("category") || "GENERAL");
      let assetId = reuseAssetId;
      if (reuseDocumentId) assetId = await reusableApprovedAsset(user.id, reuseDocumentId, category);
      if (!assetId) {
        if (!(file instanceof File) || !file.size) return await jsonOk({ error: "File is required" }, { status: 400 });
        assetId = (await saveUpload(file, user.id, "PRIVATE")).id;
      }
      const document = await prisma.document.create({
        data: { name, category, status: "UPLOADED", currentVersion: 1 },
      });
      await prisma.documentVersion.create({ data: { documentId: document.id, assetId, versionNumber: 1, uploadedById: user.id } });
      await prisma.mediaUsage.create({ data: { assetId, usageType: reuseDocumentId ? "DOCUMENT_REUSE" : "VAULT", refId: document.id } });
      const saved = await prisma.document.findUnique({ where: { id: document.id }, include: { versions: true } });
      return await jsonOk({ document: saved });
    }
    const document = await prisma.document.findUnique({ where: { id: documentId }, include: { order: true, business: { include: { customer: true } } } });
    if (!document) return await jsonOk({ error: "Document request not found" }, { status: 404 });
    const owns = user.kind === "CUSTOMER" && (document.order?.userId === user.id || document.business?.customer.userId === user.id);
    const staff = user.kind === "STAFF" && (await hasPermission(user, "documents.edit"));
    if (!owns && !staff) return await jsonOk({ error: "Permission denied" }, { status: 403 });

    let assetId = reuseAssetId;
    if (reuseDocumentId) {
      assetId = await reusableApprovedAsset(user.id, reuseDocumentId, document.category);
    } else if (reuseAssetId) {
      const asset = await prisma.mediaAsset.findUnique({ where: { id: reuseAssetId } });
      if (!asset) return await jsonOk({ error: "Reusable file not found" }, { status: 404 });
      if (user.kind === "CUSTOMER") {
        const source = await prisma.document.findFirst({
          where: { status: "APPROVED", category: document.category, versions: { some: { assetId: reuseAssetId, uploadedById: user.id } }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        });
        if (!source) return await jsonOk({ error: "Reuse only an approved matching document that has not expired" }, { status: 400 });
      }
    } else {
      if (!(file instanceof File) || !file.size) return await jsonOk({ error: "File is required" }, { status: 400 });
      const asset = await saveUpload(file, user.id, "PRIVATE");
      assetId = asset.id;
    }

    const versionNumber = document.currentVersion + 1;
    await prisma.documentVersion.create({ data: { documentId: document.id, assetId, versionNumber, uploadedById: user.id } });
    await prisma.mediaUsage.create({ data: { assetId, usageType: reuseDocumentId || reuseAssetId ? "DOCUMENT_REUSE" : "ORDER_DOCUMENT", refId: document.id } });
    const updated = await prisma.document.update({
      where: { id: document.id },
      data: { currentVersion: versionNumber, status: "UPLOADED" },
      include: { versions: true },
    });
    return await jsonOk({ document: updated });
  } catch (error) {
    return await handleRouteError(error);
  }
}
