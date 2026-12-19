import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { expectNoHorizontalOverflow, loginAs, viewports } from "./helpers";

function envValue(key: string) {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((row) => row.startsWith(`${key}=`));
  return (line || "").slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

test("core admin screens stay usable and hide restricted cost", async ({ page }) => {
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));

  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("tab", { name: "Payment Gateway" }).click();
  await expect(page.getByRole("button", { name: "Test connection" })).toBeVisible();
  await expect(page.getByLabel("Key secret")).toHaveValue("");
  await expect(page.getByLabel("Key secret")).toHaveAttribute("type", "password");
  await page.getByRole("tab", { name: "General" }).click();
  const company = page.getByLabel("Company name");
  const original = await company.inputValue();
  await company.fill(`${original} `);
  await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
  await company.fill(original);
  await page.getByRole("tab", { name: "Pricing & Tax" }).click();
  await expect(page.getByText("Live pricing preview")).toBeVisible();

  await page.goto("/admin/services");
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();
  await page.getByPlaceholder("Search services").fill("GST");
  await expect(page.getByRole("columnheader", { name: "B2B cost" })).toBeVisible();
  const firstEdit = page.getByRole("button", { name: "Edit" }).first();
  await firstEdit.click();
  await expect(page.getByRole("heading", { name: "Edit service" })).toBeVisible();
  await page.getByRole("button", { name: "Save service" }).click();
  await expect(page.getByText("Service saved")).toBeVisible();

  await page.goto("/admin/packages");
  await expect(page.getByRole("heading", { name: "Packages" })).toBeVisible();
  await page.getByRole("link", { name: "Open builder" }).first().click();
  await expect(page.getByText("Sale total").or(page.getByText("Professional charges")).first()).toBeVisible();

  await page.goto("/admin/customers");
  await expect(page.getByRole("heading", { name: "Customers" })).toBeVisible();
  await page.getByRole("link", { name: "Open" }).first().click();
  await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
  await page.getByRole("tab", { name: "Businesses" }).click();
  await page.getByRole("tab", { name: "Orders" }).click();

  await page.goto("/admin/roles");
  await expect(page.getByRole("heading", { name: "Roles and permissions" })).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByRole("button", { name: "Save role" })).toBeVisible();
  await page.getByRole("button", { name: "Save role" }).click();
  await expect(page.getByText("Role saved")).toBeVisible();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of ["/admin/settings", "/admin/services", "/admin/packages", "/admin/customers", "/admin/roles", "/admin/employees", "/admin/coupons", "/admin/audit"]) {
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
    }
  }

  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await loginAs(page, "scope.sales@example.com", "StaffPass1!");
  await page.goto("/admin/services");
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "B2B cost" })).toHaveCount(0);
  await page.goto("/admin/packages");
  await expect(page.getByRole("columnheader", { name: "B2B cost" })).toHaveCount(0);
});
