import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const isOpen = (page: Page): Promise<boolean> => page.evaluate(() => window.__fixture.isOpen());

/** Dispatch a synthetic composing keydown; only Chromium can drive a real IME. */
async function syntheticComposition(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = document.getElementById("input");
    const compose = new KeyboardEvent("keydown", {
      key: "b",
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(compose, "isComposing", { configurable: true, value: true });
    target?.dispatchEvent(compose);

    const legacy = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(legacy, "keyCode", { configurable: true, value: 229 });
    target?.dispatchEvent(legacy);
  });
}

test("[E2] Chromium IME: composing keys never dismiss or move the typeahead", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "[E2] only Chromium can drive a real IME through CDP");
  await page.goto("/ime.html");
  await page.click("#trigger");
  await expect(page.locator("#panel")).toBeVisible();

  const client = await page.context().newCDPSession(page);
  await client.send("Input.imeSetComposition", { text: "a", selectionStart: 1, selectionEnd: 1 });
  await page.keyboard.press("Escape");
  expect(await isOpen(page), "[E2] Escape during composition keeps the layer").toBe(true);

  await page.evaluate(() => {
    const target = document.getElementById("input");
    const keydown = new KeyboardEvent("keydown", {
      key: "b",
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(keydown, "isComposing", { configurable: true, value: true });
    target?.dispatchEvent(keydown);
  });
  expect(
    await page.evaluate(() => window.__fixture.matches()),
    "[E2] typeahead ignores a composing key",
  ).toBe(0);
  expect(await page.evaluate(() => window.__fixture.activeIndex())).toBe(-1);

  await client.send("Input.insertText", { text: "a" });
  await page.keyboard.press("Escape");
  expect(await isOpen(page), "[E2] Escape after the commit dismisses").toBe(false);
});

test("[E2] (synthetic) isComposing and keyCode 229 are ignored by Escape and typeahead", async ({
  page,
  browserName,
}) => {
  test.info().annotations.push({
    type: "ime",
    description: `[E2] synthetic keydown on ${browserName}: no Playwright IME driver`,
  });
  await page.goto("/ime.html");
  await page.click("#trigger");
  await expect(page.locator("#panel")).toBeVisible();

  await syntheticComposition(page);
  expect(await isOpen(page), "[E2] composing Escape keeps the layer").toBe(true);
  expect(await page.evaluate(() => window.__fixture.matches()), "[E2] typeahead stays put").toBe(0);

  await page.keyboard.press("Escape");
  expect(await isOpen(page), "[E2] a real Escape still dismisses").toBe(false);
});

test("[E2] typeahead matches after composition ends", async ({ page }) => {
  await page.goto("/ime.html");
  await page.click("#trigger");
  await expect(page.locator("#panel")).toBeVisible();

  await page.keyboard.press("b");
  expect(
    await page.evaluate(() => window.__fixture.activeIndex()),
    "[E2] a committed key moves the typeahead",
  ).toBe(1);
});
