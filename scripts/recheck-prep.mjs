import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { PrismaClient } from "@prisma/client";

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

loadEnv();
const prisma = new PrismaClient();
const action = process.argv[2];

if (action === "enable-coupon") {
  await prisma.setting.upsert({
    where: { key: "features.coupons" },
    update: { value: "true" },
    create: { key: "features.coupons", value: "true", encrypted: false },
  });
  await prisma.coupon.upsert({
    where: { code: "RECHECK10" },
    update: { description: "Recheck coupon", percentOffBps: 1000, amountOffPaise: null, isActive: true },
    create: { code: "RECHECK10", description: "Recheck coupon", percentOffBps: 1000, isActive: true },
  });
  console.log("coupon-ready");
} else if (action === "disable-coupon") {
  await prisma.setting.upsert({
    where: { key: "features.coupons" },
    update: { value: "false" },
    create: { key: "features.coupons", value: "false", encrypted: false },
  });
  await prisma.coupon.updateMany({ where: { code: "RECHECK10" }, data: { isActive: false } });
  console.log("coupon-disabled");
} else if (action === "file-form") {
  const form = await prisma.dynamicForm.findUnique({ where: { slug: "gst-registration-information" } });
  if (!form) throw new Error("GST form missing");
  await prisma.formField.upsert({
    where: { formId_fieldKey: { formId: form.id, fieldKey: "idProof" } },
    update: { label: "Identity proof", fieldType: "FILE", required: true, sortOrder: 20 },
    create: { formId: form.id, fieldKey: "idProof", label: "Identity proof", fieldType: "FILE", required: true, sortOrder: 20 },
  });
  const submission = await prisma.formSubmission.findFirst({
    where: { formId: form.id },
    orderBy: { createdAt: "desc" },
  });
  if (submission) {
    await prisma.formSubmission.update({ where: { id: submission.id }, data: { status: "DRAFT" } });
    console.log(submission.id);
  } else {
    console.log("no-submission");
  }
} else if (action === "confirm-fee") {
  const order = await prisma.order.findFirst({ where: { orderNumber: "AG-00002" } });
  if (!order) throw new Error("AG-00002 missing");
  await prisma.order.update({ where: { id: order.id }, data: { governmentConfirmedPaise: 10000 } });
  console.log(order.id);
} else if (action === "write-sample") {
  mkdirSync("/tmp/aarambh-recheck", { recursive: true });
  writeFileSync("/tmp/aarambh-recheck/id-proof.pdf", "%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
  console.log("/tmp/aarambh-recheck/id-proof.pdf");
} else {
  throw new Error("Unknown action");
}

await prisma.$disconnect();
