"use strict";

const { test, expect } = require("@playwright/test");

test("YouTube demo opens at the correct timestamp and closes cleanly", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#selectedTitle")).toContainText("Montag · Gym A");

  const demo = page.locator("#exerciseList details.demo").first();
  await expect(demo).toBeVisible();
  await demo.locator("summary").click();

  await expect(demo).toHaveAttribute("open", "");
  const frame = demo.locator("iframe.demo-frame");
  await expect(frame).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/oBs-PE34x7g?rel=0&modestbranding=1&playsinline=1&start=21&autoplay=1"
  );

  const stage = demo.locator(".demo-stage");
  const stageBox = await stage.boundingBox();
  expect(stageBox).not.toBeNull();
  expect(stageBox.y).toBeGreaterThanOrEqual(-1);
  expect(stageBox.y).toBeLessThan(page.viewportSize().height);

  await demo.locator("summary").click();
  await expect(demo).not.toHaveAttribute("open", "");
  await expect(frame).not.toHaveAttribute("src", /.+/);
});

test("Friday exercise demo opens with its own mapped timestamp", async ({ page }) => {
  await page.goto("/");
  await page.locator("#weekNav button").nth(4).click();
  await expect(page.locator("#selectedTitle")).toContainText("Freitag · Gym B");

  const demo = page.locator("#exerciseList details.demo").first();
  await demo.locator("summary").click();
  await expect(demo.locator("iframe")).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/oBs-PE34x7g?rel=0&modestbranding=1&playsinline=1&start=211&autoplay=1"
  );
});

test("mobile layout has no horizontal page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.locator(".brand")).toContainText("TRAINIFY");

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth
  }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport);
});
