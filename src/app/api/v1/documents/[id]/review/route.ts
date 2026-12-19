import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { approveAndStore } from "@/modules/storage/service";
import { enqueueNotification } from "@/modules/notifications/service";
import { writeAudit } from "@/lib/audit";
import { notificationVars } from "@/lib/notify-vars";
import { assertOrderAccess } from "@/lib/rbac";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "documents.approve");
    const { id } = await context.params;
    const body = z.object({
      status: z.enum(["APPROVED", "REJECTED", "REPLACEMENT_REQUIRED", "UNDER_REVIEW"]),
      remarks: z.string().optional(),
    }).parse(await request.json());
    const document = await prisma.document.findUnique({
      where: { id },
      include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 }, order: { include: { user: true } } },
    });
    if (!document) return await jsonOk({ error: "Document not found" }, { status: 404 });
    if (document.orderId) await assertOrderAccess(user, document.orderId, "documents.approve");
    if (body.status === "APPROVED" && document.versions[0]) {
      await approveAndStore(document.versions[0].assetId, user.id);
    }
    const updated = await prisma.document.update({
      where: { id },
      data: { status: body.status, internalRemarks: body.remarks, requestReason: body.status === "REPLACEMENT_REQUIRED" ? body.remarks : document.requestReason },
    });
    if (document.order) {
      await enqueueNotification({
        userId: document.order.userId,
        eventKey: body.status === "APPROVED" ? "document.approved" : "document.rejected",
        toEmail: document.order.user.email,
        vars: notificationVars({ customerName: document.order.user.name, orderNumber: document.order.orderNumber, serviceName: document.name, portalPath: `/customer/orders/${document.orderId}` }),
      });
    }
    await writeAudit({ actorId: user.id, action: "document.review", entityType: "Document", entityId: id, before: { status: document.status }, after: body });
    return await jsonOk({ document: updated });
  } catch (error) {
    return await handleRouteError(error);
  }
}
