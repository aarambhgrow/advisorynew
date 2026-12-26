import type { Notification } from "@prisma/client";
import { Resend } from "resend";
import { prisma } from "@/lib/db";
import { getSetting, SETTING_KEYS } from "@/lib/settings";

function render(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key: string) => vars[key] ?? "");
}

export async function enqueueNotification(input: {
  userId?: string;
  eventKey: string;
  toEmail?: string;
  vars: Record<string, string>;
}) {
  const template = await prisma.notificationTemplate.findUnique({
    where: { eventKey_channel: { eventKey: input.eventKey, channel: "EMAIL" } },
  });
  if (template && !template.isActive) {
    return prisma.notification.create({
      data: {
        userId: input.userId,
        channel: "EMAIL",
        eventKey: input.eventKey,
        toAddress: input.toEmail || "",
        subject: template.subject,
        body: template.body,
        status: "SKIPPED",
        error: "Template is disabled",
      },
    });
  }
  const subject = render(template?.subject || "AarambhGrow update", input.vars);
  const body = render(template?.body || "Hello {{customer_name}}", input.vars);
  return prisma.notification.create({
    data: {
      userId: input.userId,
      channel: "EMAIL",
      eventKey: input.eventKey,
      toAddress: input.toEmail || "",
      subject,
      body,
      status: "QUEUED",
    },
  });
}

// A crashed process leaves the message available for another run after five minutes.
export async function processNotifications() {
  const available = (now: Date) => ({
    status: "QUEUED" as const,
    OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
  });
  const pending = await prisma.notification.findMany({
    where: available(new Date()),
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  let processed = 0;
  for (const notification of pending) {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + 300_000);
    const { count } = await prisma.notification.updateMany({
      where: { id: notification.id, ...available(now) },
      data: { leaseUntil },
    });
    if (!count) continue;
    const result = await deliverNotification(notification);
    await prisma.notification.updateMany({
      where: { id: notification.id, leaseUntil, status: "QUEUED" },
      data: { ...result, leaseUntil: null },
    });
    processed++;
  }
  return processed;
}

async function deliverNotification(notification: Notification) {
  const template = await prisma.notificationTemplate.findUnique({
    where: { eventKey_channel: { eventKey: notification.eventKey, channel: notification.channel } },
  });
  if (template && !template.isActive) {
    return { status: "SKIPPED", error: "Template is disabled" } as const;
  }
  if (notification.channel !== "EMAIL") {
    return { status: "SKIPPED", error: "Channel disabled until credentials are added" } as const;
  }
  if (await getSetting(SETTING_KEYS.emailEnabled, "true") === "false") {
    return { status: "SKIPPED", error: "Email is disabled in settings" } as const;
  }
  const apiKey = await getSetting(SETTING_KEYS.resendApiKey);
  if (!apiKey || !notification.toAddress) {
    return { status: "SKIPPED", error: "Resend or recipient is not configured" } as const;
  }

  try {
    const resend = new Resend(apiKey);
    const fromName = await getSetting(SETTING_KEYS.resendFromName, "AarambhGrow");
    const fromEmail = await getSetting(SETTING_KEYS.resendFromEmail, "info@noreply.aarambhgrow.in");
    const replyTo = await getSetting(SETTING_KEYS.resendReplyTo);
    const { error } = await resend.emails.send({
      from: `${fromName} <${fromEmail}>`,
      to: notification.toAddress,
      subject: notification.subject || "AarambhGrow",
      text: notification.body,
      replyTo: replyTo || undefined,
    }, { idempotencyKey: `notification/${notification.id}` });
    if (error) return { status: "FAILED", error: error.message } as const;
    return { status: "SENT", sentAt: new Date(), error: null } as const;
  } catch (error) {
    return { status: "FAILED", error: error instanceof Error ? error.message : "Send failed" } as const;
  }
}
