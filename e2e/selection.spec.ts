import { expect, test } from "@playwright/test";

test("[§5.2] focus returns to a contenteditable editor and the selection is measured", async ({
  page,
  browserName,
}) => {
  await page.goto("/selection.html");
  await page.evaluate(() => window.__selection.selectBeta());
  const before = await page.evaluate(() => window.__selection.snapshot());
  expect(before.text, "[§5.2] the fixture selects Beta").toBe("Beta");

  await page.evaluate(() => window.__selection.open());
  await expect(page.locator("#dialog")).toBeVisible();
  await page.click("#close");

  const after = await page.evaluate(() => window.__selection.snapshot());
  const kept =
    after.text === before.text && after.start === before.start && after.end === before.end;
  test.info().annotations.push({
    type: "selection",
    description: `${browserName}: focus ${after.active ? "returned" : "lost"}, selection ${kept ? "kept" : "lost"}`,
  });

  // The measurement is the point: a lost selection is recorded, never failed.
  // Focus returning is the contract (§5.2), so that one is asserted.
  expect(after.active, "[§5.2] focus returns to the editor").toBe(true);
});
