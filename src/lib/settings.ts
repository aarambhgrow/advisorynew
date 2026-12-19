import { prisma } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

export const SETTING_KEYS = {
  companyName: "company.name",
  companyEmail: "company.email",
  companyPhone: "company.phone",
  companyAddress: "company.address",
  gstin: "company.gstin",
  invoicePrefix: "invoice.prefix",
  markupBps: "pricing.markupBps",
  customPackageEnabled: "features.customPackage",
  couponsEnabled: "features.coupons",
  passwordLoginEnabled: "features.passwordLogin",
  mobileOtpEnabled: "features.mobileOtp",
  smsEnabled: "features.sms",
  whatsappEnabled: "features.whatsapp",
  localTestPayments: "features.localTestPayments",
  razorpayKeyId: "razorpay.keyId",
  razorpayKeySecret: "razorpay.keySecret",
  razorpayWebhookSecret: "razorpay.webhookSecret",
  razorpayMode: "razorpay.mode",
  resendApiKey: "resend.apiKey",
  resendFromName: "resend.fromName",
  resendFromEmail: "resend.fromEmail",
  resendReplyTo: "resend.replyTo",
  smsProvider: "sms.provider",
  smsApiKey: "sms.apiKey",
  smsSender: "sms.sender",
  whatsappProvider: "whatsapp.provider",
  whatsappToken: "whatsapp.token",
  whatsappPhoneId: "whatsapp.phoneId",
  localRoot: "storage.localRoot",
  maxUploadMb: "storage.maxUploadMb",
  allowedMime: "storage.allowedMime",
  imageMaxWidth: "storage.imageMaxWidth",
  imageQuality: "storage.imageQuality",
  r2AccountId: "r2.accountId",
  r2AccessKey: "r2.accessKey",
  r2SecretKey: "r2.secretKey",
  razorpayEnabledMethods: "razorpay.enabledMethods",
  r2Bucket: "r2.bucket",
  r2BucketMode: "r2.bucketMode",
  r2PublicBase: "r2.publicBase",
  storageBackend: "storage.backend",
  emailEnabled: "features.email",
  logoAssetId: "company.logoAssetId",
  defaultGstBps: "pricing.defaultGstBps",
  includeGovernmentInMarkup: "pricing.includeGovernmentInMarkup",
  invoiceDisplayName: "invoice.displayName",
  invoiceFooter: "invoice.footer",
  passwordMinLength: "auth.passwordMinLength",
  sessionHours: "auth.sessionHours",
  maxFailedLogins: "auth.maxFailedLogins",
  razorpayLastTestAt: "razorpay.lastTestAt",
  razorpayLastTestStatus: "razorpay.lastTestStatus",
  resendLastTestAt: "resend.lastTestAt",
  resendLastTestStatus: "resend.lastTestStatus",
  smsLastTestAt: "sms.lastTestAt",
  smsLastTestStatus: "sms.lastTestStatus",
  whatsappLastTestAt: "whatsapp.lastTestAt",
  whatsappLastTestStatus: "whatsapp.lastTestStatus",
  r2LastTestAt: "r2.lastTestAt",
  r2LastTestStatus: "r2.lastTestStatus",
  storageLastTestAt: "storage.lastTestAt",
  storageLastTestStatus: "storage.lastTestStatus",
} as const;

export function toPublicSettings(rows: { key: string; value: string; encrypted: boolean }[]) {
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.encrypted ? "" : row.value;
    if (row.encrypted && row.value) map[`${row.key}.configured`] = "true";
  }
  return map;
}

const SECRET_KEYS = new Set<string>([
  SETTING_KEYS.razorpayKeySecret,
  SETTING_KEYS.razorpayWebhookSecret,
  SETTING_KEYS.resendApiKey,
  SETTING_KEYS.smsApiKey,
  SETTING_KEYS.whatsappToken,
  SETTING_KEYS.r2AccessKey,
  SETTING_KEYS.r2SecretKey,
]);

// Treat the environment as one credential set, never mix accounts with database keys.
function razorpayEnvironment() {
  const id = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const webhook = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";
  if (!id && !secret && !webhook) return null;
  return new Map([
    [SETTING_KEYS.razorpayKeyId, id],
    [SETTING_KEYS.razorpayKeySecret, secret],
    [SETTING_KEYS.razorpayWebhookSecret, webhook],
    [SETTING_KEYS.razorpayMode, id.startsWith("rzp_live_") ? "live" : "test"],
  ] as [string,string][]);
}

export async function getSetting(key: string, fallback = "") {
  const override = razorpayEnvironment()?.get(key);
  if (override !== undefined) return override;
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) return fallback;
  if (row.encrypted) {
    try {
      return decryptSecret(row.value);
    } catch {
      return fallback;
    }
  }
  return row.value;
}

export async function getSettingsMap() {
  const rows = await prisma.setting.findMany();
  const env = razorpayEnvironment();
  const settings = toPublicSettings(rows.filter(row => !env?.has(row.key)));
  if (env) {
    settings["razorpay.environment"] = "true";
    for (const [key,value] of env) {
      if (SECRET_KEYS.has(key)) settings[key+".configured"] = String(Boolean(value));
      else settings[key] = value;
    }
  }
  return settings;
}

export async function setSetting(key: string, value: string) {
  const encrypted = SECRET_KEYS.has(key);
  const stored = encrypted && value ? encryptSecret(value) : value;
  await prisma.setting.upsert({
    where: { key },
    update: { value: stored, encrypted },
    create: { key, value: stored, encrypted },
  });
}

export async function flagEnabled(key: string, fallback = false) {
  const value = await getSetting(key, fallback ? "true" : "false");
  return value === "true";
}
