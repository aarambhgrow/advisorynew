import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, isSuperAdmin } from "@/lib/rbac";
import { getSetting, getSettingsMap, setSetting, SETTING_KEYS } from "@/lib/settings";
import { mkdir, writeFile, unlink } from "fs/promises";
import path from "path";
import { writeAudit } from "@/lib/audit";
import { Resend } from "resend";
import Razorpay from "razorpay";

async function recordTest(channel: string, status: string, message = "") {
  await setSetting(`${channel}.lastTestAt`, new Date().toISOString());
  await setSetting(`${channel}.lastTestStatus`, message ? `${status}: ${message}` : status);
}

export async function GET() {
  try {
    const user = await requireUser();
    await assertPermission(user, "settings.view");
    if (!isSuperAdmin(user) && !(await getSetting("settings.allowAdmin"))) {
      // Super Admin is the intended owner of project settings. Other staff need explicit settings.view, already checked.
    }
    return await jsonOk({
      settings: await getSettingsMap(),
      webhookUrl: `${process.env.APP_URL || ""}/api/v1/payments/webhook`,
      markupBps: await getSetting("pricing.markupBps", "3000"),
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "settings.manage_settings");
    if (!isSuperAdmin(user)) return await jsonOk({ error: "Only Super Admin can change project settings" }, { status: 403 });
    const body = z.object({ values: z.record(z.string(), z.string()), test: z.enum(["resend", "razorpay", "r2", "sms", "whatsapp", "storage"]).optional() }).parse(await request.json());
    const chat = body.values["company.publicWhatsapp"];
    if (chat && !/^\+?[\d ()-]+$/.test(chat) || (chat && !/^[1-9]\d{7,14}$/.test(chat.replace(/\D/g, "")))) {
      return jsonOk({ error: "Enter a WhatsApp number with country code." }, {status:400});
    }
    const previousSettings = await getSettingsMap();
    for (const [key, value] of Object.entries(body.values)) {
      if (value === "" && key.includes(".") && !["company.publicWhatsapp","company.officeHours"].includes(key)) continue;
      await setSetting(key, value);
    }
    await writeAudit({
      actorId: user.id,
      action: "settings.update",
      entityType: "Setting",
      before: Object.fromEntries(Object.keys(body.values).map((key) => [key, previousSettings[key] ?? ""])),
      after: { keys: Object.keys(body.values) },
    });

    let testResult: { channel: string; status: string; error?: string } | undefined;
    try {
      if (body.test === "resend") {
        const apiKey = await getSetting("resend.apiKey");
        if (!apiKey) {
          await recordTest("resend", "missing", "Resend API key is not configured");
          return await jsonOk({ error: "Resend API key is not configured" }, { status: 400 });
        }
        const resend = new Resend(apiKey);
        await resend.emails.send({
          from: `${await getSetting("resend.fromName", "AarambhGrow")} <${await getSetting("resend.fromEmail", "info@aarambhgrow.in")}>`,
          to: user.email,
          subject: "AarambhGrow Resend test",
          text: "Resend is configured.",
        });
        await recordTest("resend", "ok");
        testResult = { channel: "resend", status: "SENT" };
      }
      if (body.test === "razorpay") {
        const keyId = await getSetting("razorpay.keyId");
        const keySecret = await getSetting("razorpay.keySecret");
        if (!keyId || !keySecret) {
          await recordTest("razorpay", "missing", "Razorpay keys are not configured");
          return await jsonOk({ error: "Razorpay keys are not configured" }, { status: 400 });
        }
        const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
        await razorpay.orders.create({ amount: 100, currency: "INR", receipt: "settings-test" });
        await recordTest("razorpay", "ok");
        testResult = { channel: "razorpay", status: "CONNECTED" };
      }
      if (body.test === "r2" || body.test === "storage") {
        const backend = body.test === "storage" ? await getSetting(SETTING_KEYS.storageBackend, "local") : "r2";
        if (backend === "r2" || body.test === "r2") {
          const { PutObjectCommand, S3Client } = await import("@aws-sdk/client-s3");
          const accountId = await getSetting("r2.accountId");
          const accessKey = await getSetting("r2.accessKey");
          const secretKey = await getSetting("r2.secretKey");
          const bucket = await getSetting("r2.bucket");
          if (!accountId || !accessKey || !secretKey || !bucket) {
            await recordTest(body.test === "storage" ? "storage" : "r2", "missing", "Cloudflare R2 is not configured");
            return await jsonOk({ error: "Cloudflare R2 is not configured" }, { status: 400 });
          }
          const client = new S3Client({
            region: "auto",
            endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
            credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
          });
          await client.send(new PutObjectCommand({ Bucket: bucket, Key: "health/aarambhgrow-write-test.txt", Body: "ok", ContentType: "text/plain" }));
          await recordTest("r2", "ok");
          if (body.test === "storage") await recordTest("storage", "ok");
          testResult = { channel: body.test, status: "CONNECTED" };
        } else {
          const configured = await getSetting(SETTING_KEYS.localRoot, process.env.LOCAL_STORAGE_ROOT || "./storage/private");
          const root = path.resolve(configured);
          await mkdir(root, { recursive: true });
          const probe = path.join(root, ".aarambhgrow-storage-test");
          await writeFile(probe, "ok");
          await unlink(probe).catch(() => undefined);
          await recordTest("storage", "ok");
          testResult = { channel: "storage", status: "CONNECTED" };
        }
      }
      if (body.test === "sms" || body.test === "whatsapp") {
        const secret = body.test === "sms" ? await getSetting(SETTING_KEYS.smsApiKey) : await getSetting(SETTING_KEYS.whatsappToken);
        const label = body.test === "sms" ? "SMS API key" : "WhatsApp token";
        if (!secret) {
          await recordTest(body.test, "missing", `${label} is not configured`);
          return await jsonOk({ error: `${label} is not configured` }, { status: 400 });
        }
        await recordTest(body.test, "skipped", "Channel disabled until credentials are added");
        testResult = { channel: body.test, status: "SKIPPED", error: "Channel disabled until credentials are added" };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Connection test failed";
      if (body.test) await recordTest(body.test === "r2" ? "r2" : body.test, "error", message);
      return await jsonOk({ error: message, settings: await getSettingsMap(), webhookUrl: `${process.env.APP_URL || ""}/api/v1/payments/webhook` }, { status: 400 });
    }
    return await jsonOk({
      settings: await getSettingsMap(),
      webhookUrl: `${process.env.APP_URL || ""}/api/v1/payments/webhook`,
      test: testResult,
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}
