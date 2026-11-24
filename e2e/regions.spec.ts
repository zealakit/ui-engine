import { expect, test } from "@playwright/test";

test("[§14.3] F6 and Shift+F6 cycle regions in document order", async ({ page }) => {
  await page.goto("/regions.html");

  await page.keyboard.press("F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("one-button");

  // Region two's first tabbable element is the nested region itself.
  await page.keyboard.press("F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("nested");

  await page.keyboard.press("F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("three");

  await page.keyboard.press("F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("one-button");

  await page.keyboard.press("Shift+F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("three");
});

test("[§14.5] an open modal limits F6 to its own regions", async ({ page }) => {
  await page.goto("/regions.html");
  await page.click("#open");
  await expect(page.locator("#dialog")).toBeVisible();

  // The focus scope already put focus on the dialog's first region.
  expect(await page.evaluate(() => window.__regions.active())).toBe("dialog-button");
  await page.keyboard.press("F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("close");
  await page.keyboard.press("F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("dialog-button");

  await page.click("#close");
  await page.keyboard.press("F6");
  expect(await page.evaluate(() => window.__regions.active())).toBe("one-button");
});

test("[E20] F6 inside a cross-origin iframe never reaches the parent page", async ({ page }) => {
  await page.goto("/regions.html");
  const frame = page.frameLocator("#frame");
  await frame.locator("#child-region").click();
  await page.keyboard.press("F6");
  await page.keyboard.press("Shift+F6");

  // The parent's cycle must not have moved. Browsers handle F6 themselves
  // (Firefox moves between panes), so only the region result is asserted.
  const active = await page.evaluate(() => window.__regions.active());
  for (const regionId of ["one-button", "nested", "nested-input", "three"]) {
    expect(active).not.toBe(regionId);
  }
});
