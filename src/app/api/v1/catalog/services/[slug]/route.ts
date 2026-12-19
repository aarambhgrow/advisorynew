import { jsonOk } from "@/lib/http";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publicService } from "@/modules/catalog/public";

export async function GET(_: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const service = await prisma.service.findFirst({
    where: { slug, status: "PUBLISHED", salePricePaise: { not: null } },
    include: { category: true },
  });
  if (!service) return await jsonOk({ error: "Service not found" }, { status: 404 });
  return await jsonOk({ service: { ...publicService(service), category: service.category } });
}
