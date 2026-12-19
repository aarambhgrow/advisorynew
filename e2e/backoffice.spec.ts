import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { expectNoHorizontalOverflow, loginAs, viewports } from "./helpers";

function envValue(key: string) {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((row) => row.startsWith(`${key}=`));
  return (line || "").slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

test("backoffice finance, reports, notifications, media, and CMS load", async ({ page }) => {
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));

  await page.goto("/admin/finance");
  await expect(page.getByRole("heading", { name: "Finance" })).toBeVisible();
  await expect(page.getByText("Service revenue")).toBeVisible();
  await expect(page.getByLabel("From date")).not.toHaveValue("");
  await page.getByRole("button", { name: "Record refund" }).click();
  await expect(page.getByRole("heading", { name: "Record this refund?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: "Sales over time" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Export Excel" })).toBeVisible();

  await page.goto("/admin/notifications");
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await page.locator("button").filter({ hasText: "·" }).first().click();
  await expect(page.getByRole("button", { name: "Save template" })).toBeVisible();
  const enabled = page.getByRole("switch");
  if (await enabled.isChecked()) {
    await enabled.click();
    await page.getByRole("button", { name: "Save template" }).click();
    await expect(page.getByText("Template saved")).toBeVisible();
    await enabled.click();
    await page.getByRole("button", { name: "Save template" }).click();
  }

  await page.goto("/admin/media");
  await expect(page.getByRole("heading", { name: "Media library" })).toBeVisible();
  await page.getByRole("radio", { name: "List" }).click();
  await page.getByRole("radio", { name: "Grid" }).click();

  await page.goto("/admin/cms");
  await expect(page.getByRole("heading", { name: "CMS" })).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByRole("button", { name: "Save page" })).toBeVisible();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of ["/admin/finance", "/admin/reports", "/admin/notifications", "/admin/media", "/admin/cms"]) {
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
    }
  }
});
