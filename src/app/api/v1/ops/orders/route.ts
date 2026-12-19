import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, hasPermission, orderScopeWhere, permissionScope } from "@/lib/rbac";
import { customerSafeItems } from "@/lib/customer-safe";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

function isOverdue(order: { workflows: { stages: { dueAt: Date | null; status: string }[] }[] }) {
  return order.workflows.some((workflow) => workflow.stages.some((stage) => stage.dueAt && stage.dueAt < new Date() && !["COMPLETED", "SKIPPED", "CANCELLED"].includes(stage.status)));
}

function waitingCustomer(order: { workflows: { stages: { status: string }[] }[] }) {
  return order.workflows.some((workflow) => workflow.stages.some((stage) => stage.status === "WAITING_CUSTOMER"));
}

function governmentProcessing(order: { applications: { id: string }[]; workflows: { stages: { status: string; stage: { name: string } }[] }[] }) {
  return order.applications.length > 0 || order.workflows.some((workflow) => workflow.stages.some((stage) => /government|application|acknowledg/i.test(stage.stage.name) && stage.status !== "COMPLETED"));
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "orders.view");
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    const scope = await permissionScope(user, "orders.view");
    const { searchParams } = new URL(request.url);
    const query = parseListQuery(searchParams, { sort: "createdAt" });
    const assignee = searchParams.get("assignee");
    const stage = searchParams.get("stage");
    const overdue = searchParams.get("overdue") === "true";
    let orders = await prisma.order.findMany({
      where: {
        ...orderScopeWhere(user, scope),
        ...(searchParams.get("status") ? { status: searchParams.get("status") as never } : {}),
        ...(assignee === "unassigned" ? { assignedEmployeeId: null } : assignee ? { assignedEmployeeId: assignee } : {}),
        ...(stage ? { workflows: { some: { stages: { some: { status: { in: ["IN_PROGRESS", "WAITING_CUSTOMER", "WAITING_INTERNAL"] }, stage: { name: { contains: stage } } } } } } } : {}),
        ...(overdue ? { workflows: { some: { stages: { some: { dueAt: { lt: new Date() }, status: { notIn: ["COMPLETED", "SKIPPED", "CANCELLED"] } } } } } } : {}),
      },
      include: {
        user: { select: { name: true, email: true } },
        business: true,
        items: true,
        applications: { select: { id: true } },
        assignee: { select: { id: true, name: true } },
        workflows: { include: { stages: { include: { stage: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });
    orders = orders.filter((order) => matchesQuery([order.orderNumber, order.user.name, order.user.email, order.status, ...order.items.map((item) => item.title)], query.q));
    const summary = {
      new: orders.filter((order) => order.status === "PENDING_PAYMENT" || order.status === "PAID").length,
      inProgress: orders.filter((order) => order.status === "IN_PROGRESS").length,
      customerAction: orders.filter(waitingCustomer).length,
      government: orders.filter(governmentProcessing).length,
      completed: orders.filter((order) => order.status === "COMPLETED").length,
      overdue: orders.filter(isOverdue).length,
    };
    orders = sortRows(orders, query, {
      createdAt: (order) => order.createdAt.getTime(),
      orderNumber: (order) => order.orderNumber,
      status: (order) => order.status,
      payablePaise: (order) => order.payablePaise,
    });
    const page = paginateRows(orders, query);
    const staff = await prisma.user.findMany({
      where: { kind: "STAFF", status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return await jsonOk({
      orders: page.rows.map((order) => ({ ...order, items: canSeeCost ? order.items : customerSafeItems(order.items) })),
      staff,
      summary: query.paged ? summary : undefined,
      ...listMeta(query, page.total),
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}
