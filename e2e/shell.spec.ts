import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, loginAs, viewports } from "./helpers";

test("limited staff shell hides settings and supports collapse, drawer, and logout", async ({ page }) => {
  await loginAs(page, "scope.sales@example.com", "StaffPass1!");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Customers", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin dashboard" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    if (viewport.width < 768) {
      await page.getByLabel("Toggle navigation").click();
      await expect(page.getByRole("link", { name: "Customers" })).toBeVisible();
      await page.getByRole("link", { name: "Customers" }).click();
      await expect(page.getByRole("heading", { name: "Customers" })).toBeVisible();
    } else {
      await page.getByLabel("Toggle navigation").click();
      await expect(page.locator("[data-slot=sidebar]")).toHaveAttribute("data-state", "collapsed");
      await page.getByLabel("Toggle navigation").click();
      await page.getByRole("link", { name: "Customers", exact: true }).click();
      await expect(page.getByRole("link", { name: "Customers", exact: true })).toHaveAttribute("aria-current", "page");
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ops");
  await expect(page.getByRole("heading", { name: "Operations dashboard" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
});
