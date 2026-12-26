import { NextResponse } from "next/server";
import argon2 from "argon2";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, canDelegate, getEffectivePermissions, isSuperAdmin } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { staffSafeUser, staffSafeUsers } from "@/lib/staff-safe";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "employees.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams, { sort: "name" });
    const status = url.searchParams.get("status") || "";
    let staff = await prisma.user.findMany({
      where: { kind: "STAFF", ...(status ? { status: status as "ACTIVE" | "SUSPENDED" } : {}) },
      include: { roles: { include: { role: true } }, department: true, employee: true },
      orderBy: { name: "asc" },
    });
    staff = staff.filter((person) => matchesQuery([person.name, person.email, person.status, person.department?.name], query.q));
    staff = sortRows(staff, { ...query, direction: url.searchParams.get("direction") === "desc" ? "desc" : "asc" }, {
      name: (person) => person.name,
      email: (person) => person.email,
      status: (person) => person.status,
    });
    const page = paginateRows(staff, query);
    return await jsonOk({
      staff: staffSafeUsers(page.rows),
      roles: await prisma.role.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      departments: await prisma.department.findMany({ orderBy: { name: "asc" } }),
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
    await assertPermission(user, "employees.edit");
    const body = z.object({
      id: z.string().optional(),
      name: z.string(),
      email: z.string().email(),
      password: z.string().min(8).optional(),
      departmentId: z.string().optional(),
      roleIds: z.array(z.string()),
      status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
    }).refine((value) => value.id || value.password, {
      message: "Enter a temporary password for the new employee",
      path: ["password"],
    }).parse(await request.json());

    const roles = await prisma.role.findMany({ where: { id: { in: body.roleIds } }, include: { permissions: { include: { permission: true } } } });
    const requested = roles.flatMap((role) => role.permissions.map((grant) => grant.permission.code));
    const actorCodes = new Set((await getEffectivePermissions(user.id)).map((item) => item.code));
    if (!canDelegate(actorCodes, requested, isSuperAdmin(user))) {
      return await jsonOk({ error: "You cannot assign a role with permissions you do not have" }, { status: 403 });
    }
    if (body.id === user.id && body.roleIds.length && !isSuperAdmin(user)) {
      return await jsonOk({ error: "You cannot change your own roles" }, { status: 403 });
    }

    const previous = body.id ? await prisma.user.findUnique({ where: { id: body.id }, include: { roles: true } }) : null;
    if (body.id) {
      const target = await prisma.user.findUnique({ where: { id: body.id }, include: { roles: { include: { role: true } } } });
      const targetIsSuper = Boolean(target?.roles.some((row) => row.role.name === "Super Admin"));
      const remainingSupers = await prisma.userRole.count({
        where: { role: { name: "Super Admin" }, user: { status: "ACTIVE", id: { not: body.id } } },
      });
      const keepsSuper = roles.some((role) => role.name === "Super Admin");
      if (targetIsSuper && remainingSupers === 0 && (body.status === "SUSPENDED" || !keepsSuper)) {
        return await jsonOk({ error: "The last active Super Admin cannot be suspended or stripped of that role" }, { status: 400 });
      }
    }

    const staff = body.id
      ? await prisma.user.update({
          where: { id: body.id },
          data: {
            name: body.name,
            status: body.status ?? "ACTIVE",
            departmentId: body.departmentId,
            ...(body.password ? { passwordHash: await argon2.hash(body.password, { type: argon2.argon2id }) } : {}),
          },
        })
      : await prisma.user.create({
          data: {
            kind: "STAFF",
            name: body.name,
            email: body.email.toLowerCase(),
            passwordHash: await argon2.hash(body.password!, { type: argon2.argon2id }),
            departmentId: body.departmentId,
          },
        });

    if (body.status === "SUSPENDED") {
      await prisma.session.updateMany({ where: { userId: staff.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }

    await prisma.userRole.deleteMany({ where: { userId: staff.id } });
    for (const roleId of body.roleIds) {
      await prisma.userRole.create({ data: { userId: staff.id, roleId } });
    }
    await writeAudit({
      actorId: user.id,
      action: "employee.save",
      entityType: "User",
      entityId: staff.id,
      before: previous ? { status: previous.status, roleIds: previous.roles.map((row) => row.roleId) } : null,
      after: { roleIds: body.roleIds, status: staff.status },
    });
    return await jsonOk({ staff: staffSafeUser(staff) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
