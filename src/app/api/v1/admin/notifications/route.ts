import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { getSetting, setSetting } from "@/lib/settings";
import { enqueueNotification } from "@/modules/notifications/service";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "notifications.view");
    const view = new URL(request.url).searchParams.get("view");
    const templates = await prisma.notificationTemplate.findMany({ orderBy: { eventKey: "asc" } });
    if (view !== "inbox") return await jsonOk({ templates });
    const lastSeen = await getSetting(`notifications.lastSeen.${user.id}`);
    const notifications = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return await jsonOk({
      templates,
      lastSeen: lastSeen || null,
      notifications: notifications.map((row) => ({
        ...row,
        unread: !lastSeen || row.createdAt > new Date(lastSeen),
      })),
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "notifications.edit");
    const raw = await request.json();
    if (raw?.action === "seen") {
      await setSetting(`notifications.lastSeen.${user.id}`, new Date().toISOString());
      return await jsonOk({ ok: true });
    }
    if (raw?.action === "test") {
      const body = z.object({ id: z.string() }).parse(raw);
      const template = await prisma.notificationTemplate.findUnique({ where: { id: body.id } });
      if (!template) return await jsonOk({ error: "Template not found" }, { status: 404 });
      if (!template.isActive) return await jsonOk({ error: "Disabled templates are not delivered", status: "SKIPPED" }, { status: 400 });
      const notification = await enqueueNotification({
        userId: user.id,
        eventKey: template.eventKey,
        toEmail: user.email,
        vars: { customer_name: user.name, order_id: "TEST", service_name: "Template test", current_stage: "Test", acknowledgement_number: "", assigned_team: "", portal_link: "/admin/notifications" },
      });
      const latest = await prisma.notification.findUnique({ where: { id: notification.id } });
      return await jsonOk({ notification: latest, status: latest?.status || notification.status, error: latest?.error || null });
    }
    const body = z.object({ id: z.string(), subject: z.string(), body: z.string(), isActive: z.boolean() }).parse(raw);
    const template = await prisma.notificationTemplate.update({ where: { id: body.id }, data: body });
    return await jsonOk({ template });
  } catch (error) {
    return await handleRouteError(error);
  }
}
