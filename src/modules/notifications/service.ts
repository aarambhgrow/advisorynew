import { Queue } from "bullmq";
import { Resend } from "resend";
import { prisma } from "@/lib/db";
import { getRedis } from "@/lib/rate-limit";
import { flagEnabled, getSetting, SETTING_KEYS } from "@/lib/settings";

export const notificationQueueName = "aarambhgrow-notifications";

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
  const notification = await prisma.notification.create({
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

  try {
    const queue = new Queue(notificationQueueName, { connection: getRedis() });
    await queue.add("send", { notificationId: notification.id });
    await queue.close();
  } catch {
    await deliverNotification(notification.id);
  }
  return notification;
}

export async function deliverNotification(notificationId: string) {
  const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!notification) return;
  const template = await prisma.notificationTemplate.findUnique({
    where: { eventKey_channel: { eventKey: notification.eventKey, channel: notification.channel } },
  });
  if (template && !template.isActive) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: "SKIPPED", error: "Template is disabled" },
    });
    return;
  }

  if (notification.channel !== "EMAIL") {
    const enabled = notification.channel === "SMS" ? await flagEnabled(SETTING_KEYS.smsEnabled) : await flagEnabled(SETTING_KEYS.whatsappEnabled);
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: enabled ? "SKIPPED" : "SKIPPED", error: "Channel disabled until credentials are added" },
    });
    return;
  }

  const apiKey = await getSetting(SETTING_KEYS.resendApiKey);
  if (!apiKey || !notification.toAddress) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: "SKIPPED", error: "Resend is not configured" },
    });
    return;
  }

  try {
    const resend = new Resend(apiKey);
    const fromName = await getSetting(SETTING_KEYS.resendFromName, "AarambhGrow");
    const fromEmail = await getSetting(SETTING_KEYS.resendFromEmail, "info@aarambhgrow.in");
    const replyTo = await getSetting(SETTING_KEYS.resendReplyTo);
    await resend.emails.send({
      from: `${fromName} <${fromEmail}>`,
      to: notification.toAddress,
      subject: notification.subject || "AarambhGrow",
      text: notification.body,
      replyTo: replyTo || undefined,
    });
    await prisma.notification.update({ where: { id: notification.id }, data: { status: "SENT", sentAt: new Date() } });
  } catch (error) {
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: "FAILED", error: error instanceof Error ? error.message : "Send failed" },
    });
  }
}
