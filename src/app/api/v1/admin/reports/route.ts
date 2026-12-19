import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { handleRouteError, requireUser, jsonOk, logAccess, requestAccessContext } from "@/lib/http";
import { assertPermission, hasPermission } from "@/lib/rbac";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "reports.view");
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : new Date(Date.now() - 30 * 86400000);
    const to = searchParams.get("to") ? new Date(searchParams.get("to")!) : new Date();
    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: from, lte: to } },
      include: { items: true, user: { select: { name: true } }, business: true, assignee: { select: { id: true, name: true, departmentId: true, department: { select: { name: true } } } } },
    });
    const revenueByService = new Map<string, number>();
    for (const order of orders.filter((row) => row.paymentStatus === "CAPTURED")) {
      for (const item of order.items) {
        revenueByService.set(item.title, (revenueByService.get(item.title) ?? 0) + item.chargedPricePaise);
      }
    }
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    const summary = {
      orders: orders.length,
      captured: orders.filter((order) => order.paymentStatus === "CAPTURED").length,
      revenuePaise: orders.filter((order) => order.paymentStatus === "CAPTURED").reduce((sum, order) => sum + order.payablePaise, 0),
      governmentPaise: orders.reduce((sum, order) => sum + order.governmentPaise, 0),
      costPaise: canSeeCost ? orders.flatMap((order) => order.items).reduce((sum, item) => sum + item.costPaise, 0) : undefined,
      revenueByService: [...revenueByService.entries()].map(([name, amountPaise]) => ({ name, amountPaise })),
      pendingDocuments: await prisma.document.count({ where: { status: { in: ["REQUESTED", "UPLOADED", "UNDER_REVIEW", "REPLACEMENT_REQUIRED"] } } }),
      openQueries: await prisma.queryTicket.count({ where: { status: { notIn: ["RESOLVED", "CLOSED"] } } }),
      pendingPayments: orders.filter((order) => order.paymentStatus === "PENDING").length,
      refunds: await prisma.refund.count({ where: { createdAt: { gte: from, lte: to } } }),
      packageCostPaise: canSeeCost ? orders.flatMap((order) => order.items.filter((item) => item.packageId)).reduce((sum, item) => sum + item.costPaise, 0) : undefined,
      grossMarginPaise: canSeeCost ? orders.filter((order) => order.paymentStatus === "CAPTURED").reduce((sum, order) => sum + order.professionalPaise, 0) - orders.filter((order) => order.paymentStatus === "CAPTURED").flatMap((order) => order.items).reduce((sum, item) => sum + item.costPaise, 0) : undefined,
      webhookFailures: await prisma.webhookLog.count({ where: { signatureOk: false, createdAt: { gte: from, lte: to } } }),
    };

    if (searchParams.get("export") === "xlsx") {
      await assertPermission(user, "reports.export");
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Orders");
      sheet.addRow(["Order", "Customer", "Status", "Payment", "Payable"]);
      for (const order of orders) {
        sheet.addRow([order.orderNumber, order.user.name, order.status, order.paymentStatus, order.payablePaise / 100]);
      }
      const buffer = await workbook.xlsx.writeBuffer();
      const access = await requestAccessContext();
      await logAccess(access.path, access.method, 200, user.id).catch(() => undefined);
      return new NextResponse(Buffer.from(buffer), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": "attachment; filename=aarambhgrow-orders.xlsx",
        },
      });
    }
    const capturedOrders = orders.filter((order) => order.paymentStatus === "CAPTURED");
    const salesByDay = new Map<string, number>();
    for (const order of capturedOrders) {
      const day = order.createdAt.toISOString().slice(0, 10);
      salesByDay.set(day, (salesByDay.get(day) ?? 0) + order.payablePaise);
    }
    const employeeRevenue = new Map<string, number>();
    const departmentRevenue = new Map<string, number>();
    for (const order of capturedOrders) {
      const employee = order.assignee?.name || "Unassigned";
      employeeRevenue.set(employee, (employeeRevenue.get(employee) ?? 0) + order.professionalPaise);
      const department = order.assignee?.department?.name || "Unassigned";
      departmentRevenue.set(department, (departmentRevenue.get(department) ?? 0) + order.professionalPaise);
    }
    const charts = {
      salesOverTime: [...salesByDay.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([date, amountPaise]) => ({ date, amountPaise })),
      revenueByItem: summary.revenueByService,
      profitability: canSeeCost ? capturedOrders.map((order) => ({
        orderNumber: order.orderNumber,
        revenuePaise: order.professionalPaise,
        costPaise: order.items.reduce((sum, item) => sum + item.costPaise, 0),
        marginPaise: order.professionalPaise - order.items.reduce((sum, item) => sum + item.costPaise, 0),
      })) : undefined,
      byEmployee: [...employeeRevenue.entries()].map(([name, amountPaise]) => ({ name, amountPaise })),
      byDepartment: [...departmentRevenue.entries()].map(([name, amountPaise]) => ({ name, amountPaise })),
    };
    return await jsonOk({ summary, charts, from, to, canExport: await hasPermission(user, "reports.export"), canSeeCost });
  } catch (error) {
    return await handleRouteError(error);
  }
}
