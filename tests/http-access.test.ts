import { readFileSync } from "fs";
import path from "path";
import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { privilegedMfaRequired } from "../src/lib/rbac";
import type { SessionUser } from "../src/lib/session";

function loadEnv() {
  if (process.env.DATABASE_URL) return;
  const raw = readFileSync(path.resolve(__dirname, "../.env"), "utf8");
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

const base = process.env.APP_URL || "http://localhost:3000";
const prisma = new PrismaClient();
const staffPassword = "StaffPass1!";

function cookieHeader(response: Response) {
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  return cookies.map((row) => row.split(";")[0]).join("; ");
}

function csrfFromCookie(cookie: string) {
  return cookie.split("; ").find((row) => row.startsWith("ag_csrf="))?.split("=")[1] || "";
}

async function login(email: string, password: string) {
  const response = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  return { response, data, cookie: cookieHeader(response) };
}

async function ensureStaff(email: string, name: string, roleName: string) {
  const passwordHash = await argon2.hash(staffPassword, { type: argon2.argon2id });
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, kind: "STAFF", status: "ACTIVE", name },
    create: { email, passwordHash, kind: "STAFF", status: "ACTIVE", name },
  });
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  await prisma.userRole.deleteMany({ where: { userId: user.id } });
  await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
  return user;
}

describe("privileged MFA gate", () => {
  it("requires MFA for Super Admin, Admin and Finance Manager until verified", () => {
    const user = { kind: "STAFF", roleNames: ["Super Admin"], mfaEnabled: false, mfaVerified: false } as SessionUser;
    expect(privilegedMfaRequired(user)).toBe(true);
    expect(privilegedMfaRequired({ ...user, mfaEnabled: true, mfaVerified: true })).toBe(false);
    expect(privilegedMfaRequired({ ...user, roleNames: ["Sales Executive"], mfaEnabled: false, mfaVerified: true })).toBe(false);
  });
});

describe("HTTP allow deny and ownership", () => {
  let salesExecEmail = "scope.sales@example.com";
  let serviceExecEmail = "scope.service@example.com";
  let unassignedOrderId = "";
  let assetId = "";
  let ticketId = "";

  beforeAll(async () => {
    await ensureStaff(salesExecEmail, "Scope Sales", "Sales Executive");
    await ensureStaff(serviceExecEmail, "Scope Service", "Service Executive");
    const buyer = await prisma.user.findUnique({ where: { email: "buyer.a@example.com" } });
    const applications = buyer
      ? await prisma.applicationReference.findMany({
          where: { order: { userId: buyer.id }, OR: [{ certificateAssetId: { not: null } }, { acknowledgementAssetId: { not: null } }] },
          orderBy: { updatedAt: "desc" },
        })
      : [];
    const application = applications[0] || null;
    const order = application
      ? await prisma.order.findUnique({ where: { id: application.orderId } })
      : buyer
        ? await prisma.order.findFirst({ where: { userId: buyer.id }, orderBy: { createdAt: "desc" } })
        : null;
    unassignedOrderId = order?.id || "";
    if (order) {
      await prisma.order.update({ where: { id: order.id }, data: { assignedEmployeeId: null } });
      const document = await prisma.document.findFirst({ where: { orderId: order.id }, include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } } });
      const usage = await prisma.mediaUsage.findFirst({ where: { refId: order.id } });
      assetId = document?.versions[0]?.assetId || application?.certificateAssetId || application?.acknowledgementAssetId || usage?.assetId || "";
      const existing = await prisma.queryTicket.findFirst({ where: { orderId: order.id } });
      if (existing) ticketId = existing.id;
      else if (buyer) {
        const sequence = await prisma.numberSequence.update({ where: { id: "ticket" }, data: { nextVal: { increment: 1 } } });
        const ticket = await prisma.queryTicket.create({
          data: {
            ticketNumber: `${sequence.prefix}-${String(sequence.nextVal - 1).padStart(5, "0")}`,
            customerId: buyer.id,
            orderId: order.id,
            subject: "Scope check",
            category: "GENERAL",
            description: "Data scope HTTP test",
            messages: { create: { authorId: buyer.id, body: "Data scope HTTP test" } },
          },
        });
        ticketId = ticket.id;
      }
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("denies unauthenticated staff APIs", async () => {
    const response = await fetch(`${base}/api/v1/admin/services`);
    expect(response.status).toBe(401);
  });

  it("denies a customer from admin services and another customer's order", async () => {
    const buyerA = await login("buyer.a@example.com", "CustomerPass1");
    const buyerB = await login("buyer.b@example.com", "CustomerPass1");
    expect(buyerA.response.ok).toBe(true);
    expect(buyerB.response.ok).toBe(true);
    const denied = await fetch(`${base}/api/v1/admin/services`, { headers: { cookie: buyerA.cookie } });
    expect(denied.status).toBe(403);

    const orders = await fetch(`${base}/api/v1/customer/orders`, { headers: { cookie: buyerA.cookie } });
    const payload = await orders.json() as { orders?: { id: string }[] };
    const orderId = payload.orders?.[0]?.id;
    if (!orderId) return;
    const other = await fetch(`${base}/api/v1/customer/orders/${orderId}`, { headers: { cookie: buyerB.cookie } });
    expect(other.status).toBe(404);
  });

  it("allows a Sales Executive to view services and denies finance and employees", async () => {
    const staff = await login(salesExecEmail, staffPassword);
    expect(staff.response.ok).toBe(true);
    const allowed = await fetch(`${base}/api/v1/admin/services`, { headers: { cookie: staff.cookie } });
    expect(allowed.status).toBe(200);
    const body = await allowed.json() as { services?: { costPaise?: number }[] };
    expect(body.services?.some((service) => service.costPaise != null)).toBe(false);
    const finance = await fetch(`${base}/api/v1/admin/finance`, { headers: { cookie: staff.cookie } });
    expect(finance.status).toBe(403);
    const employees = await fetch(`${base}/api/v1/admin/employees`, { headers: { cookie: staff.cookie } });
    expect(employees.status).toBe(403);
  });

  it("denies Service Executive access to an unassigned order, file, and query reply", async () => {
    expect(unassignedOrderId).toBeTruthy();
    const staff = await login(serviceExecEmail, staffPassword);
    expect(staff.response.ok).toBe(true);
    const order = await fetch(`${base}/api/v1/ops/orders/${unassignedOrderId}`, { headers: { cookie: staff.cookie } });
    expect(order.status).toBe(404);
    expect(assetId).toBeTruthy();
    const token = await fetch(`${base}/api/v1/media/${assetId}/token`, { headers: { cookie: staff.cookie } });
    expect(token.status).toBe(403);
    const download = await fetch(`${base}/api/v1/media/${assetId}`, { headers: { cookie: staff.cookie } });
    expect(download.status).toBe(403);
    if (ticketId) {
      const reply = await fetch(`${base}/api/v1/queries/${ticketId}`, {
        method: "POST",
        headers: { cookie: staff.cookie, "Content-Type": "application/json", "x-csrf-token": decodeURIComponent(csrfFromCookie(staff.cookie)) },
        body: JSON.stringify({ message: "Out of scope reply" }),
      });
      expect(reply.status).toBe(404);
    }
  });

  it("records the final access-log status after a permission deny", async () => {
    const buyerA = await login("buyer.a@example.com", "CustomerPass1");
    const before = new Date();
    const denied = await fetch(`${base}/api/v1/admin/services`, { headers: { cookie: buyerA.cookie } });
    expect(denied.status).toBe(403);
    const log = await prisma.accessLog.findFirst({
      where: { createdAt: { gte: before }, status: 403, path: { contains: "admin/services" } },
      orderBy: { createdAt: "desc" },
    });
    expect(log?.status).toBe(403);
  });
});
