import { expect, test } from "@playwright/test";

const viewports = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];

test("login renders with brand tokens and no horizontal overflow", async ({ page }) => {
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
    const tokens = await page.evaluate(() => {
      const styles = getComputedStyle(document.documentElement);
      return {
        primary: styles.getPropertyValue("--primary").trim().toLowerCase(),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        font: getComputedStyle(document.body).fontFamily,
      };
    });
    expect(tokens.primary).toBe("#062f65");
    expect(tokens.overflow).toBeLessThanOrEqual(1);
    expect(tokens.font.toLowerCase()).toContain("inter");
  }
});
