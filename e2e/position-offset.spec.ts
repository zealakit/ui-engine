import { expect, test } from "@playwright/test";

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- augmenting Window needs an interface
  interface Window {
    __offset: {
      names: string[];
      measure(name: string, strategy: "absolute" | "fixed"): { dx: number; dy: number };
    };
  }
}

const NAMES = [
  "static body with a margin",
  "static body with margin and padding",
  "centred static body",
  "static body, scrolled",
  "positioned body",
  "positioned body, scrolled",
  "positioned html",
  "transformed body",
  "positioned ancestor",
  "positioned ancestor, scrolled page",
  "right-to-left document",
  "static table cell",
];

for (const strategy of ["absolute", "fixed"] as const) {
  for (const name of NAMES) {
    test(`[§7] ${strategy} places the panel at its reference: ${name}`, async ({ page }) => {
      await page.goto("/offset.html");
      await page.waitForFunction(() => window.__offset !== undefined);
      const { dx, dy } = await page.evaluate(
        ([layout, mode]) => window.__offset.measure(layout, mode),
        [name, strategy] as const,
      );
      expect(Math.abs(dx), `dx ${dx}`).toBeLessThan(1.5);
      expect(Math.abs(dy), `dy ${dy}`).toBeLessThan(1.5);
    });
  }
}
