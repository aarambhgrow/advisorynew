import { prisma } from "@/lib/db";
import { handleRouteError, requireCustomer, jsonOk } from "@/lib/http";
import { customerSafeOrder } from "@/lib/customer-safe";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireCustomer();
    const query = parseListQuery(new URL(request.url).searchParams, { sort: "createdAt" });
    let orders = await prisma.order.findMany({
      where: { userId: user.id },
      include: {
        items: true,
        assignee: { select: { name: true } },
        workflows: { include: { stages: { include: { stage: true }, orderBy: { stage: { sequence: "asc" } } } } },
      },
      orderBy: { createdAt: "desc" },
    });
    orders = orders.filter((order) => matchesQuery([order.orderNumber, order.status, order.paymentStatus, ...order.items.map((item) => item.title)], query.q));
    orders = sortRows(orders, query, {
      createdAt: (order) => order.createdAt.toISOString(),
      orderNumber: (order) => order.orderNumber,
      status: (order) => order.status,
      payablePaise: (order) => order.payablePaise,
    });
    const page = paginateRows(orders, query);
    return await jsonOk({ orders: page.rows.map((order) => customerSafeOrder(order)), ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
