import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getSessionUser, type SessionUser } from "@/lib/session";
import { prisma } from "@/lib/db";

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function jsonOk(body: unknown, init?: ResponseInit, userId?: string) {
  const status = typeof init?.status === "number" ? init.status : 200;
  try {
    const access = await requestAccessContext();
    await logAccess(access.path, access.method, status, userId).catch(() => undefined);
  } catch {
    // Access logging must not hide the API response.
  }
  return NextResponse.json(body, init);
}

export async function clientIp() {
  const headerStore = await headers();
  return headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

export async function requestAccessContext() {
  const headerStore = await headers();
  const path =
    headerStore.get("x-pathname") ||
    headerStore.get("x-invoke-path") ||
    headerStore.get("next-url") ||
    headerStore.get("x-url") ||
    (() => {
      const referer = headerStore.get("referer");
      if (!referer) return "/";
      try {
        return new URL(referer).pathname;
      } catch {
        return "/";
      }
    })();
  const method = headerStore.get("x-invoke-method") || headerStore.get("x-method") || "GET";
  return { path, method };
}

export async function requireUser(options?: { allowPendingMfa?: boolean }) {
  const user = await getSessionUser();
  if (!user) {
    const error = new Error("Authentication required");
    (error as Error & { status: number }).status = 401;
    throw error;
  }
  const { privilegedMfaRequired } = await import("@/lib/rbac");
  if (!options?.allowPendingMfa && privilegedMfaRequired(user)) {
    const error = new Error("MFA verification required");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  return user;
}

export async function requireCustomer() {
  const user = await requireUser();
  if (user.kind !== "CUSTOMER") {
    const error = new Error("Customer access only");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  return user;
}

export async function assertCsrf(request: Request, user: SessionUser) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const headerStore = await headers();
  const token = headerStore.get("x-csrf-token") || request.headers.get("x-csrf-token");
  if (!token || token !== user.csrfToken) {
    const error = new Error("Invalid CSRF token");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
}

export async function logAccess(path: string, method: string, status: number, userId?: string) {
  await prisma.accessLog.create({
    data: {
      userId: userId ?? null,
      path,
      method,
      status,
      ipAddress: await clientIp(),
    },
  });
}

export async function handleRouteError(error: unknown) {
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 500;
  const message = error instanceof Error ? error.message : "Unexpected error";
  try {
    const access = await requestAccessContext();
    await logAccess(access.path, access.method, status || 500).catch(() => undefined);
  } catch {
    // Access logging must not hide the API error response.
  }
  return jsonError(status === 500 ? "Unexpected error" : message, status || 500);
}
