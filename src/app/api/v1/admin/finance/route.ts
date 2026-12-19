import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, hasPermission } from "@/lib/rbac";
import { recordAndExecuteRefund } from "@/modules/checkout/service";
import { listMeta, paginateRows, parseListQuery } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "payments.view");
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : new Date(Date.now() - 30 * 86400000);
    const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : new Date();
    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: from, lte: to } },
      include: { items: true, payments: true, refunds: true, user: { select: { name: true } } },
    });
    const captured = orders.filter((order) => order.paymentStatus === "CAPTURED" || order.paymentStatus === "PARTIALLY_REFUNDED" || order.paymentStatus === "REFUNDED");
    const collectionsPaise = captured.reduce((sum, order) => sum + order.payablePaise, 0);
    const pendingPaise = orders.filter((order) => order.paymentStatus === "PENDING").reduce((sum, order) => sum + order.payablePaise, 0);
    const refundPaise = orders.flatMap((order) => order.refunds).reduce((sum, refund) => sum + refund.amountPaise, 0);
    const gatewayChargesPaise = orders.flatMap((order) => order.payments).reduce((sum, payment) => sum + payment.feePaise, 0);
    const governmentPaise = captured.reduce((sum, order) => sum + order.governmentPaise, 0);
    const revenuePaise = captured.reduce((sum, order) => sum + order.professionalPaise, 0);
    const costPaise = captured.flatMap((order) => order.items).reduce((sum, item) => sum + item.costPaise, 0);
    const packageCostPaise = captured.flatMap((order) => order.items.filter((item) => item.packageId)).reduce((sum, item) => sum + item.costPaise, 0);
    const capturedPayments = await prisma.payment.findMany({
      where: { status: { in: ["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"] }, createdAt: { gte: from, lte: to } },
    });
    const query = parseListQuery(searchParams);
    const webhooks = await prisma.webhookLog.findMany({ where: { createdAt: { gte: from, lte: to } }, orderBy: { createdAt: "desc" }, take: query.paged ? undefined : 50 });
    const capturedWebhookIds = new Set(
      webhooks
        .filter((log) => log.eventType === "payment.captured" && log.signatureOk)
        .map((log) => {
          const payload = log.payload as { payload?: { payment?: { entity?: { id?: string } } } };
          return payload.payload?.payment?.entity?.id;
        })
        .filter(Boolean),
    );
    const unmatchedPayments = capturedPayments.filter((payment) => payment.provider === "razorpay" && payment.providerPaymentId && !payment.providerPaymentId.startsWith("local_") && !capturedWebhookIds.has(payment.providerPaymentId));
    const orderPage = paginateRows(captured.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      customer: order.user.name,
      revenuePaise: order.professionalPaise,
      costPaise: canSeeCost ? order.items.reduce((sum, item) => sum + item.costPaise, 0) : undefined,
      marginPaise: canSeeCost ? order.professionalPaise - order.items.reduce((sum, item) => sum + item.costPaise, 0) : undefined,
    })), query);
    const refundRows = await prisma.refund.findMany({ where: { createdAt: { gte: from, lte: to } }, orderBy: { createdAt: "desc" }, take: query.paged ? undefined : 50, include: { order: { select: { orderNumber: true } } } });
    const refundPage = paginateRows(refundRows, query);
    const webhookPage = paginateRows(webhooks, query);
    return await jsonOk({
      from,
      to,
      total: query.paged ? orderPage.total : undefined,
      page: query.paged ? orderPage.page : undefined,
      pageSize: query.paged ? orderPage.pageSize : undefined,
      ...listMeta(query, orderPage.total),
      collectionsPaise,
      pendingPaise,
      refundPaise,
      gatewayChargesPaise,
      governmentPaise,
      revenuePaise,
      costPaise: canSeeCost ? costPaise : undefined,
      packageCostPaise: canSeeCost ? packageCostPaise : undefined,
      grossMarginPaise: canSeeCost ? revenuePaise - costPaise : undefined,
      orders: orderPage.rows,
      webhooks: webhookPage.rows,
      refunds: refundPage.rows,
      reconciliation: {
        capturedPayments: capturedPayments.length,
        capturedWebhooks: capturedWebhookIds.size,
        unmatchedPayments: unmatchedPayments.map((payment) => ({ id: payment.id, orderId: payment.orderId, providerPaymentId: payment.providerPaymentId, amountPaise: payment.amountPaise })),
      },
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "refunds.financial");
    const body = z.object({
      orderId: z.string(),
      amountPaise: z.number().int().positive(),
      reason: z.string().min(3),
    }).parse(await request.json());
    const refund = await recordAndExecuteRefund({ actorId: user.id, ...body });
    return await jsonOk({ refund });
  } catch (error) {
    return await handleRouteError(error);
  }
}
