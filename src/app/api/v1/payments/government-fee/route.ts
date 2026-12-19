import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf, handleRouteError, requireCustomer, jsonOk } from "@/lib/http";
import { startGovernmentFeePayment } from "@/modules/checkout/service";
import { customerSafeOrder } from "@/lib/customer-safe";

export async function POST(request: Request) {
  try {
    const user = await requireCustomer();
    await assertCsrf(request, user);
    const body = z.object({ orderId: z.string() }).parse(await request.json());
    const result = await startGovernmentFeePayment(user.id, body.orderId);
    return await jsonOk({ ...result, order: customerSafeOrder({ ...result.order, items: [] }) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
