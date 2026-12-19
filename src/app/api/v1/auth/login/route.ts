import { NextResponse } from "next/server";
import { z } from "zod";
import { loginWithPassword } from "@/modules/auth/service";
import { clientIp, handleRouteError, jsonOk } from "@/lib/http";

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const result = await loginWithPassword(body.email, body.password, await clientIp());
    return await jsonOk({
      id: result.user.id,
      name: result.user.name,
      kind: result.user.kind,
      needsMfa: result.needsMfa,
      needsMfaSetup: result.needsMfaSetup,
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}
