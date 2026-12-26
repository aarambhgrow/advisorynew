import { dashboardChatStatus } from "@/lib/dashboard-chat";
import { prisma } from "@/lib/db";
import { handleRouteError, requireCustomer, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireCustomer();
    const orders = await prisma.order.findMany({ where: { userId: user.id }, include: { workflows: { include: { stages: true } } } });
    const documents = await prisma.document.findMany({ where: { order: { userId: user.id } } });
    const queries = await prisma.queryTicket.count({ where: { customerId: user.id, status: { notIn: ["RESOLVED", "CLOSED"] } } });
    const pendingActions = orders.flatMap((order) => order.workflows.flatMap((workflow) => workflow.stages)).filter((stage) => stage.status === "WAITING_CUSTOMER" || stage.status === "IN_PROGRESS").length;
    return await jsonOk({
      chatStatus: await dashboardChatStatus(),
      cartItems: (await prisma.cartItem.aggregate({ where: { cart: { userId: user.id } }, _sum: { quantity: true } }))._sum.quantity ?? 0,
      totalOrders: orders.length,
      activeServices: orders.filter((order) => ["PAID", "IN_PROGRESS", "ON_HOLD"].includes(order.status)).length,
      completedServices: orders.filter((order) => order.status === "COMPLETED").length,
      pendingCustomerActions: pendingActions,
      pendingDocuments: documents.filter((doc) => ["REQUESTED", "REPLACEMENT_REQUIRED", "REJECTED"].includes(doc.status)).length,
      openQueries: queries,
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}
