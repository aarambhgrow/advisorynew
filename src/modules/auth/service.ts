import argon2 from "argon2";
import { prisma } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { createSession, destroySession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { enqueueNotification } from "@/modules/notifications/service";
import { flagEnabled, SETTING_KEYS } from "@/lib/settings";

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

export async function registerCustomer(input: { name: string; email: string; mobile?: string; password: string }) {
  const existing = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
  if (existing) throw Object.assign(new Error("An account with this email already exists"), { status: 409 });
  const user = await prisma.user.create({
    data: {
      kind: "CUSTOMER",
      name: input.name,
      email: input.email.toLowerCase(),
      mobile: input.mobile || null,
      passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
      customerProfile: { create: {} },
    },
  });
  await createSession(user.id, true);
  await enqueueNotification({
    userId: user.id,
    eventKey: "registration.completed",
    toEmail: user.email,
    vars: { customer_name: user.name, portal_link: `${process.env.APP_URL}/customer` },
  });
  await writeAudit({ actorId: user.id, action: "customer.register", entityType: "User", entityId: user.id });
  return user;
}

export async function loginWithPassword(email: string, password: string, ip: string) {
  if (!(await flagEnabled(SETTING_KEYS.passwordLoginEnabled, true))) {
    throw Object.assign(new Error("Password login is disabled"), { status: 403 });
  }
  const limit = await rateLimit(`login:${ip}:${email.toLowerCase()}`, 10, 15 * 60);
  if (!limit.allowed) throw Object.assign(new Error("Too many login attempts. Try again later."), { status: 429 });

  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: { roles: { include: { role: true } } },
  });
  if (!user || !user.passwordHash) throw Object.assign(new Error("Invalid email or password"), { status: 401 });
  if (user.status !== "ACTIVE") throw Object.assign(new Error("This account is suspended"), { status: 403 });
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw Object.assign(new Error("Account is temporarily locked"), { status: 423 });
  }

  const ok = await argon2.verify(user.passwordHash, password);
  if (!ok) {
    const failedLoginCount = user.failedLoginCount + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount,
        lockedUntil: failedLoginCount >= MAX_FAILURES ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null,
      },
    });
    throw Object.assign(new Error("Invalid email or password"), { status: 401 });
  }

  const privileged = user.roles.some((row) => ["Super Admin", "Admin", "Finance Manager"].includes(row.role.name));
  const needsMfa = user.mfaEnabled || privileged;
  const needsMfaSetup = privileged && !user.mfaEnabled;
  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await createSession(user.id, !needsMfa);
  await writeAudit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id, ipAddress: ip });
  return { user, needsMfa, needsMfaSetup };
}

export async function logoutCurrent() {
  await destroySession();
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) return;
  const token = randomToken();
  await prisma.passwordReset.create({
    data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
  });
  await enqueueNotification({
    userId: user.id,
    eventKey: "password.reset",
    toEmail: user.email,
    vars: {
      customer_name: user.name,
      portal_link: `${process.env.APP_URL}/reset-password?token=${token}`,
    },
  });
}

export async function resetPassword(token: string, password: string) {
  const row = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) {
    throw Object.assign(new Error("Reset link is invalid or expired"), { status: 400 });
  }
  await prisma.user.update({
    where: { id: row.userId },
    data: { passwordHash: await argon2.hash(password, { type: argon2.argon2id }), failedLoginCount: 0, lockedUntil: null },
  });
  await prisma.passwordReset.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  await prisma.session.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } });
}
