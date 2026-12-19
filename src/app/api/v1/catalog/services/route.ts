import { jsonOk } from "@/lib/http";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publicService } from "@/modules/catalog/public";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const services = await prisma.service.findMany({
    where: {
      status: "PUBLISHED",
      salePricePaise: { not: null },
      ...(category ? { category: { slug: category } } : {}),
    },
    include: { category: true },
    orderBy: { name: "asc" },
  });
  const categories = await prisma.serviceCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  return await jsonOk({
    categories,
    services: services.map((service) => ({ ...publicService(service), category: service.category })),
  });
}
