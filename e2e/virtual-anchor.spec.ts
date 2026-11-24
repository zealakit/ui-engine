import { expect, test } from "@playwright/test";

test("[§7] a virtual reference with contextElement follows a scrolled container", async ({
  page,
}) => {
  await page.goto("/virtual-anchor.html");
  await expect(page.locator("#floating")).toBeVisible();

  const before = await page.locator("#floating").boundingBox();
  await page.evaluate(() => {
    document.getElementById("scroller")?.scrollBy(0, 120);
  });
  // autoUpdate coalesces into one frame; give it a frame plus margin.
  await page.waitForTimeout(120);
  const after = await page.locator("#floating").boundingBox();
  const caret = await page.evaluate(() => {
    const editor = document.getElementById("editor");
    const rect = editor?.getBoundingClientRect();
    return { y: (rect?.top ?? 0) + 60 };
  });

  expect(before).not.toBeNull();
  expect(after).not.toBeNull();
  expect(after!.y).toBeLessThan(before!.y);
  // The panel sits one offset below the caret, within a pixel.
  expect(Math.abs(after!.y - (caret.y + 24))).toBeLessThanOrEqual(1);
});
