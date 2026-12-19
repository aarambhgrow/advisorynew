import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission, assertOrderAccess } from "@/lib/rbac";
import { saveUpload } from "@/modules/storage/service";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const submission = await prisma.formSubmission.findUnique({
      where: { id },
      include: { responses: true, form: { include: { fields: { orderBy: { sortOrder: "asc" } } } } },
    });
    if (!submission) return await jsonOk({ error: "Form not found" }, { status: 404 });
    if (user.kind === "CUSTOMER" && submission.userId !== user.id) return await jsonOk({ error: "Permission denied" }, { status: 403 });
    if (user.kind === "STAFF") {
      await assertPermission(user, "forms.view");
      if (submission.orderId) await assertOrderAccess(user, submission.orderId);
    }
    return await jsonOk({ submission });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    const { id } = await context.params;
    const contentType = request.headers.get("content-type") || "";
    let status: "DRAFT" | "SUBMITTED" = "DRAFT";
    let values: Record<string, unknown> = {};
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      status = String(form.get("status") || "DRAFT") === "SUBMITTED" ? "SUBMITTED" : "DRAFT";
      const raw = form.get("values");
      values = raw ? JSON.parse(String(raw)) as Record<string, unknown> : {};
      for (const [key, value] of form.entries()) {
        if (value instanceof File && key.startsWith("file:")) {
          const asset = await saveUpload(value, user.id, "PRIVATE");
          values[key.slice(5)] = asset.id;
        }
      }
    } else {
      const body = z.object({ status: z.enum(["DRAFT", "SUBMITTED"]), values: z.record(z.string(), z.unknown()) }).parse(await request.json());
      status = body.status;
      values = body.values;
    }
    const submission = await prisma.formSubmission.findUnique({
      where: { id },
      include: { form: { include: { fields: true } } },
    });
    if (!submission) return await jsonOk({ error: "Form not found" }, { status: 404 });
    if (user.kind === "CUSTOMER" && submission.userId !== user.id) return await jsonOk({ error: "Permission denied" }, { status: 403 });
    if (user.kind === "STAFF") {
      await assertPermission(user, "forms.edit");
      if (submission.orderId) await assertOrderAccess(user, submission.orderId, "orders.edit");
    }
    if (submission.status === "LOCKED") return await jsonOk({ error: "This form is locked" }, { status: 400 });

    const visible = (field: { conditionJson: unknown }) => {
      const condition = field.conditionJson as { fieldKey?: string; equals?: string; notEquals?: string } | null;
      if (!condition?.fieldKey) return true;
      const current = String(values[condition.fieldKey] ?? "");
      if (condition.equals !== undefined) return current === condition.equals;
      if (condition.notEquals !== undefined) return current !== condition.notEquals;
      return true;
    };

    if (status === "SUBMITTED") {
      const missing = submission.form.fields.filter((field) => field.required && visible(field) && (values[field.fieldKey] === undefined || values[field.fieldKey] === ""));
      if (missing.length) return await jsonOk({ error: `Missing: ${missing.map((field) => field.label).join(", ")}` }, { status: 400 });
    }

    for (const field of submission.form.fields) {
      if (!(field.fieldKey in values)) continue;
      await prisma.formResponse.upsert({
        where: { submissionId_fieldId: { submissionId: submission.id, fieldId: field.id } },
        update: { valueJson: values[field.fieldKey] as object },
        create: { submissionId: submission.id, fieldId: field.id, valueJson: values[field.fieldKey] as object },
      });
    }
    const updated = await prisma.formSubmission.update({
      where: { id },
      data: { status },
      include: { responses: true },
    });
    return await jsonOk({ submission: updated });
  } catch (error) {
    return await handleRouteError(error);
  }
}
