import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, canDelegate, getEffectivePermissions, isSuperAdmin } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { staffSafeUsers } from "@/lib/staff-safe";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "roles.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams, { sort: "name" });
    let roles = await prisma.role.findMany({ include: { permissions: { include: { permission: true } }, users: { include: { user: { select: { id: true, name: true, email: true } } } } } });
    roles = roles.filter((role) => matchesQuery([role.name, role.description], query.q));
    roles = sortRows(roles, { ...query, direction: url.searchParams.get("direction") === "desc" ? "desc" : "asc" }, { name: (role) => role.name });
    const page = paginateRows(roles, query);
    return await jsonOk({
      roles: page.rows,
      permissions: await prisma.permission.findMany({ orderBy: [{ module: "asc" }, { action: "asc" }] }),
      staff: staffSafeUsers(await prisma.user.findMany({ where: { kind: "STAFF" }, include: { roles: { include: { role: true } }, department: true } })),
      ...listMeta(query, page.total),
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "roles.edit");
    const body = z.object({
      id: z.string().optional(),
      name: z.string().min(2),
      description: z.string(),
      isActive: z.boolean().optional(),
      grants: z.array(z.object({ code: z.string(), dataScope: z.enum(["OWN", "ASSIGNED", "DEPARTMENT", "BRANCH", "ALL"]) })),
    }).parse(await request.json());

    const actorPermissions = await getEffectivePermissions(user.id);
    const actorCodes = new Set(actorPermissions.map((item) => item.code));
    if (!canDelegate(actorCodes, body.grants.map((grant) => grant.code), isSuperAdmin(user))) {
      return await jsonOk({ error: "You cannot grant a permission you do not have" }, { status: 403 });
    }
    const existing = body.id
      ? await prisma.role.findUnique({ where: { id: body.id }, include: { permissions: { include: { permission: true } } } })
      : null;
    if (existing?.name === "Super Admin" && body.isActive === false) {
      return await jsonOk({ error: "The Super Admin role cannot be deactivated" }, { status: 400 });
    }

    const role = body.id
      ? await prisma.role.update({ where: { id: body.id }, data: { name: body.name, description: body.description, isActive: body.isActive ?? true } })
      : await prisma.role.create({ data: { name: body.name, description: body.description } });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    const permissions = await prisma.permission.findMany({ where: { code: { in: body.grants.map((grant) => grant.code) } } });
    const byCode = new Map(permissions.map((item) => [item.code, item.id]));
    for (const grant of body.grants) {
      const permissionId = byCode.get(grant.code);
      if (!permissionId) continue;
      await prisma.rolePermission.create({ data: { roleId: role.id, permissionId, dataScope: grant.dataScope } });
    }
    await writeAudit({
      actorId: user.id,
      action: "role.save",
      entityType: "Role",
      entityId: role.id,
      before: existing ? {
        name: existing.name,
        description: existing.description,
        isActive: existing.isActive,
        grants: existing.permissions.map((row) => ({ code: row.permission.code, dataScope: row.dataScope })),
      } : null,
      after: body,
    });
    return await jsonOk({ role });
  } catch (error) {
    return await handleRouteError(error);
  }
}
