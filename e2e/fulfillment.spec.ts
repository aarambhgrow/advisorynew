import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { expectNoHorizontalOverflow, loginAs, viewports } from "./helpers";

function envValue(key: string) {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((row) => row.startsWith(`${key}=`));
  return (line || "").slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

test("fulfillment screens load live orders, builders, and queue views", async ({ page }) => {
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));

  await page.goto("/admin/orders");
  await expect(page.getByRole("heading", { name: "Orders" })).toBeVisible();
  await expect(page.getByText("Customer Action Required")).toBeVisible();
  await page.getByRole("link", { name: "Open" }).first().click();
  await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
  await page.getByRole("tab", { name: "Progress Timeline" }).click();
  await page.getByRole("tab", { name: "Documents" }).click();

  await page.goto("/admin/workflows");
  await expect(page.getByRole("heading", { name: "Workflows" })).toBeVisible();
  await page.getByRole("button", { name: /Stage 1/ }).first().click();
  await expect(page.getByText("Internal processing still follows sequence")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/admin/forms");
  await expect(page.getByRole("heading", { name: "Forms" })).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByRole("button", { name: "Save Draft" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish Form" })).toBeVisible();

  await page.goto("/ops/queue");
  await expect(page.getByRole("heading", { name: "Work queue" })).toBeVisible();
  await page.getByRole("button", { name: "My Assigned Work" }).click();
  await page.getByRole("radio", { name: "Kanban" }).click();
  await expect(page.getByRole("heading", { name: "IN PROGRESS" })).toBeVisible();
  await page.getByRole("radio", { name: "Table" }).click();
  await page.getByRole("button", { name: "Pending Review" }).click();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of ["/admin/orders", "/admin/workflows", "/admin/forms", "/ops/queue"]) {
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
    }
  }
});
