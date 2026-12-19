import { NextResponse } from "next/server";
import { handleRazorpayWebhook } from "@/modules/checkout/service";
import { handleRouteError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const result = await handleRazorpayWebhook(rawBody, request.headers.get("x-razorpay-signature"));
    return await jsonOk(result);
  } catch (error) {
    return await handleRouteError(error);
  }
}
