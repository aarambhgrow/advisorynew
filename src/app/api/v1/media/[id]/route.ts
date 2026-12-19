import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, type SessionUser } from "@/lib/session";
import { readAssetBytes } from "@/modules/storage/service";
import { customerCanAccessAsset, staffCanAccessAsset } from "@/lib/media-access";
import { verifyDownloadToken } from "@/lib/download-token";
import { jsonOk, logAccess, requestAccessContext } from "@/lib/http";

async function logFinal(status: number, userId?: string) {
  const access = await requestAccessContext();
  await logAccess(access.path, access.method, status, userId).catch(() => undefined);
}

async function toSessionUser(userId: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { roles: { include: { role: true } } },
  });
  if (!user || user.status !== "ACTIVE") return null;
  return {
    ...user,
    sessionId: "",
    csrfToken: "",
    mfaVerified: true,
    roleNames: user.roles.filter((row) => row.role.isActive).map((row) => row.role.name),
  };
}

async function userCanAccessAsset(user: SessionUser, asset: {
  id: string;
  uploadedById: string | null;
  visibility: string;
  approvedAt: Date | null;
  versions: { document: { orderId?: string | null; order: { userId: string } | null; business: { customer: { userId: string } } | null } }[];
}) {
  if (asset.visibility === "CMS" && asset.approvedAt) return true;
  const applications = await prisma.applicationReference.findMany({
    where: { OR: [{ certificateAssetId: asset.id }, { acknowledgementAssetId: asset.id }] },
    include: { order: { select: { userId: true } } },
  });
  const queryAttachments = await prisma.queryMessage.findMany({
    where: { assetId: asset.id },
    include: { ticket: { select: { customerId: true } } },
  });
  const customerOwns = customerCanAccessAsset(user.id, {
    uploadedById: asset.uploadedById,
    applicationOwners: applications.map((row) => row.order.userId),
    queryOwners: queryAttachments.map((row) => row.ticket.customerId),
    versionOwners: asset.versions.map((version) => ({
      orderUserId: version.document.order?.userId,
      businessUserId: version.document.business?.customer.userId,
    })),
  });
  if (user.kind === "CUSTOMER") return customerOwns;
  return staffCanAccessAsset(user, asset);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const asset = await prisma.mediaAsset.findUnique({
    where: { id },
    include: { versions: { include: { document: { include: { order: true, business: { include: { customer: true } } } } } } },
  });
  if (!asset) {
    return await jsonOk({ error: "File not found" }, { status: 404 });
  }
  if (asset.visibility === "CMS" && asset.approvedAt) {
    const { bytes } = await readAssetBytes(asset.id);
    await logFinal(200);
    return new NextResponse(bytes, { headers: { "Content-Type": asset.mimeType, "Cache-Control": "public, max-age=3600" } });
  }

  const token = new URL(request.url).searchParams.get("token");
  const parsed = token ? verifyDownloadToken(token) : null;
  if (token && (!parsed || parsed.assetId !== asset.id)) {
    return await jsonOk({ error: "Download link is invalid or expired" }, { status: 403 });
  }

  const user = parsed ? await toSessionUser(parsed.userId) : await getSessionUser();
  if (!user) {
    return await jsonOk({ error: "Authentication required" }, { status: 401 });
  }
  const { privilegedMfaRequired } = await import("@/lib/rbac");
  if (!parsed && privilegedMfaRequired(user)) {
    return await jsonOk({ error: "MFA verification required" }, { status: 403 }, user.id);
  }
  if (!(await userCanAccessAsset(user, asset))) {
    return await jsonOk({ error: "Permission denied" }, { status: 403 }, user.id);
  }

  const { bytes } = await readAssetBytes(asset.id);
  await logFinal(200, user.id);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": asset.mimeType,
      "Content-Disposition": `attachment; filename="${asset.originalName.replaceAll('"', "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
