import { NextResponse } from "next/server";
import { z } from "zod";
import { resetPassword } from "@/modules/auth/service";
import { handleRouteError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = z.object({ token: z.string(), password: z.string().min(8) }).parse(await request.json());
    await resetPassword(body.token, body.password);
    return await jsonOk({ ok: true });
  } catch (error) {
    return await handleRouteError(error);
  }
}
