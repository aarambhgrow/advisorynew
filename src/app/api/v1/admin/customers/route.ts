import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, permissionScope } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { staffSafeUser, staffSafeUsers } from "@/lib/staff-safe";
import { hasPermission } from "@/lib/rbac";
import { customerSafeItems } from "@/lib/customer-safe";
import { listMeta, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "customers.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams);
    const q = query.q || url.searchParams.get("q") || "";
    const status = url.searchParams.get("status") || "";
    const id = url.searchParams.get("id") || "";
    const scope = await permissionScope(user, "customers.view");
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    const customers = await prisma.user.findMany({
      where: {
        kind: "CUSTOMER",
        ...(id ? { id } : {}),
        ...(status ? { status: status as "ACTIVE" | "SUSPENDED" } : {}),
        ...(scope && scope !== "ALL" ? { orders: { some: { assignedEmployeeId: user.id } } } : {}),
        OR: q ? [{ name: { contains: q } }, { email: { contains: q } }, { mobile: { contains: q } }] : undefined,
      },
      include: { customerProfile: { include: { businesses: true } }, orders: { include: { items: true, payments: Boolean(id) } } },
      orderBy: { createdAt: "desc" },
    });
    const safe = staffSafeUsers(customers).map((customer) => ({
      ...customer,
      orders: customer.orders.map((order) => ({
        ...order,
        items: canSeeCost ? order.items : customerSafeItems(order.items),
      })),
    }));
    if (id) return await jsonOk({ customer: safe[0] || null, customers: safe, canSeeCost });
    const sorted = sortRows(safe, query, {
      name: (customer) => customer.name,
      email: (customer) => customer.email,
      status: (customer) => customer.status,
      createdAt: (customer) => customer.createdAt.getTime(),
    });
    const page = paginateRows(sorted, query);
    return await jsonOk({ customers: page.rows, canSeeCost, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "customers.edit");
    const body = z.object({ id: z.string(), status: z.enum(["ACTIVE", "SUSPENDED"]) }).parse(await request.json());
    const scope = await permissionScope(user, "customers.edit");
    if (scope && scope !== "ALL") {
      const visible = await prisma.user.findFirst({
        where: { id: body.id, kind: "CUSTOMER", orders: { some: { assignedEmployeeId: user.id } } },
      });
      if (!visible) return await jsonOk({ error: "Customer not found" }, { status: 404 });
    }
    const customer = await prisma.user.update({ where: { id: body.id }, data: { status: body.status } });
    if (body.status === "SUSPENDED") {
      await prisma.session.updateMany({ where: { userId: body.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await writeAudit({ actorId: user.id, action: "customer.status", entityType: "User", entityId: body.id, after: body });
    return await jsonOk({ customer: staffSafeUser(customer) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
