import { z } from "zod";
import { prisma } from "@/lib/db";
import { clientIp, handleRouteError, jsonError, jsonOk } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

const enquiry = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().max(254).email(),
  mobile: z.string().trim().max(24).regex(/^\+?[\d ()-]+$/)
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, ""))),
  serviceId: z.string().max(64).optional(),
  message: z.string().trim().min(1).max(3000),
});

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return jsonError("Please submit the contact form.", 415);
    }
    const parsed = enquiry.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Check your name, mobile number, email and message.");
    const { serviceId, ...fields } = parsed.data;
    const limit = await rateLimit("enquiry:" + await clientIp(), 5, 900);
    if (!limit.allowed) return jsonError("Too many enquiries. Please try again in 15 minutes.", 429);
    const service = serviceId ? await prisma.service.findFirst({
      where: { id: serviceId, status: "PUBLISHED", salePricePaise: { not: null } },
      select: { name: true },
    }) : null;
    if (serviceId && !service) return jsonError("Please select another service or choose General enquiry.");
    await prisma.contactEnquiry.create({ data: { ...fields, serviceName: service?.name } });
    return await jsonOk({ ok: true }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
