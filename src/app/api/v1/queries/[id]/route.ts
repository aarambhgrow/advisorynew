import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertOrderAccess, hasPermission, permissionScope } from "@/lib/rbac";
import { enqueueNotification } from "@/modules/notifications/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    const { id } = await context.params;
    const body = z.object({
      message: z.string().optional(),
      status: z.enum(["OPEN", "ASSIGNED", "IN_PROGRESS", "WAITING_FOR_CUSTOMER", "WAITING_FOR_AARAMBHGROW", "RESOLVED", "CLOSED"]).optional(),
      internal: z.boolean().optional(),
      assetId: z.string().optional(),
    }).parse(await request.json());
    const ticket = await prisma.queryTicket.findUnique({ where: { id }, include: { customer: true, order: true } });
    if (!ticket) return await jsonOk({ error: "Query not found" }, { status: 404 });
    const staff = user.kind === "STAFF" && (await hasPermission(user, "queries.edit") || await hasPermission(user, "queries.send_communication"));
    if (user.kind === "CUSTOMER" && ticket.customerId !== user.id) return await jsonOk({ error: "Permission denied" }, { status: 403 });
    if (user.kind === "STAFF" && !staff) return await jsonOk({ error: "Permission denied" }, { status: 403 });
    if (user.kind === "STAFF") {
      const permission = (await hasPermission(user, "queries.edit"))
        ? "queries.edit"
        : (await hasPermission(user, "queries.view"))
          ? "queries.view"
          : "queries.send_communication";
      if (ticket.orderId) await assertOrderAccess(user, ticket.orderId, permission);
      else {
        const scope = await permissionScope(user, permission);
        if (scope && scope !== "ALL") return await jsonOk({ error: "Query not found" }, { status: 404 });
      }
    }

    if (body.message) {
      await prisma.queryMessage.create({
        data: { ticketId: id, authorId: user.id, body: body.message, internal: Boolean(body.internal && user.kind === "STAFF"), assetId: body.assetId || null },
      });
      if (body.assetId) {
        await prisma.mediaUsage.create({ data: { assetId: body.assetId, usageType: "QUERY_ATTACHMENT", refId: id } });
      }
    }
    let status = body.status;
    if (user.kind === "CUSTOMER" && ticket.status === "RESOLVED" && body.status === "OPEN") status = "OPEN";
    const updated = await prisma.queryTicket.update({
      where: { id },
      data: { status: status ?? ticket.status, lastResponseAt: new Date() },
      include: { messages: { where: user.kind === "CUSTOMER" ? { internal: false } : undefined, include: { author: { select: { name: true } } } } },
    });
    if (user.kind === "STAFF" && body.message && !body.internal) {
      await enqueueNotification({
        userId: ticket.customerId,
        eventKey: "query.answered",
        toEmail: ticket.customer.email,
        vars: { customer_name: ticket.customer.name, order_id: ticket.order?.orderNumber || "", portal_link: `${process.env.APP_URL}/customer/queries` },
      });
    }
    return await jsonOk({ ticket: updated });
  } catch (error) {
    return await handleRouteError(error);
  }
}
