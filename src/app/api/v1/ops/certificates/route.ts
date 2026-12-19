import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, assertOrderAccess } from "@/lib/rbac";
import { saveUpload, approveAndStore } from "@/modules/storage/service";
import { enqueueNotification } from "@/modules/notifications/service";
import { writeAudit } from "@/lib/audit";
import { notificationVars } from "@/lib/notify-vars";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "applications.edit");
    const form = await request.formData();
    const orderId = String(form.get("orderId") || "");
    const file = form.get("file");
    if (!orderId || !(file instanceof File)) return await jsonOk({ error: "Order and certificate file are required" }, { status: 400 });
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: { user: true, assignee: true, applications: true } });
    if (!order) return await jsonOk({ error: "Order not found" }, { status: 404 });
    await assertOrderAccess(user, orderId, "applications.edit");
    const asset = await saveUpload(file, user.id, "PRIVATE");
    await approveAndStore(asset.id, user.id);
    const existing = await prisma.applicationReference.findFirst({ where: { orderId } });
    const application = existing
      ? await prisma.applicationReference.update({ where: { id: existing.id }, data: { certificateAssetId: asset.id, customerVisible: true } })
      : await prisma.applicationReference.create({ data: { orderId, certificateAssetId: asset.id, customerVisible: true } });
    await prisma.mediaUsage.create({ data: { assetId: asset.id, usageType: "DELIVERABLE", refId: orderId } });
    await enqueueNotification({
      userId: order.userId,
      eventKey: "certificate.received",
      toEmail: order.user.email,
      vars: notificationVars({
        customerName: order.user.name,
        orderNumber: order.orderNumber,
        acknowledgementNumber: order.applications[0]?.acknowledgementNumber,
        assignedTeam: order.assignee?.name || "",
        portalPath: `/customer/orders/${order.id}`,
      }),
    });
    await writeAudit({ actorId: user.id, action: "certificate.upload", entityType: "ApplicationReference", entityId: application.id });
    return await jsonOk({ application });
  } catch (error) {
    return await handleRouteError(error);
  }
}
