import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { assertCsrf, handleRouteError, requireUser, jsonOk } from "@/lib/http";
import { getOrCreateCart, priceCart } from "@/modules/checkout/service";
import { randomToken } from "@/lib/crypto";
import { flagEnabled, SETTING_KEYS } from "@/lib/settings";
import { checkoutFlags } from "@/modules/checkout/service";
import { publicService } from "@/modules/catalog/public";
import type { Service } from "@prisma/client";

async function customerCart(priced: Awaited<ReturnType<typeof priceCart>>) {
  const flags = await checkoutFlags();
  return {
    couponsEnabled: flags.couponsEnabled,
    customPackageEnabled: await flagEnabled(SETTING_KEYS.customPackageEnabled, true),
    razorpayMethods: flags.razorpayMethods,
    localTestPayments: flags.localTestPayments,
    summary: priced.summary,
    lines: priced.lines.map(({ costPaise: _cost, ...line }) => line),
    cart: {
      ...priced.cart,
      items: priced.cart.items.map((item) => ({
        ...item,
        service: item.service ? publicService(item.service as Service) : null,
        package: item.package
          ? {
              ...item.package,
              items: item.package.items.map((row) => ({ ...row, service: publicService(row.service) })),
            }
          : null,
      })),
    },
  };
}

async function cartIdentity() {
  const user = await getSessionUser();
  const cookieStore = await cookies();
  let guestKey = cookieStore.get("ag_cart")?.value;
  if (!user && !guestKey) {
    guestKey = randomToken(12);
    cookieStore.set("ag_cart", guestKey, { httpOnly: true, sameSite: "lax", path: "/" });
  }
  return { user, guestKey };
}

export async function GET() {
  try {
    const { user, guestKey } = await cartIdentity();
    const cart = await getOrCreateCart(user?.id, guestKey);
    const priced = await priceCart(cart.id);
    return await jsonOk(await customerCart(priced));
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (user) await assertCsrf(request, user);
    const { guestKey } = await cartIdentity();
    const body = z.object({
      serviceId: z.string().optional(),
      packageId: z.string().optional(),
      customServiceIds: z.array(z.string()).optional(),
      couponCode: z.string().optional(),
    }).parse(await request.json());
    const cart = await getOrCreateCart(user?.id, guestKey);

    if (body.couponCode) {
      if (!(await flagEnabled(SETTING_KEYS.couponsEnabled))) {
        return await jsonOk({ error: "Coupons are disabled" }, { status: 403 });
      }
      const coupon = await prisma.coupon.findFirst({ where: { code: body.couponCode.toUpperCase(), isActive: true } });
      if (!coupon) return await jsonOk({ error: "Coupon is not valid" }, { status: 400 });
      await prisma.cart.update({ where: { id: cart.id }, data: { couponId: coupon.id } });
    } else if (body.customServiceIds?.length) {
      if (!(await flagEnabled(SETTING_KEYS.customPackageEnabled, true))) {
        return await jsonOk({ error: "Custom packages are disabled" }, { status: 403 });
      }
      const services = await prisma.service.findMany({
        where: { id: { in: body.customServiceIds }, status: "PUBLISHED", salePricePaise: { not: null } },
      });
      if (services.length !== body.customServiceIds.length) {
        return await jsonOk({ error: "One or more services are not available" }, { status: 400 });
      }
      for (const service of services) {
        await prisma.cartItem.create({ data: { cartId: cart.id, serviceId: service.id, quantity: 1 } });
      }
    } else if (body.serviceId) {
      const service = await prisma.service.findFirst({ where: { id: body.serviceId, status: "PUBLISHED", salePricePaise: { not: null } } });
      if (!service) return await jsonOk({ error: "Service is not available" }, { status: 400 });
      await prisma.cartItem.create({ data: { cartId: cart.id, serviceId: service.id } });
    } else if (body.packageId) {
      const pkg = await prisma.package.findFirst({
        where: {
          id: body.packageId,
          status: "PUBLISHED",
          finalPricePaise: { not: null },
          OR: [{ tier: { not: "ULTIMATE_TECHNO" } }, { technoEnabled: true }],
        },
      });
      if (!pkg) return await jsonOk({ error: "Package is not available" }, { status: 400 });
      await prisma.cartItem.create({ data: { cartId: cart.id, packageId: pkg.id } });
    }
    return await jsonOk(await customerCart(await priceCart(cart.id)));
  } catch (error) {
    return await handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    await assertCsrf(request, user);
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get("itemId");
    const cart = await getOrCreateCart(user.id);
    if (itemId) await prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
    return await jsonOk(await customerCart(await priceCart(cart.id)));
  } catch (error) {
    return await handleRouteError(error);
  }
}
