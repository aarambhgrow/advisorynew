import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { enqueueNotification } from "@/modules/notifications/service";
import { notificationVars } from "@/lib/notify-vars";

export async function attachWorkflowForOrderItem(orderItemId: string) {
  const item = await prisma.orderItem.findUnique({
    where: { id: orderItemId },
    include: { service: true, package: { include: { items: { include: { service: true } } } }, order: { include: { user: true, assignee: true } } },
  });
  if (!item) return;

  const service = item.service ?? item.package?.items[0]?.service;
  let templateId = service?.workflowTemplateId || null;
  if (!templateId && item.package?.slug.startsWith("cs-gst")) {
    templateId = (await prisma.workflowTemplate.findUnique({ where: { slug: "gst-returns" } }))?.id || null;
  }
  if (!templateId) return;
  const version = await prisma.workflowVersion.findFirst({
    where: { templateId, isPublished: true },
    orderBy: { versionNumber: "desc" },
    include: { stages: { orderBy: { sequence: "asc" }, include: { documentRequirements: true } } },
  });
  if (!version) return;

  const existing = await prisma.orderWorkflow.findUnique({ where: { orderItemId } });
  if (existing) {
    await ensureOrderFormSubmissions(orderItemId);
    return existing;
  }

  const workflow = await prisma.orderWorkflow.create({
    data: { orderId: item.orderId, orderItemId: item.id, versionId: version.id },
  });

  for (const [index, stage] of version.stages.entries()) {
    const orderStage = await prisma.orderStage.create({
      data: {
        orderWorkflowId: workflow.id,
        stageId: stage.id,
        status: index === 0 ? "IN_PROGRESS" : "PENDING",
        startedAt: index === 0 ? new Date() : null,
        dueAt: stage.expectedHours ? new Date(Date.now() + stage.expectedHours * 3600 * 1000) : null,
        checklistStateJson: [],
      },
    });
    for (const requirement of stage.documentRequirements) {
      await prisma.document.create({
        data: {
          name: requirement.name,
          category: requirement.category,
          orderId: item.orderId,
          orderStageId: orderStage.id,
          status: "REQUESTED",
        },
      });
    }
  }

  await ensureOrderFormSubmissions(orderItemId);

  await enqueueNotification({
    userId: item.order.userId,
    eventKey: "stage.started",
    toEmail: item.order.user.email,
    vars: notificationVars({
      customerName: item.order.user.name,
      orderNumber: item.order.orderNumber,
      serviceName: item.title,
      currentStage: version.stages[0]?.name || "Started",
      assignedTeam: item.order.assignee?.name || "",
      portalPath: `/customer/orders/${item.orderId}`,
    }),
  });
  return workflow;
}

export async function ensureOrderFormSubmissions(orderItemId: string) {
  const item = await prisma.orderItem.findUnique({
    where: { id: orderItemId },
    include: { service: true, package: { include: { items: { include: { service: true } } } }, order: true },
  });
  if (!item) return;
  const workflow = await prisma.orderWorkflow.findUnique({
    where: { orderItemId },
    include: { stages: { include: { stage: true }, orderBy: { stage: { sequence: "asc" } } } },
  });
  if (!workflow) return;

  const serviceFormId = item.service?.formId || item.package?.items.find((row) => row.service.formId)?.service.formId || null;
  if (serviceFormId) {
    const existing = await prisma.formSubmission.findFirst({ where: { orderId: item.orderId, formId: serviceFormId } });
    if (!existing) {
      await prisma.formSubmission.create({
        data: {
          formId: serviceFormId,
          orderId: item.orderId,
          orderStageId: workflow.stages[0]?.id,
          userId: item.order.userId,
          status: "DRAFT",
        },
      });
    }
  }

  for (const orderStage of workflow.stages) {
    if (!orderStage.stage.formId) continue;
    const existing = await prisma.formSubmission.findFirst({
      where: { orderStageId: orderStage.id, formId: orderStage.stage.formId },
    });
    if (existing) continue;
    await prisma.formSubmission.create({
      data: {
        formId: orderStage.stage.formId,
        orderId: item.orderId,
        orderStageId: orderStage.id,
        userId: item.order.userId,
        status: "DRAFT",
      },
    });
  }
}

export async function stageRequirementsMet(orderStageId: string) {
  const orderStage = await prisma.orderStage.findUnique({
    where: { id: orderStageId },
    include: {
      stage: { include: { documentRequirements: true, dependencies: true } },
      documents: true,
      submissions: true,
      orderWorkflow: { include: { stages: { include: { stage: true } }, order: { include: { applications: true } } } },
    },
  });
  if (!orderStage) return { ok: false, reasons: ["Stage not found"] };
  const reasons: string[] = [];
  const rules = orderStage.stage.completionRulesJson as {
    requireForm?: boolean;
    requireDocuments?: boolean;
    requireDeliverable?: boolean;
    requireChecklist?: boolean;
  };
  if (orderStage.stage.documentRequired || orderStage.stage.documentRequirements.length || rules?.requireDocuments) {
    const pending = orderStage.documents.filter((doc) => doc.status !== "APPROVED");
    if (orderStage.documents.length === 0 && (orderStage.stage.documentRequired || orderStage.stage.documentRequirements.length)) {
      reasons.push("Required documents have not been uploaded");
    } else if (pending.length) {
      reasons.push("Required documents are not approved");
    }
  }
  if (orderStage.stage.customerApprovalRequired && !orderStage.customerNote) {
    reasons.push("Customer approval is required");
  }
  if (orderStage.stage.acknowledgementRequired) {
    const acknowledgement = await prisma.applicationReference.findFirst({
      where: { orderId: orderStage.orderWorkflow.orderId, acknowledgementNumber: { not: null } },
    });
    if (!acknowledgement?.acknowledgementNumber) reasons.push("Acknowledgement number is required");
  }
  if (rules?.requireForm || orderStage.stage.formId) {
    const submitted = orderStage.submissions.some((row) => row.status === "SUBMITTED" || row.status === "LOCKED");
    if (!submitted) reasons.push("Required form is not submitted");
  }
  for (const dependency of orderStage.stage.dependencies) {
    const prior = orderStage.orderWorkflow.stages.find((row) => row.stageId === dependency.dependsOnStageId);
    if (!prior || prior.status !== "COMPLETED") reasons.push("A dependent stage is not complete");
  }
  if (rules?.requireChecklist) {
    const checklist = Array.isArray(orderStage.stage.checklistJson) ? orderStage.stage.checklistJson.map(String) : [];
    const done = Array.isArray(orderStage.checklistStateJson) ? orderStage.checklistStateJson.map(String) : [];
    if (checklist.some((item) => !done.includes(item))) reasons.push("Checklist items are incomplete");
  }
  if (rules?.requireDeliverable) {
    const deliverable = orderStage.orderWorkflow.order.applications.some((row) => row.certificateAssetId || row.acknowledgementAssetId);
    if (!deliverable) reasons.push("A deliverable file is required");
  }
  return { ok: reasons.length === 0, reasons };
}

export async function completeStage(orderStageId: string, actorId: string) {
  const check = await stageRequirementsMet(orderStageId);
  if (!check.ok) throw Object.assign(new Error(check.reasons.join(". ")), { status: 400 });
  const current = await prisma.orderStage.update({
    where: { id: orderStageId },
    data: { status: "COMPLETED", completedAt: new Date() },
    include: { orderWorkflow: { include: { order: { include: { user: true, assignee: true, applications: true } }, stages: { include: { stage: true } } } }, stage: true },
  });
  const next = current.orderWorkflow.stages
    .filter((stage) => stage.stage.sequence > current.stage.sequence)
    .sort((a, b) => a.stage.sequence - b.stage.sequence)[0];
  if (next) {
    await prisma.orderStage.update({ where: { id: next.id }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
    if (next.stage.notifyCustomer) {
      await enqueueNotification({
        userId: current.orderWorkflow.order.userId,
        eventKey: "stage.started",
        toEmail: current.orderWorkflow.order.user.email,
        vars: notificationVars({
          customerName: current.orderWorkflow.order.user.name,
          orderNumber: current.orderWorkflow.order.orderNumber,
          serviceName: current.stage.name,
          currentStage: next.stage.name,
          acknowledgementNumber: current.orderWorkflow.order.applications[0]?.acknowledgementNumber,
          assignedTeam: current.orderWorkflow.order.assignee?.name || "",
          portalPath: `/customer/orders/${current.orderWorkflow.orderId}`,
        }),
      });
    }
  } else {
    await prisma.order.update({ where: { id: current.orderWorkflow.orderId }, data: { status: "COMPLETED" } });
  }
  await writeAudit({ actorId, action: "stage.complete", entityType: "OrderStage", entityId: orderStageId, after: { status: "COMPLETED" } });
  return current;
}

export async function migrateOrderWorkflow(orderWorkflowId: string, versionId: string, actorId: string) {
  const current = await prisma.orderWorkflow.findUnique({
    where: { id: orderWorkflowId },
    include: { stages: true },
  });
  if (!current) throw Object.assign(new Error("Workflow not found"), { status: 404 });
  const version = await prisma.workflowVersion.findUnique({
    where: { id: versionId },
    include: { stages: { orderBy: { sequence: "asc" }, include: { documentRequirements: true } } },
  });
  if (!version?.isPublished) throw Object.assign(new Error("Target workflow version is not published"), { status: 400 });
  await prisma.orderStage.updateMany({ where: { orderWorkflowId }, data: { status: "SKIPPED" } });
  await prisma.orderWorkflow.update({ where: { id: orderWorkflowId }, data: { versionId, migratedFromId: current.versionId } });
  for (const [index, stage] of version.stages.entries()) {
    const orderStage = await prisma.orderStage.create({
      data: {
        orderWorkflowId,
        stageId: stage.id,
        status: index === 0 ? "IN_PROGRESS" : "PENDING",
        startedAt: index === 0 ? new Date() : null,
        dueAt: stage.expectedHours ? new Date(Date.now() + stage.expectedHours * 3600 * 1000) : null,
        checklistStateJson: [],
      },
    });
    for (const requirement of stage.documentRequirements) {
      await prisma.document.create({
        data: {
          name: requirement.name,
          category: requirement.category,
          orderId: current.orderId,
          orderStageId: orderStage.id,
          status: "REQUESTED",
        },
      });
    }
  }
  await ensureOrderFormSubmissions(current.orderItemId);
  await writeAudit({
    actorId,
    action: "workflow.migrate",
    entityType: "OrderWorkflow",
    entityId: orderWorkflowId,
    before: { versionId: current.versionId },
    after: { versionId },
  });
}

export async function escalateOverdueStages() {
  const overdue = await prisma.orderStage.findMany({
    where: {
      status: { in: ["IN_PROGRESS", "WAITING_CUSTOMER", "WAITING_INTERNAL"] },
      dueAt: { lt: new Date() },
      escalatedAt: null,
    },
    include: { orderWorkflow: { include: { order: { include: { user: true, assignee: true, applications: true } } } }, stage: true },
  });
  for (const stage of overdue) {
    await prisma.orderStage.update({ where: { id: stage.id }, data: { escalatedAt: new Date() } });
    await enqueueNotification({
      userId: stage.orderWorkflow.order.userId,
      eventKey: "stage.overdue",
      toEmail: stage.orderWorkflow.order.user.email,
      vars: notificationVars({
        customerName: stage.orderWorkflow.order.user.name,
        orderNumber: stage.orderWorkflow.order.orderNumber,
        serviceName: stage.stage.name,
        currentStage: stage.stage.name,
        acknowledgementNumber: stage.orderWorkflow.order.applications[0]?.acknowledgementNumber,
        assignedTeam: stage.orderWorkflow.order.assignee?.name || "",
        portalPath: `/customer/orders/${stage.orderWorkflow.orderId}`,
      }),
    });
    if (stage.orderWorkflow.order.assignedEmployeeId) {
      const assignee = await prisma.user.findUnique({ where: { id: stage.orderWorkflow.order.assignedEmployeeId } });
      if (assignee) {
        await enqueueNotification({
          userId: assignee.id,
          eventKey: "stage.overdue",
          toEmail: assignee.email,
          vars: notificationVars({
            customerName: stage.orderWorkflow.order.user.name,
            orderNumber: stage.orderWorkflow.order.orderNumber,
            currentStage: stage.stage.name,
            assignedTeam: assignee.name,
            portalPath: `/ops/orders/${stage.orderWorkflow.orderId}`,
          }),
        });
      }
    }
  }
  return overdue.length;
}
