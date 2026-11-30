import { expect, test } from "@playwright/test";

test("[E48] modal background blocks background clicks/focus while preserving live region and restores on cleanup", async ({
  page,
}) => {
  await page.goto("/modal-background.html");
  await page.waitForFunction(
    () => (window as unknown as { __modalBg?: unknown }).__modalBg !== undefined,
  );

  const bg = page.locator("#bg");
  const bgBtn = page.locator("#bg-btn");
  const live = page.locator("#live");

  await expect(bg).toHaveAttribute("inert", "");
  await expect(bg).toHaveAttribute("aria-hidden", "true");
  await expect(live).not.toHaveAttribute("inert", "");

  // Force-clicking an inert button must not fire its click listener.
  await bgBtn.click({ force: true });
  expect(
    await page.evaluate(() =>
      (window as unknown as { __modalBg: { bgClicks(): number } }).__modalBg.bgClicks(),
    ),
  ).toBe(0);

  await page.locator("#close-btn").click();
  await expect(bg).not.toHaveAttribute("inert", "");
  await expect(bg).not.toHaveAttribute("aria-hidden", "true");

  await bgBtn.click();
  expect(
    await page.evaluate(() =>
      (window as unknown as { __modalBg: { bgClicks(): number } }).__modalBg.bgClicks(),
    ),
  ).toBe(1);
});
