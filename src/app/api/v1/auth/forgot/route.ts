import { NextResponse } from "next/server";
import { z } from "zod";
import { requestPasswordReset } from "@/modules/auth/service";
import { handleRouteError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = z.object({ email: z.string().email() }).parse(await request.json());
    await requestPasswordReset(body.email);
    return await jsonOk({ ok: true });
  } catch (error) {
    return await handleRouteError(error);
  }
}
