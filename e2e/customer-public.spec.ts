import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { expectNoHorizontalOverflow, loginAs, viewports } from "./helpers";

function envValue(key: string) {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((row) => row.startsWith(`${key}=`));
  return (line || "").slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

function csrfFrom(pageCookies: { name: string; value: string }[]) {
  return pageCookies.find((cookie) => cookie.name === "ag_csrf")?.value || "";
}

function hasSecretLeak(payload: unknown) {
  const text = JSON.stringify(payload);
  return text.includes("passwordHash") || text.includes("costPaise") || text.includes("localPath") || text.includes("r2Key");
}

test("public header, cart remove, checkout business selection, and order tabs", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Login" })).toBeVisible();

  await loginAs(page, "buyer.a@example.com", "CustomerPass1");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "My account" })).toBeVisible();

  await page.goto("/services");
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();
  await page.locator("a[href^='/services/']").first().click();
  await page.getByRole("button", { name: "Buy Now" }).click();
  await expect(page.getByRole("heading", { name: "My Selection" })).toBeVisible();
  await expect(page.getByText(/Quantity \d+/).first()).toBeVisible();

  await page.goto("/services");
  await page.locator("a[href^='/services/']").first().click();
  await page.getByRole("button", { name: "Buy Now" }).click();
  await expect(page.getByRole("button", { name: "Remove" }).first()).toBeVisible();
  const removeCount = await page.getByRole("button", { name: "Remove" }).count();
  await page.getByRole("button", { name: "Remove" }).first().click();
  await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(removeCount - 1);
  await expect(page.getByText(/Quantity \d+/).first()).toBeVisible();

  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
  await expect(page.getByPlaceholder("Full name")).not.toHaveValue("");
  const business = page.locator("#businessProfileId");
  const options = await business.locator("option").allTextContents();
  const existing = options.find((label) => label && label !== "Create a new business");
  if (existing) {
    await business.selectOption({ label: existing });
    await expect(page.getByPlaceholder("Business name")).toHaveCount(0);
  } else {
    await business.selectOption("");
    await expect(page.getByPlaceholder("Business name")).toBeVisible();
    await page.getByPlaceholder("Business name").fill("QA Business");
    await page.getByPlaceholder("Proprietorship, LLP, Private Limited").fill("Proprietorship");
  }
  await page.getByText("I accept the terms").click();
  await page.getByText("I consent to client-led government filing").click();
  await page.getByRole("button", { name: "Pay and place order" }).click();
  await page.waitForURL(/\/customer\/orders\//, { timeout: 30_000 });
  await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
  const tabScroller = page.locator("[role=tablist]");
  await expect(tabScroller).toBeVisible();
  await page.getByRole("tab", { name: "Progress" }).click();
  await expect(page.getByText(/Workflow \d+/).first()).toBeVisible();

  const orderId = page.url().split("/").pop() || "";
  const detail = await page.request.get(`/api/v1/customer/orders/${orderId}`);
  const payload = await detail.json();
  expect(hasSecretLeak(payload)).toBe(false);

  const cart = await page.request.get("/api/v1/cart");
  const cartBody = await cart.json() as { customPackageEnabled?: boolean };
  expect(typeof cartBody.customPackageEnabled).toBe("boolean");

  await page.goto("/customer");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "My orders" })).toBeVisible();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of ["/", "/services", "/packages", "/cart", "/customer", "/customer/orders", `/customer/orders/${orderId}`]) {
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
    }
    if (viewport.width < 768) {
      await page.goto("/");
      await page.getByRole("button", { name: "Menu" }).click();
      await expect(page.getByRole("link", { name: "Services", exact: true })).toBeVisible();
      await page.goto("/customer/orders");
      await page.getByLabel("Toggle navigation").click();
      await expect(page.getByRole("link", { name: "My orders" })).toBeVisible();
    }
  }
});

test("custom package flag hides the builder and the cart API still rejects it", async ({ page }) => {
  test.setTimeout(120_000);
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));
  const settings = await page.request.get("/api/v1/admin/settings");
  expect(settings.ok()).toBeTruthy();
  const current = await settings.json() as { settings: Record<string, string> };
  const previous = current.settings["features.customPackage"] || "true";
  const csrf = csrfFrom(await page.context().cookies());
  const save = await page.request.post("/api/v1/admin/settings", {
    headers: { "x-csrf-token": csrf },
    data: { values: { "features.customPackage": "false" } },
  });
  expect(save.ok()).toBeTruthy();

  await page.goto("/packages");
  await expect(page.getByRole("link", { name: "Build a custom package" })).toHaveCount(0);
  await page.goto("/packages/custom");
  await expect(page.getByText("Custom packages are unavailable")).toBeVisible();
  const denied = await page.request.post("/api/v1/cart", {
    headers: { "x-csrf-token": csrf },
    data: { customServiceIds: ["missing-service"] },
  });
  expect(denied.status()).toBe(403);

  const restore = await page.request.post("/api/v1/admin/settings", {
    headers: { "x-csrf-token": csrf },
    data: { values: { "features.customPackage": previous } },
  });
  expect(restore.ok()).toBeTruthy();
});
