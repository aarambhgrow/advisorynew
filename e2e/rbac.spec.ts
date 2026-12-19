import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { loginAs } from "./helpers";

function envValue(key: string) {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((row) => row.startsWith(`${key}=`));
  return (line || "").slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

test("Super Admin, limited staff, and a customer only see permitted navigation and costs", async ({ page }) => {
  test.setTimeout(180_000);

  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeVisible();
  await page.goto("/admin/services");
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "B2B cost" })).toBeVisible();
  const adminFinance = await page.request.get("/api/v1/admin/finance");
  expect(adminFinance.status()).toBe(200);
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await loginAs(page, "scope.sales@example.com", "StaffPass1!");
  await page.goto("/admin");
  await expect(page.getByRole("link", { name: "Services", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Finance", exact: true })).toHaveCount(0);
  await page.goto("/admin/services");
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "B2B cost" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add service" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Import" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await page.goto("/admin/packages");
  await expect(page.getByRole("heading", { name: "Packages" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add package" })).toHaveCount(0);
  const salesServices = await page.request.get("/api/v1/admin/services");
  expect(salesServices.status()).toBe(200);
  const salesBody = await salesServices.json() as { services?: { costPaise?: number }[] };
  expect(salesBody.services?.some((service) => service.costPaise != null)).toBe(false);
  expect((await page.request.get("/api/v1/admin/finance")).status()).toBe(403);
  expect((await page.request.get("/api/v1/admin/settings")).status()).toBe(403);
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await loginAs(page, "buyer.a@example.com", "CustomerPass1");
  await page.goto("/customer");
  await expect(page.getByRole("link", { name: "My orders", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Services", exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/v1/admin/services")).status()).toBe(403);
  expect((await page.request.get("/api/v1/admin/finance")).status()).toBe(403);
  const orders = await page.request.get("/api/v1/customer/orders");
  expect(orders.status()).toBe(200);
  const orderBody = await orders.json() as { orders?: { id: string }[] };
  const orderId = orderBody.orders?.[0]?.id;
  if (orderId) {
    const detail = await page.request.get(`/api/v1/customer/orders/${orderId}`);
    const payload = JSON.stringify(await detail.json());
    expect(payload.includes("costPaise")).toBe(false);
    expect(payload.includes("passwordHash")).toBe(false);
    expect(payload.includes("localPath")).toBe(false);
    expect(payload.includes("r2Key")).toBe(false);
  }
});
