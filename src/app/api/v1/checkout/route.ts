import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf, handleRouteError, requireCustomer, jsonOk } from "@/lib/http";
import { checkoutFlags, startCheckout } from "@/modules/checkout/service";
import { customerSafeOrder } from "@/lib/customer-safe";

export async function GET() {
  try {
    await requireCustomer();
    return await jsonOk(await checkoutFlags());
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireCustomer();
    await assertCsrf(request, user);
    const body = z.object({
      businessProfileId: z.string(),
      termsAccepted: z.boolean(),
      filingConsent: z.boolean(),
    }).parse(await request.json());
    const result = await startCheckout({ userId: user.id, ...body });
    return await jsonOk({ ...result, order: customerSafeOrder(result.order) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
