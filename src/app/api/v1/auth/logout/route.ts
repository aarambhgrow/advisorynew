import { jsonOk } from "@/lib/http";
import { NextResponse } from "next/server";
import { logoutCurrent } from "@/modules/auth/service";

export async function POST() {
  await logoutCurrent();
  return await jsonOk({ ok: true });
}
