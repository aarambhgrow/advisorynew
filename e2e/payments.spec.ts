import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { loginAs } from "./helpers";

function envValue(key: string) {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((row) => row.startsWith(`${key}=`));
  return (line || "").slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

function csrfFrom(cookies: { name: string; value: string }[]) {
  return cookies.find((cookie) => cookie.name === "ag_csrf")?.value || "";
}

async function saveFlag(page: import("@playwright/test").Page, value: string) {
  const csrf = csrfFrom(await page.context().cookies());
  const response = await page.request.post("/api/v1/admin/settings", {
    headers: { "x-csrf-token": csrf },
    data: { values: { "features.localTestPayments": value } },
  });
  expect(response.ok()).toBeTruthy();
}

test("local test payments complete only while the non-production flag is on", async ({ page }) => {
  test.setTimeout(180_000);
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));
  const settings = await page.request.get("/api/v1/admin/settings");
  expect(settings.ok()).toBeTruthy();
  const payload = await settings.json() as { settings: Record<string, string> };
  const previous = payload.settings["features.localTestPayments"] || "true";
  const secrets = ["razorpay.keySecret", "razorpay.webhookSecret", "resend.apiKey", "sms.apiKey", "whatsapp.token", "r2.accessKey", "r2.secretKey"];
  for (const key of secrets) expect(payload.settings[key] || "").toBe("");

  await page.goto("/admin/settings");
  await page.getByRole("tab", { name: "Payment Gateway" }).click();
  await expect(page.getByLabel("Key secret")).toHaveValue("");

  await saveFlag(page, "true");
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();

  await loginAs(page, "buyer.a@example.com", "CustomerPass1");
  const flagsOn = await page.request.get("/api/v1/checkout");
  const onBody = await flagsOn.json() as { localTestPayments?: boolean };
  expect(onBody.localTestPayments).toBe(true);

  await page.goto("/services");
  await page.locator("a[href^='/services/']").first().click();
  await page.getByRole("button", { name: "Buy Now" }).click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await expect(page.getByPlaceholder("Full name")).not.toHaveValue("");
  const business = page.locator("#businessProfileId");
  const options = await business.locator("option").allTextContents();
  const existing = options.find((label) => label && label !== "Create a new business");
  if (existing) await business.selectOption({ label: existing });
  else {
    await page.getByPlaceholder("Business name").fill("QA Payments");
    await page.getByPlaceholder("Proprietorship, LLP, Private Limited").fill("Proprietorship");
  }
  await page.getByRole("checkbox", { name: /I accept the terms/ }).check();
  await page.getByRole("checkbox", { name: /I consent to client-led/ }).check();
  const checkoutPromise = page.waitForResponse((response) => response.url().includes("/api/v1/checkout") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Pay and place order" }).click();
  const checkout = await checkoutPromise;
  const checkoutBody = await checkout.json() as { order?: { id: string }; localTestPayments?: boolean; razorpayOrderId?: string | null; keyId?: string | null };
  expect(checkoutBody.localTestPayments).toBe(true);
  if (checkoutBody.razorpayOrderId && checkoutBody.keyId) {
    await expect(page.getByText("Complete payment in the Razorpay window")).toBeVisible();
  } else {
    await page.waitForURL(/\/customer\/orders\//, { timeout: 30_000 });
  }

  await page.goto("/customer");
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));
  await saveFlag(page, "false");
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();

  await loginAs(page, "buyer.a@example.com", "CustomerPass1");
  const flagsOff = await page.request.get("/api/v1/checkout");
  const offBody = await flagsOff.json() as { localTestPayments?: boolean };
  expect(offBody.localTestPayments).toBe(false);

  await page.goto("/services");
  await page.locator("a[href^='/services/']").first().click();
  await page.getByRole("button", { name: "Buy Now" }).click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await expect(page.getByPlaceholder("Full name")).not.toHaveValue("");
  if (existing) await page.locator("#businessProfileId").selectOption({ label: existing });
  await page.getByRole("checkbox", { name: /I accept the terms/ }).check();
  await page.getByRole("checkbox", { name: /I consent to client-led/ }).check();
  const offCheckoutPromise = page.waitForResponse((response) => response.url().includes("/api/v1/checkout") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Pay and place order" }).click();
  const offCheckout = await offCheckoutPromise;
  const offCheckoutBody = await offCheckout.json() as { order?: { id: string }; localTestPayments?: boolean; razorpayOrderId?: string | null };
  expect(offCheckoutBody.localTestPayments).toBe(false);
  if (!offCheckoutBody.razorpayOrderId && offCheckoutBody.order?.id) {
    const csrf = csrfFrom(await page.context().cookies());
    const denied = await page.request.post("/api/v1/payments/confirm", {
      headers: { "x-csrf-token": csrf },
      data: { orderId: offCheckoutBody.order.id, localTest: true },
    });
    expect(denied.status()).toBe(403);
    await expect(page.getByText("Payment gateway is ready")).toBeVisible();
  }

  await page.goto("/customer");
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));
  await saveFlag(page, previous);
});
