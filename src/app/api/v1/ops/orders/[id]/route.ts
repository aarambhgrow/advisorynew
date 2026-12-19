import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, assertOrderAccess, hasPermission } from "@/lib/rbac";
import { completeStage } from "@/modules/workflows/engine";
import { writeAudit } from "@/lib/audit";
import { saveUpload, approveAndStore } from "@/modules/storage/service";
import { enqueueNotification } from "@/modules/notifications/service";
import { notificationVars } from "@/lib/notify-vars";
import { customerSafeItems, stripCostSnapshot } from "@/lib/customer-safe";
import { staffSafeUser } from "@/lib/staff-safe";
import { stripStoragePaths } from "@/lib/asset-safe";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await assertPermission(user, "orders.view");
    const { id } = await context.params;
    await assertOrderAccess(user, id);
    const canSeeNotes = await hasPermission(user, "orders.view_internal_notes") || await hasPermission(user, "applications.view_internal_notes");
    const canSeeCost = await hasPermission(user, "internal_cost.view");
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        user: true,
        business: { include: { addresses: true } },
        items: true,
        documents: { include: { versions: { include: { asset: true }, orderBy: { versionNumber: "desc" } } } },
        applications: true,
        tasks: { include: { assignee: { select: { id: true, name: true } } } },
        queries: { include: { messages: { include: { author: { select: { name: true } } } } } },
        assignee: { select: { id: true, name: true } },
        payments: true,
        workflows: { include: { version: true, stages: { include: { stage: true, documents: true, submissions: true }, orderBy: { stage: { sequence: "asc" } } } } },
      },
    });
    if (!order) return await jsonOk({ error: "Order not found" }, { status: 404 });
    const safeOrder = {
      ...order,
      user: staffSafeUser(order.user),
      items: canSeeCost
        ? order.items
        : customerSafeItems(order.items).map((item) => ({ ...item, snapshotJson: stripCostSnapshot(item.snapshotJson) })),
      applications: canSeeNotes ? order.applications : order.applications.map((row) => ({ ...row, internalNote: undefined })),
      workflows: canSeeNotes
        ? order.workflows
        : order.workflows.map((workflow) => ({
            ...workflow,
            stages: workflow.stages.map((stage) => ({ ...stage, internalNote: undefined })),
          })),
    };
    return await jsonOk({ order: stripStoragePaths(safeOrder) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "orders.edit");
    const { id } = await context.params;
    await assertOrderAccess(user, id, "orders.edit");

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const kind = String(form.get("kind") || "acknowledgement");
      if (!(file instanceof File)) return await jsonOk({ error: "File is required" }, { status: 400 });
      const asset = await saveUpload(file, user.id, "PRIVATE");
      await approveAndStore(asset.id, user.id);
      const existing = await prisma.applicationReference.findFirst({ where: { orderId: id } });
      const data = kind === "certificate" ? { certificateAssetId: asset.id } : { acknowledgementAssetId: asset.id };
      if (existing) await prisma.applicationReference.update({ where: { id: existing.id }, data });
      else await prisma.applicationReference.create({ data: { orderId: id, ...data, customerVisible: true } });
      await prisma.mediaUsage.create({ data: { assetId: asset.id, usageType: kind === "certificate" ? "DELIVERABLE" : "ACKNOWLEDGEMENT", refId: id } });
      return await jsonOk({ ok: true, assetId: asset.id });
    }

    const body = z.object({
      assignedEmployeeId: z.string().nullable().optional(),
      completeStageId: z.string().optional(),
      internalNote: z.string().optional(),
      customerMessage: z.string().optional(),
      orderStageId: z.string().optional(),
      checklistItem: z.string().optional(),
      governmentConfirmedPaise: z.number().int().nullable().optional(),
      gstReturnType: z.string().nullable().optional(),
      gstReturnFrequency: z.string().nullable().optional(),
      queryReply: z.object({ ticketId: z.string(), message: z.string(), internal: z.boolean().optional(), assetId: z.string().optional() }).optional(),
      application: z.object({
        authority: z.string().optional(),
        portalName: z.string().optional(),
        applicationReference: z.string().optional(),
        acknowledgementNumber: z.string().optional(),
        arnOrSrn: z.string().optional(),
        authorityStatus: z.string().optional(),
        governmentQuery: z.string().optional(),
        finalRegistrationNumber: z.string().optional(),
        customerVisible: z.boolean().optional(),
        internalNote: z.string().optional(),
        submittedAt: z.string().optional(),
      }).optional(),
      requestDocument: z.object({ name: z.string(), category: z.string(), reason: z.string(), orderStageId: z.string().optional() }).optional(),
      task: z.object({ title: z.string(), assigneeId: z.string().optional(), dueAt: z.string().optional(), orderStageId: z.string().optional() }).optional(),
    }).parse(await request.json());

    if (body.assignedEmployeeId !== undefined) {
      await assertPermission(user, "orders.assign");
      await prisma.order.update({ where: { id }, data: { assignedEmployeeId: body.assignedEmployeeId } });
    }
    if (body.completeStageId) await completeStage(body.completeStageId, user.id);
    if (body.orderStageId && body.internalNote) {
      await prisma.orderStage.update({ where: { id: body.orderStageId }, data: { internalNote: body.internalNote } });
    }
    if (body.orderStageId && body.customerMessage) {
      await prisma.orderStage.update({ where: { id: body.orderStageId }, data: { customerMessage: body.customerMessage } });
    }
    if (body.orderStageId && body.checklistItem) {
      const stage = await prisma.orderStage.findUniqueOrThrow({ where: { id: body.orderStageId } });
      const current = Array.isArray(stage.checklistStateJson) ? stage.checklistStateJson.map(String) : [];
      if (!current.includes(body.checklistItem)) current.push(body.checklistItem);
      await prisma.orderStage.update({ where: { id: body.orderStageId }, data: { checklistStateJson: current } });
    }
    if (body.governmentConfirmedPaise !== undefined || body.gstReturnType !== undefined || body.gstReturnFrequency !== undefined) {
      await prisma.order.update({
        where: { id },
        data: {
          governmentConfirmedPaise: body.governmentConfirmedPaise === undefined ? undefined : body.governmentConfirmedPaise,
          gstReturnType: body.gstReturnType === undefined ? undefined : body.gstReturnType,
          gstReturnFrequency: body.gstReturnFrequency === undefined ? undefined : body.gstReturnFrequency,
        },
      });
    }
    if (body.application) {
      const { submittedAt, ...rest } = body.application;
      const data = { ...rest, ...(submittedAt ? { submittedAt: new Date(submittedAt) } : {}) };
      const existing = await prisma.applicationReference.findFirst({ where: { orderId: id } });
      if (existing) await prisma.applicationReference.update({ where: { id: existing.id }, data });
      else await prisma.applicationReference.create({ data: { orderId: id, ...data } });
      if (body.application.acknowledgementNumber) {
        const order = await prisma.order.findUniqueOrThrow({ where: { id }, include: { user: true, assignee: true } });
        await enqueueNotification({
          userId: order.userId,
          eventKey: "acknowledgement.received",
          toEmail: order.user.email,
          vars: notificationVars({
            customerName: order.user.name,
            orderNumber: order.orderNumber,
            acknowledgementNumber: body.application.acknowledgementNumber,
            assignedTeam: order.assignee?.name || "",
            portalPath: `/customer/orders/${order.id}`,
          }),
        });
      }
    }
    if (body.requestDocument) {
      await prisma.document.create({
        data: {
          orderId: id,
          orderStageId: body.requestDocument.orderStageId,
          name: body.requestDocument.name,
          category: body.requestDocument.category,
          status: "REQUESTED",
          requestReason: body.requestDocument.reason,
        },
      });
    }
    if (body.task) {
      await prisma.task.create({
        data: {
          orderId: id,
          title: body.task.title,
          assigneeId: body.task.assigneeId,
          orderStageId: body.task.orderStageId,
          dueAt: body.task.dueAt ? new Date(body.task.dueAt) : null,
          checklistJson: [],
        },
      });
    }
    if (body.queryReply) {
      await prisma.queryMessage.create({
        data: {
          ticketId: body.queryReply.ticketId,
          authorId: user.id,
          body: body.queryReply.message,
          internal: Boolean(body.queryReply.internal),
          assetId: body.queryReply.assetId || null,
        },
      });
      await prisma.queryTicket.update({ where: { id: body.queryReply.ticketId }, data: { lastResponseAt: new Date(), status: "WAITING_FOR_CUSTOMER" } });
    }
    await writeAudit({ actorId: user.id, action: "order.workspace.update", entityType: "Order", entityId: id, after: body });
    return await jsonOk({ ok: true });
  } catch (error) {
    return await handleRouteError(error);
  }
}
