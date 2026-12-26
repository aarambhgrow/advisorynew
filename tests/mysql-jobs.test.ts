import { randomUUID } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { sha256 } from "@/lib/crypto";
import { enqueueNotification, processNotifications } from "@/modules/notifications/service";

const fixture = vi.hoisted(() => ({ eventKey: "test." + crypto.randomUUID(), send: vi.fn(), emailEnabled: "true" }));
// Limit the worker's scan to this test's rows, even on a shared development database.
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient().$extends({
    query: {
      notification: {
        findMany({ args, query }) {
          args.where = { ...args.where, eventKey: fixture.eventKey };
          return query(args);
        },
      },
    },
  });
  return { prisma };
});
vi.mock("resend", () => ({ Resend: class { emails = { send: fixture.send }; } }));
vi.mock("@/lib/settings", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/settings")>(),
  getSetting: async (key: string) => key === "features.email" ? fixture.emailEnabled : "fixture",
}));

const key = randomUUID();
const keyHash = sha256(key);
afterAll(async () => {
  await prisma.rateLimit.deleteMany({ where: { keyHash } });
  await prisma.notification.deleteMany({ where: { eventKey: fixture.eventKey } });
  await prisma.$disconnect();
});

it("limits simultaneous attempts and starts a new window after expiry", async () => {
  const attempt = () => rateLimit(key, 5, 900);
  const results = await Promise.all(Array.from({ length: 12 }, attempt));
  expect(results.filter(result => result.allowed)).toHaveLength(5);
  expect(await attempt()).toEqual({ allowed: false, remaining: 0 });
  await prisma.rateLimit.update({ where: { keyHash }, data: { expiresAt: new Date(0) } });
  expect(await attempt()).toEqual({ allowed: true, remaining: 4 });
});

const enqueue = () => enqueueNotification({
  eventKey: fixture.eventKey, toEmail: "test@example.invalid", vars: {},
});

it("sends a queued email only once across overlapping runs", async () => {
  fixture.send.mockResolvedValue({ error: null });
  const { id } = await enqueue();
  expect(fixture.send).not.toHaveBeenCalled();
  await Promise.all([processNotifications(), processNotifications()]);
  expect(fixture.send).toHaveBeenCalledTimes(1);
  expect(fixture.send).toHaveBeenCalledWith(expect.anything(), { idempotencyKey: "notification/" + id });
  expect(await prisma.notification.findUnique({ where: { id } })).toMatchObject({ status: "SENT", leaseUntil: null });
});

it("respects active leases, recovers expired ones and records provider failures", async () => {
  const { id } = await enqueue();
  const lease = (leaseUntil: Date) => prisma.notification.update({ where: { id }, data: { leaseUntil } });
  await lease(new Date(Date.now() + 60_000));
  expect(await processNotifications()).toBe(0);
  await lease(new Date(0));
  fixture.send.mockResolvedValue({ error: { message: "Rejected" } });
  expect(await processNotifications()).toBe(1);
  expect(await prisma.notification.findUnique({ where: { id } })).toMatchObject({ status: "FAILED", error: "Rejected" });
});

it("skips queued emails while email is disabled in settings", async () => {
  fixture.send.mockClear();
  fixture.emailEnabled = "false";
  try {
    const { id } = await enqueue();
    expect(await processNotifications()).toBe(1);
    expect(fixture.send).not.toHaveBeenCalled();
    expect(await prisma.notification.findUnique({ where: { id } })).toMatchObject({ status: "SKIPPED", error: "Email is disabled in settings" });
  } finally {
    fixture.emailEnabled = "true";
  }
});
