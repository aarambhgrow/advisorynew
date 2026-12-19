import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, jsonError, jsonOk, requireUser } from "@/lib/http";
import { assertPermission, permissionScope } from "@/lib/rbac";
import { parseListQuery } from "@/lib/list-query";

async function inboxUser() {
  const user = await requireUser();
  await assertPermission(user, "queries.view");
  if (await permissionScope(user, "queries.view") !== "ALL") {
    throw Object.assign(new Error("Full enquiry access required"), { status: 403 });
  }
  return user;
}

export async function GET(request: Request) {
  try {
    const user = await inboxUser();
    const params = new URL(request.url).searchParams;
    const { page, pageSize, q } = parseListQuery(params);
    const contains = q.slice(0, 100);
    const where = {
      ...(params.get("unread") === "1" ? { readAt: null } : {}),
      ...(contains ? { OR: [{ name: { contains } }, { email: { contains } }, { mobile: { contains } }, { serviceName: { contains } }] } : {}),
    };
    const [rows, total, unread] = await prisma.$transaction([
      prisma.contactEnquiry.findMany({ where, orderBy: [{createdAt:"desc"}, {id:"desc"}], skip:(page-1)*pageSize, take:pageSize }),
      prisma.contactEnquiry.count({where}),
      prisma.contactEnquiry.count({where:{readAt:null}}),
    ]);
    return jsonOk({ rows, total, unread, canEdit: await permissionScope(user, "queries.edit") === "ALL" },
      { headers: { "Cache-Control": "private, no-store" } }, user.id);
  } catch (error) { return handleRouteError(error); }
}

export async function PATCH(request: Request) {
  try {
    const user = await inboxUser();
    await assertCsrf(request, user);
    if (await permissionScope(user, "queries.edit") !== "ALL") return jsonError("Permission denied", 403);
    const body = z.object({id:z.string().min(1).max(64), read:z.boolean()}).safeParse(await request.json().catch(() => null));
    if (!body.success) return jsonError("Select an enquiry.");
    const { id, read } = body.data;
    const result = await prisma.contactEnquiry.updateMany({where:{id},data:{readAt:read ? new Date() : null}});
    if (!result.count) return jsonError("Enquiry not found", 404);
    return jsonOk({ok:true}, {}, user.id);
  } catch (error) { return handleRouteError(error); }
}
