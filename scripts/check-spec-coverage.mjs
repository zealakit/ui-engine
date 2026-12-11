import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      files.push(...walk(path));
    } else {
      files.push(path);
    }
  }
  return files;
}

// Decided kernel rules: E rows (§8, D1) and every numbered rule of §3–§6.
const spec = readFileSync(join(root, "docs/specs/ui-engine-spec/ui-engine-spec.vi-VN.md"), "utf8");
const eCodes = [...spec.matchAll(/^\|\s*(E\d+)\s*\|/gm)].map((match) => match[1]);
if (eCodes.length === 0) {
  console.error("check-spec-coverage: no E* requirement codes found in ui-engine-spec.vi-VN.md");
  process.exit(1);
}
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const ruleCodes = [
  ...range(1, 6).map((n) => `§3.${n}`),
  ...range(1, 7).map((n) => `§4.${n}`),
  ...range(1, 5).map((n) => `§5.${n}`),
  ...range(1, 3).map((n) => `§6.${n}`),
  ...range(1, 6).map((n) => `§13.${n}`),
  ...range(1, 8).map((n) => `§14.${n}`),
];
const required = [...new Set([...eCodes, ...ruleCodes])];

// Process requirements are enforced by scripts/CI instead of unit tests.
const processCoverage = {
  S4: "check-package + CI publish job",
  P6: "size budgets in CI",
  P7: "datagrid benchmark (external repo)",
  Q1: "tsc + oxlint (pnpm check)",
  Q2: "api:check + check:api-changeset",
  Q3: "check:publish (publint + attw)",
  Q5: "Playwright matrix (pnpm test:e2e)",
  Q9: "changesets",
};

const codePattern = /^(?:E\d+|S\d+|P\d+|Q\d+|§\d+(?:\.\d+)*)$/;
const counts = new Map();
const testFiles = [
  ...walk(join(root, "tests")).filter((file) => file.endsWith(".test.ts")),
  ...walk(join(root, "e2e")).filter((file) => file.endsWith(".spec.ts")),
];

for (const file of testFiles) {
  const source = readFileSync(file, "utf8");
  const titles = [...source.matchAll(/\btest\(\s*(?:`([^`]+)`|"([^"]+)"|'([^']+)')/g)];
  for (const title of titles) {
    const text = title[1] ?? title[2] ?? title[3] ?? "";
    for (const bracket of text.matchAll(/\[([^\]]+)\]/g)) {
      for (const token of (bracket[1] ?? "").split(/\s+/)) {
        if (codePattern.test(token)) {
          counts.set(token, (counts.get(token) ?? 0) + 1);
        }
      }
    }
  }
}

const missing = required.filter((code) => (counts.get(code) ?? 0) === 0);
const sorted = [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));

console.log("Spec coverage:");
for (const [code, count] of sorted) {
  console.log(`  ${code.padEnd(8)} ${count} test${count === 1 ? "" : "s"}`);
}
for (const [code, how] of Object.entries(processCoverage)) {
  console.log(`  ${code.padEnd(8)} covered by ${how}`);
}

if (missing.length > 0) {
  console.error(`\nMissing tests for decided rules: ${missing.join(", ")}`);
  process.exit(1);
}
console.log("\nEvery decided rule has at least one test.");
