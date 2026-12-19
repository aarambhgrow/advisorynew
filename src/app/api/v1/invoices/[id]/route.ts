import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleRouteError, jsonOk, logAccess, requestAccessContext, requireUser } from "@/lib/http";
import { hasPermission } from "@/lib/rbac";
import { renderInvoicePdf } from "@/modules/checkout/service";

async function logFinal(status: number, userId?: string) {
  const access = await requestAccessContext();
  await logAccess(access.path, access.method, status, userId).catch(() => undefined);
}

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const invoice = await prisma.invoice.findUnique({ where: { id }, include: { order: true } });
    if (!invoice) return await jsonOk({ error: "Invoice not found" }, { status: 404 }, user.id);
    const staff = user.kind === "STAFF" && (await hasPermission(user, "invoices.view"));
    if (invoice.order.userId !== user.id && !staff) return await jsonOk({ error: "Permission denied" }, { status: 403 }, user.id);
    const pdf = await renderInvoicePdf(invoice.id);
    await logFinal(200, user.id);
    return new NextResponse(pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.pdf"` } });
  } catch (error) {
    return await handleRouteError(error);
  }
}
