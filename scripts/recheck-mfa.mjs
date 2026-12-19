import { readFileSync } from "fs";
import { PrismaClient } from "@prisma/client";
import { generate, verify } from "otplib";
import { createDecipheriv, scryptSync } from "crypto";

function loadEnv() {
  const raw = readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function decryptSecret(payload) {
  const secret = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!secret || secret.length < 16) throw new Error("SETTINGS_ENCRYPTION_KEY is not configured");
  const key = scryptSync(secret, "aarambhgrow-settings", 32);
  const [ivHex, tagHex, dataHex] = payload.split(":");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}

loadEnv();
const prisma = new PrismaClient();
const user = await prisma.user.findUnique({ where: { email: "admin@aarambhgrow.in" } });
if (!user?.mfaSecretEnc) throw new Error("MFA secret missing");
const secret = decryptSecret(user.mfaSecretEnc);
const token = await generate({ secret });
const result = await verify({ token: String(token), secret });
const ok = typeof result === "boolean" ? result : Boolean(result?.valid);
if (process.argv[2] === "check") {
  process.stdout.write(ok ? "valid" : "invalid");
} else {
  process.stdout.write(String(token));
}
await prisma.$disconnect();
