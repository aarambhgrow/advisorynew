import { expect, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import { PrismaClient } from "@prisma/client";
import { generate } from "otplib";
import { createDecipheriv, scryptSync } from "crypto";

function loadEnv() {
  const raw = readFileSync(".env", "utf8");
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function decryptSecret(payload: string) {
  const secret = process.env.SETTINGS_ENCRYPTION_KEY || "";
  const key = scryptSync(secret, "aarambhgrow-settings", 32);
  const [ivHex, tagHex, dataHex] = payload.split(":");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
}

async function freshTotp(secret: string) {
  const period = 30;
  const remaining = period - (Math.floor(Date.now() / 1000) % period);
  if (remaining <= 4) await new Promise((resolve) => setTimeout(resolve, (remaining + 1) * 1000));
  return String(await generate({ secret }));
}

export async function loginAs(page: Page, email: string, password: string) {
  loadEnv();
  await page.goto("/login");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Password").fill(password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL(/\/(admin|ops|customer|mfa)/);
  if (page.url().includes("/mfa")) {
    const prisma = new PrismaClient();
    const user = await prisma.user.findUnique({ where: { email } });
    await prisma.$disconnect();
    if (!user?.mfaSecretEnc) throw new Error("MFA secret is not available for this staff account");
    const secret = decryptSecret(user.mfaSecretEnc);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const token = await freshTotp(secret);
      await page.locator('input[name="token"]').fill(token);
      await page.getByRole("button", { name: "Verify" }).click();
      const landed = await page.waitForURL(/\/admin/, { timeout: 8_000 }).then(() => true).catch(() => false);
      if (landed) break;
      if (attempt === 2) await page.waitForURL(/\/admin/);
      const remaining = 30 - (Math.floor(Date.now() / 1000) % 30);
      await new Promise((resolve) => setTimeout(resolve, remaining * 1000 + 500));
    }
  }
  await expect(page.getByLabel("Account menu")).toBeVisible();
}

export const viewports = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}
