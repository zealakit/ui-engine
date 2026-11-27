import { expect, test } from "@playwright/test";

test("[E43] [E44] [E27] virtualized active-descendant renders and scrolls without stealing DOM focus", async ({
  page,
}) => {
  await page.goto("/active-descendant.html");
  await page.waitForFunction(
    () => (window as unknown as { __activeDescendant?: unknown }).__activeDescendant !== undefined,
  );

  const combo = page.locator("#combo");
  await combo.focus();

  await page.keyboard.press("ArrowDown");
  await expect(combo).toHaveAttribute("aria-activedescendant", "row-0");
  await expect(combo).toBeFocused();

  // Jump to End (row-49, initially unrendered) — ensureRendered mounts it and scrolls it into view.
  await page.keyboard.press("End");
  await expect(combo).toHaveAttribute("aria-activedescendant", "row-49");
  await page.waitForFunction(() =>
    (
      window as unknown as { __activeDescendant: { isRendered(i: number): boolean } }
    ).__activeDescendant.isRendered(49),
  );
  await expect(combo).toBeFocused();

  const scrollTop = await page.locator("#listbox").evaluate((el) => el.scrollTop);
  expect(scrollTop).toBeGreaterThan(1000);
});
