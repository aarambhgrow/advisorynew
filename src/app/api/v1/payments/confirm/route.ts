import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf, handleRouteError, requireCustomer, jsonOk } from "@/lib/http";
import { confirmPayment } from "@/modules/checkout/service";
import { prisma } from "@/lib/db";
import { customerSafeOrder } from "@/lib/customer-safe";

export async function POST(request: Request) {
  try {
    const user = await requireCustomer();
    await assertCsrf(request, user);
    const body = z.object({
      orderId: z.string(),
      razorpayOrderId: z.string().optional(),
      razorpayPaymentId: z.string().optional(),
      razorpaySignature: z.string().optional(),
      localTest: z.boolean().optional(),
      purpose: z.enum(["CHECKOUT", "GOVERNMENT_FEE"]).optional(),
    }).parse(await request.json());
    const order = await prisma.order.findFirst({ where: { id: body.orderId, userId: user.id } });
    if (!order) return await jsonOk({ error: "Order not found" }, { status: 404 });
    const updated = await confirmPayment(body);
    return await jsonOk({ order: customerSafeOrder(updated) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
