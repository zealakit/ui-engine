import { expect, test } from "@playwright/test";

/**
 * Positioning edges from 00-E1 Step 6.
 *
 * `[AUD-POS-1]`: a virtual reference whose context element lives in a
 * same-origin iframe must follow that iframe's scroll, which only works when
 * `autoUpdate` listens on the anchor's own window.
 *
 * `[AUD-POS-3]`: an anchor inside `transform: scale()` or CSS `zoom` must match
 * `@floating-ui/dom`'s coordinates. The numbers are attached as an annotation so
 * a browser difference is recorded instead of silently tolerated.
 */
test("[AUD-POS-1] autoUpdate follows a virtual anchor inside a same-origin iframe", async ({
  page,
  browserName,
}) => {
  await page.goto("/virtual-iframe.html");
  await page.evaluate(() => window.__start());

  await expect
    .poll(() => page.evaluate(() => window.__positions.length), { timeout: 5000 })
    .toBeGreaterThan(0);

  const before = await page.evaluate(() => window.__positions.at(-1));
  expect(typeof before).toBe("number");

  // Scroll inside the iframe: only a listener on the iframe's window sees this.
  await page.evaluate(() => window.__scrollInner(120));

  await expect
    .poll(() => page.evaluate(() => window.__positions.at(-1)), { timeout: 5000 })
    .not.toBe(before);

  const after = await page.evaluate(() => window.__positions.at(-1));
  test.info().annotations.push({
    type: "AUD-POS-1",
    description: `${browserName}: y ${before} -> ${after} after the iframe scrolled 120px`,
  });
  expect(after).toBeLessThan(before);
});

test("[AUD-POS-3] transform scale and CSS zoom match @floating-ui/dom", async ({ page }) => {
  await page.goto("/zoom-parity.html");

  await expect
    .poll(() => page.evaluate(() => window.__parityRows?.length ?? 0), { timeout: 5000 })
    .toBe(3);

  const rows = await page.evaluate(() => window.__parityRows);

  for (const row of rows) {
    expect(
      Math.abs(row.engine.x - row.oracle.x),
      `${row.kind}: x engine ${row.engine.x} oracle ${row.oracle.x}`,
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(row.engine.y - row.oracle.y),
      `${row.kind}: y engine ${row.engine.y} oracle ${row.oracle.y}`,
    ).toBeLessThanOrEqual(1);
  }

  test.info().annotations.push({
    type: "AUD-POS-3",
    description: JSON.stringify(rows),
  });
});
