import { prisma } from "@/lib/db";
import { hasPermission, isSuperAdmin, orderScopeWhere, permissionScope } from "@/lib/rbac";
import type { SessionUser } from "@/lib/session";

export type AssetAccessInput = {
  uploadedById?: string | null;
  versionOwners: { orderUserId?: string | null; businessUserId?: string | null }[];
  applicationOwners: string[];
  queryOwners?: string[];
};

export function customerCanAccessAsset(userId: string, asset: AssetAccessInput) {
  if (asset.uploadedById === userId) return true;
  if (asset.applicationOwners.includes(userId)) return true;
  if (asset.queryOwners?.includes(userId)) return true;
  return asset.versionOwners.some((owner) => owner.orderUserId === userId || owner.businessUserId === userId);
}

const LIBRARY_USAGE = new Set(["LIBRARY", "SERVICE_IMAGE", "PACKAGE_IMAGE", "CMS"]);

export async function staffCanAccessAsset(
  user: SessionUser,
  asset: {
    id: string;
    uploadedById?: string | null;
    visibility: string;
    approvedAt?: Date | null;
    versions: { document: { orderId?: string | null } }[];
  },
) {
  if (user.kind !== "STAFF") return false;
  const canDocs = await hasPermission(user, "documents.view");
  const canMedia = await hasPermission(user, "media.view");
  if (!canDocs && !canMedia) return false;
  if (isSuperAdmin(user)) return true;

  const [applications, queryAttachments, usages] = await Promise.all([
    prisma.applicationReference.findMany({
      where: { OR: [{ certificateAssetId: asset.id }, { acknowledgementAssetId: asset.id }] },
      select: { orderId: true },
    }),
    prisma.queryMessage.findMany({
      where: { assetId: asset.id },
      include: { ticket: { select: { orderId: true } } },
    }),
    prisma.mediaUsage.findMany({ where: { assetId: asset.id }, select: { usageType: true } }),
  ]);
  const orderIds = [
    ...asset.versions.map((version) => version.document.orderId).filter((id): id is string => Boolean(id)),
    ...applications.map((row) => row.orderId),
    ...queryAttachments.map((row) => row.ticket.orderId).filter((id): id is string => Boolean(id)),
  ];
  const permission = canDocs ? "documents.view" : "media.view";
  const scope = await permissionScope(user, permission);
  if (!scope || scope === "ALL") return true;
  if (orderIds.length) {
    const allowed = await prisma.order.findFirst({
      where: { id: { in: [...new Set(orderIds)] }, ...orderScopeWhere(user, scope) },
      select: { id: true },
    });
    return Boolean(allowed);
  }
  if (asset.visibility === "CMS" && asset.approvedAt) return true;
  if (canMedia && usages.some((row) => LIBRARY_USAGE.has(row.usageType))) return true;
  return asset.uploadedById === user.id;
}
