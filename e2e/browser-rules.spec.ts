import { expect, test } from "@playwright/test";

const SECOND_ORIGIN = "http://127.0.0.1:4174";

test("[§5.4] real Tab wraps inside the focus trap", async ({ page, browserName }) => {
  await page.goto("/focus.html");
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toBeVisible();

  const activeInDialog = async (): Promise<boolean> =>
    page.evaluate(() => {
      const dialog = document.getElementById("dialog");
      const active = document.activeElement;
      return Boolean(dialog && active && dialog.contains(active));
    });

  let tabs = 0;
  if (browserName === "webkit") {
    // Some WebKit builds (macOS default) do not move Tab focus to buttons at
    // all; detect that and skip instead of asserting a false negative.
    await page.keyboard.press("Tab");
    const tag = await page.evaluate(() => document.activeElement?.tagName ?? "");
    test.skip(
      tag === "BODY",
      "[§5.4] this WebKit build's Tab preference skips buttons; nothing to assert",
    );
    tabs = 1;
    expect(await activeInDialog(), "Tab 1 keeps focus in the dialog").toBe(true);
  }

  for (let index = tabs; index < 6; index += 1) {
    await page.keyboard.press("Tab");
    expect(await activeInDialog(), `Tab ${index + 1} keeps focus in the dialog`).toBe(true);
    const id = await page.evaluate(() => document.activeElement?.id ?? "");
    expect(id).not.toBe("middle-hidden");
  }

  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press("Shift+Tab");
    expect(await activeInDialog(), `Shift+Tab ${index + 1} keeps focus in the dialog`).toBe(true);
    const id = await page.evaluate(() => document.activeElement?.id ?? "");
    expect(id).not.toBe("middle-hidden");
  }

  void browserName;
});

test("[§5.2] Escape closes the dialog and focus returns to the trigger", async ({ page }) => {
  await page.goto("/focus.html");
  await page.click("#trigger");
  await expect(page.locator("#dialog")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).toBeHidden();
  expect(await page.evaluate(() => document.activeElement?.id ?? "")).toBe("trigger");
});

test("[§5.5] modality switches from keyboard to pointer", async ({ page }) => {
  await page.goto("/focus.html");
  await page.click("#trigger");

  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => window.__fixture.getModality())).toBe("keyboard");

  await page.mouse.click(120, 60);
  expect(await page.evaluate(() => window.__fixture.getModality())).toBe("pointer");
});

test("[E2] composition Escape does not dismiss", async ({ page, browserName }) => {
  const title = browserName === "chromium" ? "" : ` (synthetic on ${browserName})`;
  test.info().annotations.push({ type: "ime", description: title || "chromium CDP" });

  await page.goto("/ime.html");
  await page.click("#trigger");
  await expect(page.locator("#panel")).toBeVisible();

  const isOpen = async (): Promise<boolean> => page.evaluate(() => window.__fixture.isOpen());

  if (browserName === "chromium") {
    const client = await page.context().newCDPSession(page);
    await client.send("Input.imeSetComposition", {
      text: "a",
      selectionStart: 1,
      selectionEnd: 1,
    });
    await page.keyboard.press("Escape");
    expect(await isOpen(), "Escape during composition keeps the layer").toBe(true);

    await client.send("Input.insertText", { text: "a" });
    await page.keyboard.press("Escape");
    expect(await isOpen(), "Escape after commit dismisses").toBe(false);
    return;
  }

  // Firefox and WebKit cannot drive IME through Playwright; dispatch the closest
  // approximation. Full IME coverage stays in the manual checklist (plan 12).
  await page.evaluate(() => {
    const input = document.getElementById("input");
    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, "isComposing", { configurable: true, value: true });
    input?.dispatchEvent(event);
  });
  expect(await isOpen(), "synthetic composing Escape keeps the layer").toBe(true);

  await page.keyboard.press("Escape");
  expect(await isOpen(), "real Escape dismisses").toBe(false);
});

test("[E7] a scrollbar click does not dismiss, empty page does", async ({ page }) => {
  await page.goto("/scrollbar.html");
  await page.click("#trigger");
  await expect(page.locator("#panel")).toBeVisible();

  const scrollbar = await page.evaluate(
    () => window.innerWidth - document.documentElement.clientWidth,
  );
  test.skip(scrollbar === 0, "[E7] overlay scrollbars leave no gutter to click");

  await page.mouse.click((await page.evaluate(() => window.innerWidth)) - 2, 150);
  await expect(page.locator("#panel")).toBeVisible();

  await page.mouse.click(400, 400);
  await expect(page.locator("#panel")).toBeHidden();
});

test("[E8] focusing a cross-origin iframe dismisses when focusOutside is true", async ({
  page,
}) => {
  await page.goto("/iframe.html");
  await page.evaluate(() => window.__fixture.open(true));
  await expect(page.locator("#panel")).toBeVisible();

  await page.frameLocator("#frame").locator("#child-button").click();
  await expect(page.locator("#panel")).toBeHidden();
  expect(await page.evaluate(() => window.__fixture.lastReason()), "dismiss reason").toBe(
    "focus-outside",
  );
});

test("[E8] focusOutside false keeps the layer open", async ({ page }) => {
  await page.goto("/iframe.html");
  await page.evaluate(() => window.__fixture.open(false));
  await expect(page.locator("#panel")).toBeVisible();

  await page.frameLocator("#frame").locator("#child-button").click();
  await page.waitForTimeout(200);
  await expect(page.locator("#panel")).toBeVisible();
});

test("[S2] CSP allows the engine with zero violations", async ({ page }) => {
  const pages = ["/focus.html", "/ime.html", "/scrollbar.html", "/iframe.html", "/csp.html"];

  for (const path of pages) {
    await page.goto(path);
    if (path === "/focus.html") {
      await page.click("#trigger");
      await page.keyboard.press("Escape");
    } else if (path === "/ime.html") {
      await page.click("#trigger");
      await page.keyboard.press("Escape");
    } else if (path === "/scrollbar.html") {
      await page.click("#trigger");
      await page.mouse.click(400, 400);
    } else if (path === "/iframe.html") {
      await page.evaluate(() => window.__fixture.open(false));
      await page.evaluate(() => window.__fixture.close());
    } else {
      await page.evaluate(() => window.__fixture.run());
    }

    const violations = await page.evaluate(() => window.__violations);
    expect(violations, `${path} CSP violations`).toEqual([]);
  }

  // The cross-origin child is a second origin sharing the same CSP.
  await page.goto(`${SECOND_ORIGIN}/iframe-child.html`);
  expect(await page.evaluate(() => window.__violations)).toEqual([]);
});
