import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "forms.view");
    const query = parseListQuery(new URL(request.url).searchParams, { sort: "name" });
    let forms = await prisma.dynamicForm.findMany({ include: { fields: { orderBy: { sortOrder: "asc" } } }, orderBy: { name: "asc" } });
    forms = forms.filter((form) => matchesQuery([form.name, form.slug, form.status], query.q));
    forms = sortRows(forms, { ...query, direction: new URL(request.url).searchParams.get("direction") === "desc" ? "desc" : "asc" }, { name: (form) => form.name, status: (form) => form.status });
    const page = paginateRows(forms, query);
    return await jsonOk({ forms: page.rows, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "forms.edit");
    const body = z.object({
      id: z.string().optional(),
      name: z.string(),
      slug: z.string(),
      description: z.string().optional(),
      status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
      fields: z.array(z.object({
        fieldKey: z.string(),
        label: z.string(),
        fieldType: z.enum(["TEXT", "LONG_TEXT", "NUMBER", "EMAIL", "MOBILE", "DATE", "DROPDOWN", "MULTI_SELECT", "RADIO", "CHECKBOX", "FILE", "ADDRESS", "REPEATABLE", "CONDITIONAL_SECTION"]),
        required: z.boolean().optional(),
        helpText: z.string().optional(),
        placeholder: z.string().optional(),
        options: z.array(z.string()).optional(),
        conditionJson: z.object({
          fieldKey: z.string(),
          equals: z.string().optional(),
          notEquals: z.string().optional(),
        }).nullable().optional(),
      })),
    }).parse(await request.json());
    const form = body.id
      ? await prisma.dynamicForm.update({ where: { id: body.id }, data: { name: body.name, slug: body.slug, description: body.description || "", status: body.status ?? "DRAFT" } })
      : await prisma.dynamicForm.create({ data: { name: body.name, slug: body.slug, description: body.description || "", status: body.status ?? "DRAFT" } });
    await prisma.formField.deleteMany({ where: { formId: form.id } });
    for (const [index, field] of body.fields.entries()) {
      await prisma.formField.create({
        data: {
          formId: form.id,
          fieldKey: field.fieldKey,
          label: field.label,
          fieldType: field.fieldType,
          required: field.required ?? false,
          helpText: field.helpText,
          placeholder: field.placeholder,
          sortOrder: index + 1,
          optionsJson: field.options ?? undefined,
          conditionJson: field.conditionJson ?? undefined,
        },
      });
    }
    await writeAudit({ actorId: user.id, action: "form.save", entityType: "DynamicForm", entityId: form.id });
    return await jsonOk({ form: await prisma.dynamicForm.findUnique({ where: { id: form.id }, include: { fields: { orderBy: { sortOrder: "asc" } } } }) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
