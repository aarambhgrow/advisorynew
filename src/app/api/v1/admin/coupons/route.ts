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
    await assertPermission(user, "coupons.view");
    const url = new URL(request.url);
    const query = parseListQuery(url.searchParams, { sort: "code" });
    let coupons = await prisma.coupon.findMany({ orderBy: { code: "asc" } });
    coupons = coupons.filter((coupon) => matchesQuery([coupon.code, coupon.description], query.q));
    coupons = sortRows(coupons, { ...query, direction: url.searchParams.get("direction") === "desc" ? "desc" : "asc" }, { code: (coupon) => coupon.code });
    const page = paginateRows(coupons, query);
    return await jsonOk({ coupons: page.rows, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    await assertPermission(user, "coupons.create");
    const body = z.object({
      code: z.string().min(2),
      description: z.string().min(2),
      percentOffBps: z.number().int().nullable().optional(),
      amountOffPaise: z.number().int().nullable().optional(),
      isActive: z.boolean().optional(),
      startsAt: z.string().nullable().optional(),
      endsAt: z.string().nullable().optional(),
    }).parse(await request.json());
    if (!body.percentOffBps && !body.amountOffPaise) {
      return await jsonOk({ error: "Set a percent or amount discount" }, { status: 400 });
    }
    const coupon = await prisma.coupon.create({
      data: {
        code: body.code.toUpperCase(),
        description: body.description,
        percentOffBps: body.percentOffBps ?? null,
        amountOffPaise: body.amountOffPaise ?? null,
        isActive: body.isActive ?? true,
        startsAt: body.startsAt ? new Date(body.startsAt) : null,
        endsAt: body.endsAt ? new Date(body.endsAt) : null,
      },
    });
    await writeAudit({ actorId: user.id, action: "coupon.create", entityType: "Coupon", entityId: coupon.id, after: coupon });
    return await jsonOk({ coupon });
  } catch (error) {
    return await handleRouteError(error);
  }
}
