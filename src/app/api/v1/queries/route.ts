import { dashboardChatStatus } from "@/lib/dashboard-chat";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { hasPermission, permissionScope, orderScopeWhere } from "@/lib/rbac";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

async function nextTicket() {
  const row = await prisma.numberSequence.update({ where: { id: "ticket" }, data: { nextVal: { increment: 1 } } });
  return `${row.prefix}-${String(row.nextVal - 1).padStart(5, "0")}`;
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const query = parseListQuery(new URL(request.url).searchParams, { sort: "createdAt" });
    if (user.kind === "CUSTOMER") {
      let tickets = await prisma.queryTicket.findMany({
        where: { customerId: user.id },
        include: { messages: { where: { internal: false }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, order: true },
        orderBy: { createdAt: "desc" },
      });
      tickets = tickets.filter((ticket) => matchesQuery([ticket.ticketNumber, ticket.subject, ticket.status, ticket.category], query.q));
      tickets = sortRows(tickets, query, {
        createdAt: (ticket) => ticket.createdAt.toISOString(),
        ticketNumber: (ticket) => ticket.ticketNumber,
        status: (ticket) => ticket.status,
      });
      const page = paginateRows(tickets, query);
      return await jsonOk({ tickets: page.rows, chatStatus: await dashboardChatStatus(), ...listMeta(query, page.total) });
    }
    if (!(await hasPermission(user, "queries.view"))) return await jsonOk({ error: "Permission denied" }, { status: 403 });
    const scope = await permissionScope(user, "queries.view");
    let tickets = await prisma.queryTicket.findMany({
      where: scope === "ALL" || !scope ? {} : { order: orderScopeWhere(user, scope) },
      include: { messages: true, order: true, customer: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    });
    tickets = tickets.filter((ticket) => matchesQuery([ticket.ticketNumber, ticket.subject, ticket.status, ticket.customer?.name, ticket.customer?.email], query.q));
    tickets = sortRows(tickets, query, {
      createdAt: (ticket) => ticket.createdAt.toISOString(),
      ticketNumber: (ticket) => ticket.ticketNumber,
      status: (ticket) => ticket.status,
    });
    const page = paginateRows(tickets, query);
    return await jsonOk({ tickets: page.rows, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    const body = z.object({
      orderId: z.string().optional(),
      orderStageId: z.string().optional(),
      documentId: z.string().optional(),
      paymentId: z.string().optional(),
      subject: z.string().min(3),
      category: z.string().default("GENERAL"),
      description: z.string().min(5),
    }).parse(await request.json());

    let customerId = user.id;
    if (body.orderId) {
      const order = await prisma.order.findUnique({ where: { id: body.orderId } });
      if (!order) return await jsonOk({ error: "Order not found" }, { status: 404 });
      if (user.kind === "CUSTOMER" && order.userId !== user.id) return await jsonOk({ error: "Permission denied" }, { status: 403 });
      customerId = order.userId;
    } else if (user.kind !== "CUSTOMER") {
      return await jsonOk({ error: "Staff queries must be linked to an order" }, { status: 400 });
    }

    const ticket = await prisma.queryTicket.create({
      data: {
        ticketNumber: await nextTicket(),
        customerId,
        orderId: body.orderId,
        orderStageId: body.orderStageId,
        documentId: body.documentId,
        paymentId: body.paymentId,
        subject: body.subject,
        category: body.category,
        description: body.description,
        messages: { create: { authorId: user.id, body: body.description } },
      },
    });
    return await jsonOk({ ticket });
  } catch (error) {
    return await handleRouteError(error);
  }
}
