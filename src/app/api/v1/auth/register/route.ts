import { NextResponse } from "next/server";
import { z } from "zod";
import { registerCustomer } from "@/modules/auth/service";
import { handleRouteError, jsonOk } from "@/lib/http";

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  mobile: z.string().optional(),
  password: z.string().min(8),
});

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json());
    const user = await registerCustomer(body);
    return await jsonOk({ id: user.id, name: user.name, email: user.email, kind: user.kind });
  } catch (error) {
    return await handleRouteError(error);
  }
}
