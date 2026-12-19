import { prisma } from "@/lib/db";
import type { DataScope } from "@prisma/client";
import type { SessionUser } from "@/lib/session";

const SCOPE_RANK: Record<DataScope, number> = {
  OWN: 1,
  ASSIGNED: 2,
  DEPARTMENT: 3,
  BRANCH: 4,
  ALL: 5,
};

export type EffectivePermission = {
  code: string;
  scope: DataScope;
};

export async function getEffectivePermissions(userId: string): Promise<EffectivePermission[]> {
  const rows = await prisma.userRole.findMany({
    where: { userId, role: { isActive: true } },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  const map = new Map<string, DataScope>();
  for (const userRole of rows) {
    for (const grant of userRole.role.permissions) {
      const current = map.get(grant.permission.code);
      if (!current || SCOPE_RANK[grant.dataScope] > SCOPE_RANK[current]) {
        map.set(grant.permission.code, grant.dataScope);
      }
    }
  }
  return [...map.entries()].map(([code, scope]) => ({ code, scope }));
}

export function isSuperAdmin(user: SessionUser) {
  return user.roleNames.includes("Super Admin");
}

export async function hasPermission(user: SessionUser, code: string) {
  if (user.kind !== "STAFF") return false;
  if (isSuperAdmin(user)) return true;
  const permissions = await getEffectivePermissions(user.id);
  return permissions.some((item) => item.code === code);
}

export async function permissionScope(user: SessionUser, code: string): Promise<DataScope | null> {
  if (user.kind !== "STAFF") return null;
  if (isSuperAdmin(user)) return "ALL";
  const permissions = await getEffectivePermissions(user.id);
  return permissions.find((item) => item.code === code)?.scope ?? null;
}

export function isPrivilegedStaff(user: SessionUser) {
  return user.kind === "STAFF" && user.roleNames.some((name) => ["Super Admin", "Admin", "Finance Manager"].includes(name));
}

export function privilegedMfaRequired(user: SessionUser) {
  return isPrivilegedStaff(user) && (!user.mfaEnabled || !user.mfaVerified);
}

export async function assertPermission(user: SessionUser | null, code: string) {
  if (!user) {
    const error = new Error("Authentication required");
    (error as Error & { status: number }).status = 401;
    throw error;
  }
  if (user.kind !== "STAFF") {
    const error = new Error("Permission denied");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  if (privilegedMfaRequired(user)) {
    const error = new Error("MFA verification required");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  if (!(await hasPermission(user, code))) {
    const error = new Error("Permission denied");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
}

export async function assertOrderAccess(user: SessionUser, orderId: string, permission = "orders.view") {
  const scope = await permissionScope(user, permission);
  const order = await (await import("@/lib/db")).prisma.order.findFirst({
    where: { id: orderId, ...orderScopeWhere(user, scope) },
    select: { id: true, assignedEmployeeId: true, userId: true },
  });
  if (!order) {
    const error = new Error("Order not found");
    (error as Error & { status: number }).status = 404;
    throw error;
  }
  return order;
}

export function canDelegate(actorCodes: Set<string>, requestedCodes: string[], actorIsSuperAdmin: boolean) {
  if (actorIsSuperAdmin) return true;
  return requestedCodes.every((code) => actorCodes.has(code));
}

export function orderScopeWhere(user: SessionUser, scope: DataScope | null) {
  if (!scope || scope === "ALL") return {};
  if (scope === "ASSIGNED" || scope === "OWN") return { assignedEmployeeId: user.id };
  if (scope === "DEPARTMENT") return { assignee: { departmentId: user.departmentId ?? "__none__" } };
  if (scope === "BRANCH") return { assignee: { branchCode: user.branchCode ?? "__none__" } };
  return { assignedEmployeeId: user.id };
}
