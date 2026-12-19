import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";
import { expectNoHorizontalOverflow, loginAs, viewports } from "./helpers";

function envValue(key: string) {
  const raw = readFileSync(".env", "utf8");
  const line = raw.split("\n").find((row) => row.startsWith(`${key}=`));
  return (line || "").slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

const adminPaths = ["/admin", "/admin/services", "/admin/orders", "/admin/finance", "/admin/settings"];
const publicPaths = ["/", "/services", "/packages", "/cart", "/login", "/contact"];

test("admin, operations, customer, and public pages stay usable at every viewport", async ({ page }) => {
  test.setTimeout(600_000);
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(30_000);
  await loginAs(page, envValue("SUPERADMIN_EMAIL") || "admin@aarambhgrow.in", envValue("SUPERADMIN_PASSWORD"));

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of adminPaths) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expectNoHorizontalOverflow(page);
    }
    await page.goto("/admin/services", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Add service" })).toBeVisible();
    await page.goto("/ops/queue", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Work queue" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `ops queue overflow at ${viewport.width}`).toBeLessThanOrEqual(1);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin");
  await page.getByLabel("Toggle navigation").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=sidebar]")).toHaveAttribute("data-state", "collapsed");
  await page.keyboard.press("Enter");

  await page.goto("/admin/settings");
  await expect(page.getByLabel("Company name")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("tab", { name: "General" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Branding & Invoice" })).toHaveAttribute("aria-selected", "true");
  const company = page.getByLabel("Company name");
  await page.getByRole("tab", { name: "General" }).click();
  const original = await company.inputValue();
  await company.fill(`${original} QA`);
  await expect(company).toHaveValue(`${original} QA`);
  const save = page.getByRole("button", { name: "Save changes" });
  await expect(save).toBeVisible();
  await save.scrollIntoViewIfNeeded();
  await company.focus();
  for (let step = 0; step < 12; step += 1) {
    if (await save.evaluate((node) => node === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(save).toBeFocused();
  await company.fill(original);
  await expect(save).toHaveCount(0);

  await page.goto("/admin/finance");
  await page.getByRole("button", { name: "Record refund" }).click();
  await expect(page.getByRole("heading", { name: "Record this refund?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Record this refund?" })).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/admin/settings");
  await page.getByRole("tab", { name: "Pricing & Tax" }).click();
  await expect(page.getByText("Live pricing preview")).toBeVisible();
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Log out" }).click();

  await loginAs(page, "buyer.a@example.com", "CustomerPass1");
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of ["/customer", "/customer/orders", "/customer/documents", "/customer/queries"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expectNoHorizontalOverflow(page);
    }
    if (viewport.width < 768) {
      await page.goto("/customer", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
      await page.getByLabel("Toggle navigation").click();
      await expect(page.getByRole("dialog", { name: "Sidebar" })).toBeVisible();
      await expect(page.getByRole("link", { name: "My orders" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Sidebar" })).toHaveCount(0);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const csrf = (await page.context().cookies()).find((cookie) => cookie.name === "ag_csrf")?.value || "";
  const logout = await page.request.post("/api/v1/auth/logout", { headers: { "x-csrf-token": csrf } });
  expect(logout.ok()).toBeTruthy();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("link", { name: "Login" })).toBeVisible();

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const path of publicPaths) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expectNoHorizontalOverflow(page);
      if (viewport.width < 768 && path !== "/login") {
        const menu = page.getByRole("button", { name: "Menu" });
        await expect(menu).toBeVisible();
        await menu.click();
        const services = page.getByRole("navigation").getByRole("link", { name: "Services", exact: true });
        if (!(await services.isVisible().catch(() => false))) await menu.click();
        await expect(services).toBeVisible();
      }
      await expect(page.getByRole("link", { name: "Login" }).or(page.getByRole("heading", { name: "Login" })).first()).toBeVisible();
    }
  }
});
