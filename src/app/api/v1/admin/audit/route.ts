import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { assertPermission } from "@/lib/rbac";
import { listMeta, matchesQuery, paginateRows, parseListQuery } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    await assertPermission(user, "audit.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams);
    const entityId = url.searchParams.get("entityId") || "";
    let logs = await prisma.auditLog.findMany({
      where: entityId ? { entityId } : undefined,
      orderBy: { createdAt: "desc" },
      take: query.paged ? undefined : 200,
      include: { actor: { select: { name: true, email: true } } },
    });
    logs = logs.filter((log) => matchesQuery([log.action, log.entityType, log.entityId, log.actor?.name], query.q));
    const page = paginateRows(logs, query);
    return await jsonOk({ logs: page.rows, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}
