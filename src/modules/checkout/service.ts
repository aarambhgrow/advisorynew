import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "crypto";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { prisma } from "@/lib/db";
import { getSetting, flagEnabled, SETTING_KEYS } from "@/lib/settings";
import { priceCheckoutLine, summariseCheckout } from "@/modules/pricing/engine";
import { attachWorkflowForOrderItem } from "@/modules/workflows/engine";
import { enqueueNotification } from "@/modules/notifications/service";
import { writeAudit } from "@/lib/audit";

async function nextNumber(id: string) {
  const row = await prisma.numberSequence.update({
    where: { id },
    data: { nextVal: { increment: 1 } },
  });
  return `${row.prefix}-${String(row.nextVal - 1).padStart(5, "0")}`;
}

async function nextInvoiceNumber() {
  const prefix = (await getSetting(SETTING_KEYS.invoicePrefix, "AG")) || "AG";
  const row = await prisma.numberSequence.update({
    where: { id: "invoice" },
    data: { nextVal: { increment: 1 }, prefix },
  });
  return `${prefix}-${String(row.nextVal - 1).padStart(5, "0")}`;
}

export function laterGovernmentDue(cart: {
  items: {
    quantity?: number | null;
    service?: { governmentFeeMode: string; governmentFeeMinPaise?: number | null } | null;
    package?: { items: { quantity: number; service: { governmentFeeMode: string; governmentFeeMinPaise?: number | null } }[] } | null;
  }[];
}) {
  let due = 0;
  for (const item of cart.items) {
    const qty = item.quantity || 1;
    if (item.package) {
      for (const row of item.package.items) {
        const mode = row.service.governmentFeeMode;
        if (mode === "RANGE") due += (row.service.governmentFeeMinPaise ?? 0) * (row.quantity || 1) * qty;
      }
    } else if (item.service && ["RANGE", "NOT_ENTERED", "PAY_LATER"].includes(item.service.governmentFeeMode)) {
      if (item.service.governmentFeeMode === "RANGE") due += (item.service.governmentFeeMinPaise ?? 0) * qty;
    }
  }
  return due;
}

async function paymentConfig(required = false) {
  const [keyId, keySecret, webhook] = await Promise.all([
    getSetting(SETTING_KEYS.razorpayKeyId), getSetting(SETTING_KEYS.razorpayKeySecret),
    getSetting(SETTING_KEYS.razorpayWebhookSecret),
  ]);
  const localTestPayments = !keyId && !keySecret && !webhook && process.env.NODE_ENV !== "production"
    && await flagEnabled(SETTING_KEYS.localTestPayments, true);
  if (required && !localTestPayments && (!keyId || !keySecret)) {
    throw Object.assign(new Error("Online payments are not configured yet. Please contact support."), {status:503});
  }
  return {keyId, keySecret, localTestPayments};
}

export async function checkoutFlags() {
  const methods = (await getSetting(SETTING_KEYS.razorpayEnabledMethods, "card,upi,netbanking,wallet"))
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return {
    couponsEnabled: await flagEnabled(SETTING_KEYS.couponsEnabled),
    razorpayMethods: methods,
    localTestPayments: (await paymentConfig()).localTestPayments,
  };
}

export async function getOrCreateCart(userId?: string, guestKey?: string) {
  if (userId) {
    return prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      include: { items: { include: { service: true, package: { include: { items: { include: { service: true } } } } } }, coupon: true },
    });
  }
  if (!guestKey) throw Object.assign(new Error("Selection unavailable"), { status: 400 });
  return prisma.cart.upsert({
    where: { guestKey },
    update: {},
    create: { guestKey },
    include: { items: { include: { service: true, package: { include: { items: { include: { service: true } } } } } }, coupon: true },
  });
}

export async function priceCart(cartId: string) {
  const cart = await prisma.cart.findUniqueOrThrow({
    where: { id: cartId },
    include: { items: { include: { service: true, package: { include: { items: { include: { service: true } } } } } }, coupon: true },
  });
  const lines = cart.items.map((item) => {
    if (item.package) {
      return priceCheckoutLine({
        title: item.package.name,
        quantity: item.quantity,
        packageFinalPricePaise: item.package.finalPricePaise,
        packageGstRateBps: item.package.gstRateBps,
        packageGstTreatment: item.package.gstTreatment,
        packageServices: item.package.items.map((row) => ({ quantity: row.quantity, service: row.service })),
      });
    }
    return priceCheckoutLine({
      title: item.service!.name,
      quantity: item.quantity,
      service: item.service!,
    });
  });
  let couponDiscount = 0;
  const couponsEnabled = await flagEnabled(SETTING_KEYS.couponsEnabled);
  if (couponsEnabled && cart.coupon?.isActive) {
    const now = new Date();
    const inWindow = (!cart.coupon.startsAt || cart.coupon.startsAt <= now) && (!cart.coupon.endsAt || cart.coupon.endsAt >= now);
    if (inWindow) {
      const professional = lines.reduce((sum, line) => sum + line.professionalPayablePaise, 0);
      if (cart.coupon.percentOffBps) couponDiscount = Math.round((professional * cart.coupon.percentOffBps) / 10000);
      if (cart.coupon.amountOffPaise) couponDiscount = cart.coupon.amountOffPaise;
    }
  }
  return { cart, lines, summary: summariseCheckout(lines, couponDiscount) };
}

export async function startCheckout(input: {
  userId: string;
  businessProfileId: string;
  termsAccepted: boolean;
  filingConsent?: boolean;
}) {
  if (!input.termsAccepted) throw Object.assign(new Error("Please accept the terms"), { status: 400 });
  if (!input.filingConsent) throw Object.assign(new Error("Please confirm client-led government filing consent"), { status: 400 });
  const business = await prisma.businessProfile.findFirst({
    where: { id: input.businessProfileId, customer: { userId: input.userId } },
  });
  if (!business) throw Object.assign(new Error("Business not found"), { status: 404 });

  const cart = await getOrCreateCart(input.userId);
  if (!cart.items.length) throw Object.assign(new Error("Your selection is empty"), { status: 400 });
  for (const item of cart.items) {
    if (item.service && (item.service.status !== "PUBLISHED" || item.service.salePricePaise == null)) {
      throw Object.assign(new Error("A service in your selection is not available"), { status: 400 });
    }
    if (item.package && (item.package.status !== "PUBLISHED" || item.package.finalPricePaise == null || (item.package.tier === "ULTIMATE_TECHNO" && !item.package.technoEnabled))) {
      throw Object.assign(new Error("A package in your selection is not available"), { status: 400 });
    }
  }

  const priced = await priceCart(cart.id);
  const {keyId, keySecret, localTestPayments} = await paymentConfig(true);
  const orderNumber = await nextNumber("order");
  const order = await prisma.order.create({
    data: {
      orderNumber,
      userId: input.userId,
      businessProfileId: business.id,
      status: "PENDING_PAYMENT",
      paymentStatus: "PENDING",
      professionalPaise: priced.summary.professionalPaise,
      governmentPaise: priced.summary.governmentPaise,
      governmentDuePaise: laterGovernmentDue(cart),
      gstPaise: priced.summary.gstPaise,
      discountPaise: priced.summary.discountPaise,
      payablePaise: priced.summary.payablePaise,
      couponId: cart.couponId,
      termsAcceptedAt: new Date(),
      items: {
        create: cart.items.map((item, index) => {
          const line = priced.lines[index];
          return {
            serviceId: item.serviceId,
            packageId: item.packageId,
            title: item.package?.name || item.service!.name,
            quantity: item.quantity,
            salePricePaise: line.salePricePaise,
            discountedPricePaise: line.discountedPricePaise,
            chargedPricePaise: line.chargedPricePaise,
            governmentFeeMode: item.service?.governmentFeeMode || "FIXED",
            governmentFeePaise: line.governmentFeePaise,
            costPaise: line.costPaise,
            gstPaise: line.gstPaise,
            snapshotJson: line,
          };
        }),
      },
    },
    include: { items: true, user: true },
  });

  const payment = await prisma.payment.create({
    data: { orderId: order.id, amountPaise: order.payablePaise, status: "PENDING", purpose: "CHECKOUT" },
  });

  let razorpayOrderId: string | null = null;
  if (keyId && keySecret) {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const created = await razorpay.orders.create({
      amount: order.payablePaise,
      currency: "INR",
      receipt: order.orderNumber,
      notes: { orderId: order.id },
    });
    razorpayOrderId = created.id;
    await prisma.payment.update({ where: { id: payment.id }, data: { providerOrderId: created.id } });
  }

  await prisma.customerConsent.create({
    data: {
      userId: input.userId,
      orderId: order.id,
      actionKey: "government.filing",
      statement: "The customer authorised AarambhGrow to assist with government filing. Authentication is client-led. Portal passwords and OTPs are not stored.",
    },
  });

  await enqueueNotification({
    userId: order.userId,
    eventKey: "order.placed",
    toEmail: order.user.email,
    vars: { customer_name: order.user.name, order_id: order.orderNumber, portal_link: `${process.env.APP_URL}/customer/orders/${order.id}` },
  });

  return {
    order,
    paymentId: payment.id,
    razorpayOrderId,
    keyId: keyId || null,
    localTestPayments,
    razorpayMethods: (await checkoutFlags()).razorpayMethods,
  };
}

export async function startGovernmentFeePayment(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId }, include: { payments: true } });
  if (!order) throw Object.assign(new Error("Order not found"), { status: 404 });
  const due = order.governmentConfirmedPaise;
  if (due == null || due <= 0) throw Object.assign(new Error("Government fee is not confirmed yet"), { status: 400 });
  const already = order.payments.find((row) => row.purpose === "GOVERNMENT_FEE" && row.status === "CAPTURED");
  if (already) throw Object.assign(new Error("Government fee is already paid"), { status: 400 });
  const {keyId, keySecret, localTestPayments} = await paymentConfig(true);
  const payment = await prisma.payment.create({
    data: { orderId: order.id, amountPaise: due, status: "PENDING", purpose: "GOVERNMENT_FEE" },
  });
  let razorpayOrderId: string | null = null;
  if (keyId && keySecret) {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const created = await razorpay.orders.create({
      amount: due,
      currency: "INR",
      receipt: `${order.orderNumber}-gov`,
      notes: { orderId: order.id, purpose: "GOVERNMENT_FEE" },
    });
    razorpayOrderId = created.id;
    await prisma.payment.update({ where: { id: payment.id }, data: { providerOrderId: created.id } });
  }
  return {
    order,
    paymentId: payment.id,
    amountPaise: due,
    razorpayOrderId,
    keyId: keyId || null,
    localTestPayments,
    razorpayMethods: (await checkoutFlags()).razorpayMethods,
  };
}

export async function confirmPayment(input: {
  orderId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  localTest?: boolean;
  purpose?: "CHECKOUT" | "GOVERNMENT_FEE";
}) {
  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: { items: true, payments: true, user: true },
  });
  if (!order) throw Object.assign(new Error("Order not found"), { status: 404 });
  const purpose = input.purpose || "CHECKOUT";
  if (purpose === "CHECKOUT" && order.paymentStatus === "CAPTURED") {
    for (const item of order.items) await attachWorkflowForOrderItem(item.id);
    return order;
  }

  const payment = order.payments.find(row => row.purpose === purpose &&
    (input.localTest ? !row.providerOrderId : !!row.providerOrderId && row.providerOrderId === input.razorpayOrderId));
  if (!payment) throw Object.assign(new Error("Payment not found"), { status: 404 });

  if (input.localTest) {
    const allowed = (await paymentConfig()).localTestPayments;
    if (!allowed) throw Object.assign(new Error("Local test payment is disabled"), { status: 403 });
  } else {
    const {keyId, keySecret: secret} = await paymentConfig(true);
    if (!secret || !payment.providerOrderId || !input.razorpayOrderId || !input.razorpayPaymentId || !input.razorpaySignature) {
      throw Object.assign(new Error("Payment confirmation is incomplete"), { status: 400 });
    }
    const expected = createHmac("sha256", secret).update(`${payment.providerOrderId}|${input.razorpayPaymentId}`).digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(input.razorpaySignature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw Object.assign(new Error("Payment signature is invalid"), { status: 400 });
    }
    const gateway = new Razorpay({key_id:keyId, key_secret:secret});
    const remote = await gateway.payments.fetch(input.razorpayPaymentId);
    if (remote.id !== input.razorpayPaymentId || remote.order_id !== payment.providerOrderId ||
        remote.currency !== "INR" || Number(remote.amount) !== payment.amountPaise || remote.status !== "captured") {
      throw Object.assign(new Error("Payment capture could not be verified. Check your order before trying again."), {status:409});
    }
  }

  const existingCaptured = await prisma.payment.findFirst({
    where: { orderId: order.id, status: "CAPTURED", purpose },
  });
  if (existingCaptured && purpose === "CHECKOUT") return order;
  if (existingCaptured && purpose === "GOVERNMENT_FEE") return order;

  const claimed = await prisma.payment.updateMany({
    where: { id: payment.id, status: {in:["PENDING","FAILED"]} },
    data: {
      status: "CAPTURED",
      providerPaymentId: input.localTest ? `local_${payment.id}` : input.razorpayPaymentId,
      method: input.localTest ? "local-test" : "razorpay",
    },
  });

  if (!claimed.count) return prisma.order.findUniqueOrThrow({ where: {id:order.id}, include:{items:true,user:true} });
  if (purpose === "GOVERNMENT_FEE") {
    const invoiceNumber = await nextInvoiceNumber();
    await prisma.invoice.create({
      data: { orderId: order.id, invoiceNumber, kind: "GOVERNMENT_FEE", amountPaise: payment.amountPaise, gstPaise: 0 },
    });
    await writeAudit({ actorId: order.userId, action: "payment.government_fee", entityType: "Order", entityId: order.id });
    return prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true, user: true } });
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: "IN_PROGRESS", paymentStatus: "CAPTURED" },
    include: { items: true, user: true },
  });

  await issueDocuments(updated.id);
  for (const item of updated.items) {
    await attachWorkflowForOrderItem(item.id);
  }
  await prisma.cart.updateMany({ where: { userId: order.userId }, data: {} });
  const cart = await prisma.cart.findUnique({ where: { userId: order.userId } });
  if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });

  await enqueueNotification({
    userId: order.userId,
    eventKey: "payment.successful",
    toEmail: order.user.email,
    vars: { customer_name: order.user.name, order_id: order.orderNumber, portal_link: `${process.env.APP_URL}/customer/orders/${order.id}` },
  });
  await writeAudit({ actorId: order.userId, action: "payment.captured", entityType: "Order", entityId: order.id });
  return updated;
}

async function issueDocuments(orderId: string) {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const receiptNumber = await nextInvoiceNumber();
  const invoiceNumber = await nextInvoiceNumber();
  await prisma.invoice.create({
    data: { orderId, invoiceNumber: receiptNumber, kind: "RECEIPT", amountPaise: order.payablePaise, gstPaise: order.gstPaise },
  });
  await prisma.invoice.create({
    data: { orderId, invoiceNumber, kind: "TAX_INVOICE", amountPaise: order.payablePaise, gstPaise: order.gstPaise },
  });
}

export async function renderInvoicePdf(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { order: { include: { user: true, business: true } } },
  });
  if (!invoice) throw Object.assign(new Error("Invoice not found"), { status: 404 });
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const companyName = await getSetting(SETTING_KEYS.companyName, "AarambhGrow Advisory Pvt. Ltd.");
  const gstin = await getSetting(SETTING_KEYS.gstin);
  const address = await getSetting(SETTING_KEYS.companyAddress);
  const lines = [
    companyName,
    gstin ? `GSTIN: ${gstin}` : "GSTIN: not entered",
    address,
    invoice.kind === "RECEIPT" ? "Payment receipt" : invoice.kind === "GOVERNMENT_FEE" ? "Government fee receipt" : "Tax invoice",
    `Number: ${invoice.invoiceNumber}`,
    `Order: ${invoice.order.orderNumber}`,
    `Customer: ${invoice.order.user.name}`,
    `Business: ${invoice.order.business?.legalName || "-"}`,
    `Professional charges: ${(invoice.order.professionalPaise / 100).toFixed(2)}`,
    `Government fees: ${(invoice.order.governmentPaise / 100).toFixed(2)}`,
    `GST: ${(invoice.gstPaise / 100).toFixed(2)}`,
    `Amount: ${(invoice.amountPaise / 100).toFixed(2)}`,
  ];
  lines.forEach((line, index) => page.drawText(line, { x: 50, y: 780 - index * 24, size: 12, font }));
  return Buffer.from(await pdf.save());
}

export async function recordAndExecuteRefund(input: { actorId: string; orderId: string; amountPaise: number; reason: string }) {
  const payment = await prisma.payment.findFirst({
    where: { orderId: input.orderId, status: { in: ["CAPTURED", "PARTIALLY_REFUNDED"] } },
    orderBy: { createdAt: "desc" },
    include: { refunds: true },
  });
  if (!payment) throw Object.assign(new Error("Captured payment not found"), { status: 404 });
  const already = payment.refunds
    .filter((row) => row.status === "PROCESSED" || row.status === "REQUESTED")
    .reduce((sum, row) => sum + row.amountPaise, 0);
  if (already + input.amountPaise > payment.amountPaise) {
    throw Object.assign(new Error("Refund amount exceeds the remaining captured payment"), { status: 400 });
  }

  const local = !payment.providerPaymentId || payment.providerPaymentId.startsWith("local_") || payment.method === "local-test";
  let providerRefundId: string | null = null;
  let status = "PROCESSED";
  if (!local) {
    const keyId = await getSetting(SETTING_KEYS.razorpayKeyId);
    const keySecret = await getSetting(SETTING_KEYS.razorpayKeySecret);
    if (!keyId || !keySecret || !payment.providerPaymentId) {
      throw Object.assign(new Error("Razorpay keys are required to refund a gateway payment"), { status: 400 });
    }
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const created = await razorpay.payments.refund(payment.providerPaymentId, {
      amount: input.amountPaise,
      notes: { reason: input.reason.slice(0, 200), orderId: input.orderId },
    });
    providerRefundId = created.id;
    status = created.status === "processed" ? "PROCESSED" : "REQUESTED";
  }

  const refund = await prisma.refund.create({
    data: {
      orderId: input.orderId,
      paymentId: payment.id,
      amountPaise: input.amountPaise,
      reason: input.reason,
      status,
      providerRefundId,
    },
  });

  if (status === "PROCESSED") {
    const refunded = already + input.amountPaise;
    const paymentStatus = refunded >= payment.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED";
    await prisma.payment.update({ where: { id: payment.id }, data: { status: paymentStatus } });
    await prisma.order.update({ where: { id: input.orderId }, data: { paymentStatus } });
  }

  await writeAudit({
    actorId: input.actorId,
    action: "refund.create",
    entityType: "Refund",
    entityId: refund.id,
    before: { paymentStatus: payment.status, providerPaymentId: payment.providerPaymentId },
    after: { amountPaise: input.amountPaise, status, providerRefundId },
  });
  return refund;
}

export async function handleRazorpayWebhook(rawBody: string, signature: string | null) {
  const secret = await getSetting(SETTING_KEYS.razorpayWebhookSecret);
  const expected = secret ? createHmac("sha256", secret).update(rawBody).digest("hex") : "";
  const signatureOk = Boolean(secret && signature && Buffer.byteLength(signature) === expected.length &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(signature)));
  if (!signatureOk) throw Object.assign(new Error("Invalid webhook signature"), { status: 400 });
  const payload = JSON.parse(rawBody) as {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; status?: string; fee?: number } };
      refund?: { entity?: { id?: string; payment_id?: string; amount?: number; status?: string } };
    };
  };
  const eventId = `${payload.event || "event"}:${payload.payload?.payment?.entity?.id || payload.payload?.refund?.entity?.id || Date.now()}`;
  const existing = await prisma.webhookLog.findUnique({ where: { eventId } });
  if (existing?.processedAt) return { duplicate: true };
  await prisma.webhookLog.upsert({
    where: { eventId },
    update: { signatureOk, payload },
    create: { provider: "razorpay", eventId, eventType: payload.event || "unknown", signatureOk, payload },
  });


  const entity = payload.payload?.payment?.entity;
  if (payload.event === "payment.captured" && entity?.order_id && entity.id) {
    const payment = await prisma.payment.findFirst({ where: { providerOrderId: entity.order_id } });
    if (payment) {
      if (typeof entity.fee === "number") {
        await prisma.payment.update({ where: { id: payment.id }, data: { feePaise: entity.fee, rawPayload: payload } });
      }
      await confirmPayment({
        orderId: payment.orderId,
        razorpayOrderId: entity.order_id,
        razorpayPaymentId: entity.id,
        razorpaySignature: createHmac("sha256", await getSetting(SETTING_KEYS.razorpayKeySecret))
          .update(`${entity.order_id}|${entity.id}`)
          .digest("hex"),
        purpose: payment.purpose === "GOVERNMENT_FEE" ? "GOVERNMENT_FEE" : "CHECKOUT",
      });
    }
  }
  const refundEntity = payload.payload?.refund?.entity;
  if ((payload.event === "refund.processed" || payload.event === "refund.created") && refundEntity?.payment_id) {
    const payment = await prisma.payment.findFirst({ where: { providerPaymentId: refundEntity.payment_id }, include: { refunds: true } });
    if (payment) {
      const refund = payment.refunds.find((row) => row.providerRefundId === refundEntity.id) || payment.refunds[0];
      if (refund) {
        await prisma.refund.update({
          where: { id: refund.id },
          data: { status: refundEntity.status === "processed" ? "PROCESSED" : "REQUESTED", providerRefundId: refundEntity.id },
        });
      }
      const refunded = (refundEntity.amount ?? payment.amountPaise);
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: refunded >= payment.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED" },
      });
      await prisma.order.update({
        where: { id: payment.orderId },
        data: { paymentStatus: refunded >= payment.amountPaise ? "REFUNDED" : "PARTIALLY_REFUNDED" },
      });
    }
  }
  if (payload.event === "payment.failed" && entity?.order_id) {
    const payment = await prisma.payment.findFirst({ where: { providerOrderId: entity.order_id }, include: { order: { include: { user: true } } } });
    if (payment && payment.status === "PENDING") {
      await prisma.payment.updateMany({ where: { id: payment.id, status:"PENDING" }, data: { status: "FAILED" } });
      if (payment.purpose === "CHECKOUT") await prisma.order.updateMany({ where: { id: payment.orderId, paymentStatus:"PENDING" }, data: { paymentStatus: "FAILED" } });
      await enqueueNotification({
        userId: payment.order.userId,
        eventKey: "payment.failed",
        toEmail: payment.order.user.email,
        vars: { customer_name: payment.order.user.name, order_id: payment.order.orderNumber },
      });
    }
  }
  await prisma.webhookLog.update({ where: { eventId }, data: { processedAt: new Date() } });
  return { duplicate: false };
}
