import { expect, test } from "@playwright/test";

test("[§3.1] two engine copies share one stack, Esc closes top first", async ({ page }) => {
  await page.goto("/multi-copy.html");

  const bId = await page.evaluate(() => {
    window.__fixture.openA();
    return window.__fixture.openB();
  });
  expect(await page.evaluate(() => window.__fixture.topA())).toBe(bId);
  expect(await page.evaluate(() => window.__fixture.topB())).toBe(bId);

  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => window.__fixture.topB())).not.toBe(bId);
  expect(await page.evaluate(() => window.__fixture.topA())).not.toBe(bId);

  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__fixture.topA())).toBeNull();
  expect(await page.evaluate(() => window.__fixture.log())).toEqual([
    "b:escape-key",
    "a:escape-key",
  ]);
});

test("[§3.1] the page has one keydown and one pointerdown listener", async ({ page }) => {
  await page.goto("/multi-copy.html");
  await page.evaluate(() => {
    window.__fixture.openA();
    window.__fixture.openB();
  });

  expect(await page.evaluate(() => window.__fixture.listeners())).toEqual({
    keydown: 1,
    pointerdown: 1,
  });
});

test("[E14] mixed versions warn once in development", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning" && message.text().includes("Two engine versions")) {
      warnings.push(message.text());
    }
  });

  await page.goto("/multi-copy.html");
  await page.evaluate(() => {
    window.__fixture.openA();
    window.__fixture.openB();
  });

  await expect.poll(() => warnings.length, { timeout: 5_000 }).toBeGreaterThan(0);

  // E14 warns once per shared state (layers and ids are the first touched),
  // never twice for the same state.
  const states = warnings.map((text) => /on "(\w+)"/.exec(text)?.[1] ?? "unknown");
  expect(states).toEqual(expect.arrayContaining(["layers", "ids"]));
  expect(new Set(states).size).toBe(states.length);

  const countAfter = warnings.length;
  await page.evaluate(() => window.__fixture.openA());
  await page.waitForTimeout(200);
  expect(warnings.length).toBe(countAfter);
});

test("[§3.3] protocol v2 keeps its own stack", async ({ page }) => {
  await page.goto("/multi-copy.html");

  const v2Id = await page.evaluate(() => window.__fixture.openV2());
  expect(await page.evaluate(() => window.__fixture.topV2())).toBe(v2Id);
  expect(await page.evaluate(() => window.__fixture.topA())).toBeNull();

  const aId = await page.evaluate(() => {
    const id = window.__fixture.openA();
    return id;
  });
  expect(await page.evaluate(() => window.__fixture.topA())).toBe(aId);
  expect(await page.evaluate(() => window.__fixture.topV2())).toBe(v2Id);

  await page.evaluate(() => window.__fixture.closeV2());
  expect(await page.evaluate(() => window.__fixture.topV2())).toBeNull();
  expect(await page.evaluate(() => window.__fixture.topA())).toBe(aId);
});
