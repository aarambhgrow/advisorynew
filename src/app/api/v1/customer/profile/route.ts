import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireCustomer, jsonOk } from "@/lib/http";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    const user = await requireCustomer();
    const invoices = await prisma.invoice.findMany({
      where: { order: { userId: user.id } },
      include: { order: { select: { orderNumber: true } } },
      orderBy: { issuedAt: "desc" },
    });
    const certificates = await prisma.applicationReference.findMany({
      where: { order: { userId: user.id }, certificateAssetId: { not: null } },
      include: { order: { select: { orderNumber: true } } },
    });
    return await jsonOk({
      profile: { name: user.name, email: user.email, mobile: user.mobile },
      invoices,
      certificates: certificates.map((row) => ({
        id: row.id,
        orderNumber: row.order.orderNumber,
        certificateAssetId: row.certificateAssetId,
        acknowledgementNumber: row.customerVisible ? row.acknowledgementNumber : null,
      })),
    });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireCustomer();
    await assertCsrf(request, user);
    const body = z.object({
      name: z.string().min(2),
      mobile: z.string().optional().nullable(),
    }).parse(await request.json());
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { name: body.name, mobile: body.mobile || null },
    });
    await writeAudit({
      actorId: user.id,
      action: "customer.profile.update",
      entityType: "User",
      entityId: user.id,
      before: { name: user.name, mobile: user.mobile },
      after: { name: updated.name, mobile: updated.mobile },
    });
    return await jsonOk({ profile: { name: updated.name, email: updated.email, mobile: updated.mobile } });
  } catch (error) {
    return await handleRouteError(error);
  }
}
