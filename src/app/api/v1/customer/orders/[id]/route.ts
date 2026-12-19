import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireCustomer, jsonOk } from "@/lib/http";
import { customerSafeOrder } from "@/lib/customer-safe";
import { stripStoragePaths } from "@/lib/asset-safe";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireCustomer();
    const { id } = await context.params;
    const order = await prisma.order.findFirst({
      where: { id, userId: user.id },
      include: {
        items: true,
        business: { include: { addresses: true } },
        payments: true,
        invoices: true,
        documents: { include: { versions: { include: { asset: true }, orderBy: { versionNumber: "desc" } } } },
        applications: true,
        queries: { include: { messages: { where: { internal: false }, include: { author: { select: { name: true, kind: true } } } } } },
        workflows: {
          include: {
            stages: {
              include: {
                stage: true,
                documents: true,
                submissions: { include: { responses: true, form: { include: { fields: { orderBy: { sortOrder: "asc" } } } } } },
              },
              orderBy: { stage: { sequence: "asc" } },
            },
          },
        },
        assignee: { select: { name: true } },
      },
    });
    if (!order) return await jsonOk({ error: "Order not found" }, { status: 404 });
    const safeApplications = order.applications.map((row) => ({
      id: row.id,
      authority: row.customerVisible ? row.authority : null,
      portalName: row.customerVisible ? row.portalName : null,
      applicationType: row.applicationType,
      applicationReference: row.customerVisible ? row.applicationReference : null,
      acknowledgementNumber: row.customerVisible ? row.acknowledgementNumber : null,
      arnOrSrn: row.customerVisible ? row.arnOrSrn : null,
      submittedAt: row.submittedAt,
      authorityStatus: row.customerVisible ? row.authorityStatus : null,
      governmentQuery: row.customerVisible ? row.governmentQuery : null,
      finalRegistrationNumber: row.customerVisible ? row.finalRegistrationNumber : null,
      certificateAssetId: row.certificateAssetId,
      acknowledgementAssetId: row.acknowledgementAssetId,
    }));
    return await jsonOk({ order: stripStoragePaths(customerSafeOrder({ ...order, applications: safeApplications })) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireCustomer();
    await assertCsrf(request, user);
    const { id } = await context.params;
    const body = z.object({
      approveStageId: z.string().optional(),
      customerNote: z.string().optional(),
    }).parse(await request.json());
    const order = await prisma.order.findFirst({
      where: { id, userId: user.id },
      include: { workflows: { include: { stages: true } } },
    });
    if (!order) return await jsonOk({ error: "Order not found" }, { status: 404 });
    if (body.approveStageId) {
      const stage = order.workflows.flatMap((workflow) => workflow.stages).find((row) => row.id === body.approveStageId);
      if (!stage) return await jsonOk({ error: "Stage not found" }, { status: 404 });
      await prisma.orderStage.update({
        where: { id: stage.id },
        data: { customerNote: body.customerNote || "Approved by customer", status: stage.status === "WAITING_CUSTOMER" ? "IN_PROGRESS" : stage.status },
      });
    }
    return await jsonOk({ ok: true });
  } catch (error) {
    return await handleRouteError(error);
  }
}
