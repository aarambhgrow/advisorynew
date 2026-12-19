import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, permissionScope, orderScopeWhere } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { migrateOrderWorkflow } from "@/modules/workflows/engine";

const stageSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  stageType: z.string(),
  customerVisible: z.boolean().optional(),
  queryEnabled: z.boolean().optional(),
  customerApprovalRequired: z.boolean().optional(),
  acknowledgementRequired: z.boolean().optional(),
  documentRequired: z.boolean().optional(),
  notifyCustomer: z.boolean().optional(),
  expectedHours: z.number().int().nullable().optional(),
  formId: z.string().nullable().optional(),
  completionRulesJson: z.record(z.string(), z.unknown()).optional(),
  checklistJson: z.array(z.string()).optional(),
  dependsOnSequences: z.array(z.number().int()).optional(),
  documentRequirements: z.array(z.object({ name: z.string(), category: z.string(), required: z.boolean().optional() })).optional(),
  departmentId: z.string().nullable().optional(),
  assigneeUserId: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    await assertPermission(user, "workflows.view");
    const templates = await prisma.workflowTemplate.findMany({
      include: {
        versions: {
          include: { stages: { orderBy: { sequence: "asc" }, include: { dependencies: true, documentRequirements: true, form: true } } },
          orderBy: { versionNumber: "desc" },
        },
      },
    });
    const scope = await permissionScope(user, "orders.view");
    const orderWorkflows = await prisma.orderWorkflow.findMany({
      where: { order: orderScopeWhere(user, scope) },
      include: { order: { select: { orderNumber: true } }, version: { include: { template: true } } },
      take: 50,
      orderBy: { createdAt: "desc" },
    });
    const forms = await prisma.dynamicForm.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
    const departments = await prisma.department.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
    const staff = await prisma.user.findMany({ where: { kind: "STAFF", status: "ACTIVE" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    return await jsonOk({ templates, orderWorkflows, forms, departments, staff });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    const body = z.object({
      action: z.enum(["save", "publish", "duplicate", "migrate"]),
      id: z.string().optional(),
      name: z.string().optional(),
      slug: z.string().optional(),
      description: z.string().optional(),
      stages: z.array(stageSchema).optional(),
      orderWorkflowId: z.string().optional(),
      versionId: z.string().optional(),
    }).parse(await request.json());

    if (body.action === "migrate") {
      await assertPermission(user, "workflows.edit");
      await migrateOrderWorkflow(body.orderWorkflowId!, body.versionId!, user.id);
      return await jsonOk({ ok: true });
    }

    await assertPermission(user, body.action === "publish" ? "workflows.publish" : "workflows.edit");
    const template = body.id
      ? await prisma.workflowTemplate.update({ where: { id: body.id }, data: { name: body.name, description: body.description } })
      : await prisma.workflowTemplate.create({ data: { name: body.name || "New workflow", slug: body.slug || `workflow-${Date.now()}`, description: body.description || "" } });

    if (body.action === "duplicate") {
      const copy = await prisma.workflowTemplate.create({
        data: { name: `${template.name} copy`, slug: `${template.slug}-copy-${Date.now()}`, description: template.description },
      });
      return await jsonOk({ template: copy });
    }

    const latest = await prisma.workflowVersion.findFirst({
      where: { templateId: template.id },
      orderBy: { versionNumber: "desc" },
      include: { stages: { include: { dependencies: true, documentRequirements: true } } },
    });
    let version = latest && !latest.isPublished ? latest : null;
    if (!version || body.action === "publish") {
      version = await prisma.workflowVersion.create({
        data: {
          templateId: template.id,
          versionNumber: latest ? latest.versionNumber + 1 : 1,
          isPublished: body.action === "publish",
          publishedAt: body.action === "publish" ? new Date() : null,
        },
        include: { stages: { include: { dependencies: true, documentRequirements: true } } },
      });
    }

    const incoming = body.stages || latest?.stages.map((stage) => ({
      name: stage.name,
      description: stage.description,
      stageType: stage.stageType,
      customerVisible: stage.customerVisible,
      queryEnabled: stage.queryEnabled,
      customerApprovalRequired: stage.customerApprovalRequired,
      acknowledgementRequired: stage.acknowledgementRequired,
      documentRequired: stage.documentRequired,
      notifyCustomer: stage.notifyCustomer,
      expectedHours: stage.expectedHours,
      formId: stage.formId,
      completionRulesJson: stage.completionRulesJson as Record<string, unknown>,
      checklistJson: Array.isArray(stage.checklistJson) ? stage.checklistJson.map(String) : [],
      dependsOnSequences: stage.dependencies.map((dep) => latest?.stages.find((row) => row.id === dep.dependsOnStageId)?.sequence).filter((value): value is number => Boolean(value)),
      documentRequirements: stage.documentRequirements.map((row) => ({ name: row.name, category: row.category, required: row.required })),
      departmentId: stage.departmentId,
      assigneeUserId: stage.assigneeUserId,
    }));

    if (incoming) {
      await prisma.workflowStage.deleteMany({ where: { versionId: version.id } });
      const created: { id: string; sequence: number }[] = [];
      for (const [index, stage] of incoming.entries()) {
        const row = await prisma.workflowStage.create({
          data: {
            versionId: version.id,
            name: stage.name,
            description: stage.description || stage.name,
            sequence: index + 1,
            stageType: stage.stageType,
            customerVisible: stage.customerVisible ?? true,
            queryEnabled: stage.queryEnabled ?? true,
            customerApprovalRequired: stage.customerApprovalRequired ?? false,
            acknowledgementRequired: stage.acknowledgementRequired ?? false,
            documentRequired: stage.documentRequired ?? false,
            notifyCustomer: stage.notifyCustomer ?? true,
            expectedHours: stage.expectedHours ?? null,
            formId: stage.formId || null,
            completionRulesJson: (stage.completionRulesJson ?? {}) as object,
            checklistJson: stage.checklistJson ?? [],
            departmentId: stage.departmentId || null,
            assigneeUserId: stage.assigneeUserId || null,
          },
        });
        created.push({ id: row.id, sequence: index + 1 });
        for (const requirement of stage.documentRequirements || []) {
          await prisma.stageDocumentRequirement.create({
            data: { stageId: row.id, name: requirement.name, category: requirement.category, required: requirement.required ?? true },
          });
        }
      }
      for (const [index, stage] of incoming.entries()) {
        for (const sequence of stage.dependsOnSequences || []) {
          const dependsOn = created.find((row) => row.sequence === sequence);
          if (dependsOn) {
            await prisma.workflowStageDependency.create({ data: { stageId: created[index].id, dependsOnStageId: dependsOn.id } });
          }
        }
      }
    }
    if (body.action === "publish") {
      await prisma.workflowTemplate.update({ where: { id: template.id }, data: { status: "PUBLISHED" } });
    }
    await writeAudit({ actorId: user.id, action: `workflow.${body.action}`, entityType: "WorkflowTemplate", entityId: template.id, after: { versionId: version.id } });
    return await jsonOk({ template, version });
  } catch (error) {
    return await handleRouteError(error);
  }
}
