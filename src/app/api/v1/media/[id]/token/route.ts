import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { customerCanAccessAsset, staffCanAccessAsset } from "@/lib/media-access";
import { signDownloadToken } from "@/lib/download-token";
import { handleRouteError, jsonOk } from "@/lib/http";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getSessionUser();
    if (!user) return await jsonOk({ error: "Authentication required" }, { status: 401 });
    const { privilegedMfaRequired } = await import("@/lib/rbac");
    if (privilegedMfaRequired(user)) return await jsonOk({ error: "MFA verification required" }, { status: 403 }, user.id);
    const { id } = await context.params;
    const asset = await prisma.mediaAsset.findUnique({
      where: { id },
      include: { versions: { include: { document: { include: { order: true, business: { include: { customer: true } } } } } } },
    });
    if (!asset) return await jsonOk({ error: "File not found" }, { status: 404 }, user.id);
    const applications = await prisma.applicationReference.findMany({
      where: { OR: [{ certificateAssetId: asset.id }, { acknowledgementAssetId: asset.id }] },
      include: { order: { select: { userId: true } } },
    });
    const queryAttachments = await prisma.queryMessage.findMany({
      where: { assetId: asset.id },
      include: { ticket: { select: { customerId: true } } },
    });
    const customerOwns = user.kind === "CUSTOMER" && customerCanAccessAsset(user.id, {
      uploadedById: asset.uploadedById,
      applicationOwners: applications.map((row) => row.order.userId),
      queryOwners: queryAttachments.map((row) => row.ticket.customerId),
      versionOwners: asset.versions.map((version) => ({
        orderUserId: version.document.order?.userId,
        businessUserId: version.document.business?.customer.userId,
      })),
    });
    const staff = user.kind === "STAFF" && await staffCanAccessAsset(user, asset);
    if (!customerOwns && !staff && !(asset.visibility === "CMS" && asset.approvedAt)) {
      return await jsonOk({ error: "Permission denied" }, { status: 403 }, user.id);
    }
    return await jsonOk(signDownloadToken(asset.id, user.id), undefined, user.id);
  } catch (error) {
    return await handleRouteError(error);
  }
}
