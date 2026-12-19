import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, requireCustomer, jsonOk } from "@/lib/http";
import { listMeta, matchesQuery, paginateRows, parseListQuery, sortRows } from "@/lib/list-query";

export async function GET(request: Request) {
  try {
    const user = await requireCustomer();
    const query = parseListQuery(new URL(request.url).searchParams, { sort: "legalName" });
    const profile = await prisma.customerProfile.findUnique({
      where: { userId: user.id },
      include: { businesses: { include: { addresses: true } } },
    });
    let businesses = profile?.businesses ?? [];
    businesses = businesses.filter((business) => matchesQuery([business.legalName, business.constitution, business.pan, business.gstin], query.q));
    businesses = sortRows(businesses, query, {
      legalName: (business) => business.legalName,
      constitution: (business) => business.constitution,
    });
    const page = paginateRows(businesses, query);
    return await jsonOk({ businesses: page.rows, ...listMeta(query, page.total) });
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireCustomer();
    await assertCsrf(request, user);
    const body = z.object({
      legalName: z.string().min(2),
      constitution: z.string().min(2),
      pan: z.string().optional(),
      gstin: z.string().optional(),
      cin: z.string().optional(),
      llpin: z.string().optional(),
      authorisedName: z.string().optional(),
      authorisedEmail: z.string().optional(),
      authorisedMobile: z.string().optional(),
      line1: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      pincode: z.string().optional(),
    }).parse(await request.json());
    const profile = await prisma.customerProfile.findUniqueOrThrow({ where: { userId: user.id } });
    const business = await prisma.businessProfile.create({
      data: {
        customerProfileId: profile.id,
        legalName: body.legalName,
        constitution: body.constitution,
        pan: body.pan,
        gstin: body.gstin,
        cin: body.cin,
        llpin: body.llpin,
        authorisedName: body.authorisedName,
        authorisedEmail: body.authorisedEmail,
        authorisedMobile: body.authorisedMobile,
        addresses: body.line1 && body.city && body.state && body.pincode ? {
          create: { line1: body.line1, city: body.city, state: body.state, pincode: body.pincode },
        } : undefined,
      },
      include: { addresses: true },
    });
    return await jsonOk({ business });
  } catch (error) {
    return await handleRouteError(error);
  }
}
