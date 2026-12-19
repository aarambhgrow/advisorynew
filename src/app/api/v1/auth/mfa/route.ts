import { NextResponse } from "next/server";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { markMfaVerified } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const user = await requireUser({ allowPendingMfa: true });
    await assertCsrf(request, user);
    const body = z.object({ action: z.enum(["setup", "verify"]), token: z.string().optional() }).parse(await request.json());
    if (body.action === "setup") {
      const secret = generateSecret();
      await prisma.user.update({ where: { id: user.id }, data: { mfaSecretEnc: encryptSecret(secret), mfaEnabled: false } });
      const uri = generateURI({ issuer: "AarambhGrow", label: user.email, secret });
      return await jsonOk({ qr: await QRCode.toDataURL(uri), secret });
    }
    if (!user.mfaSecretEnc || !body.token) return await jsonOk({ error: "MFA is not ready" }, { status: 400 });
    const result = await verify({ token: body.token, secret: decryptSecret(user.mfaSecretEnc) });
    const ok = typeof result === "boolean" ? result : Boolean((result as { valid?: boolean }).valid);
    if (!ok) return await jsonOk({ error: "Invalid authenticator code" }, { status: 400 });
    await prisma.user.update({ where: { id: user.id }, data: { mfaEnabled: true } });
    await markMfaVerified(user.sessionId);
    return await jsonOk({ ok: true });
  } catch (error) {
    return await handleRouteError(error);
  }
}
