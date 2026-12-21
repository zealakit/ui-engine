import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const mode = process.argv[2] ?? "check";

const entries = [
  { name: "ui-engine", dts: "dist/index.d.ts", dir: "api/root" },
  { name: "ui-engine-pointer", dts: "dist/pointer/index.d.ts", dir: "api/pointer" },
  { name: "ui-engine-keyboard", dts: "dist/keyboard/index.d.ts", dir: "api/keyboard" },
  { name: "ui-engine-position", dts: "dist/position/index.d.ts", dir: "api/position" },
  { name: "ui-engine-presence", dts: "dist/presence/index.d.ts", dir: "api/presence" },
  { name: "ui-engine-floating", dts: "dist/floating/index.d.ts", dir: "api/floating" },
  { name: "ui-engine-drag", dts: "dist/drag/index.d.ts", dir: "api/drag" },
  { name: "ui-engine-clipboard", dts: "dist/clipboard/index.d.ts", dir: "api/clipboard" },
];

const temp = join(root, "temp");
const etc = join(root, "etc");
const docs = join(root, "docs/api");

function writeConfig(entry) {
  const configDir = join(temp, "config");
  mkdirSync(configDir, { recursive: true });
  const configPath = join(configDir, `${entry.name}.json`);
  const config = {
    $schema:
      "https://developer.microsoft.com/json-schemas/api-extractor/v7/api-extractor.schema.json",
    projectFolder: root,
    mainEntryPointFilePath: join(root, entry.dts),
    compiler: { tsconfigFilePath: join(root, "tsconfig.json") },
    apiReport: {
      enabled: true,
      reportFileName: `${entry.name}.api.md`,
      reportFolder: etc,
      reportTempFolder: join(temp, "reports"),
    },
    docModel: {
      enabled: true,
      apiJsonFilePath: join(temp, "api", entry.dir, `${entry.name}.api.json`),
    },
    dtsRollup: { enabled: false },
    tsdocMetadata: { enabled: false },
    messages: {
      extractorMessageReporting: {
        "ae-undocumented": { logLevel: "error" },
        "ae-forgotten-export": { logLevel: "error" },
        // Release tags are a changesets/versioning concern here, not TSDoc.
        "ae-missing-release-tag": { logLevel: "none" },
        // D36: the /internal entry is @internal on purpose.
        "ae-internal-missing-underscore": { logLevel: entry.internal ? "none" : "error" },
      },
      tsdocMessageReporting: {
        // Prose braces and `@param name` without a hyphen are style, not gaps.
        "tsdoc-param-tag-missing-hyphen": { logLevel: "none" },
        "tsdoc-escape-greater-than": { logLevel: "none" },
        "tsdoc-escape-right-brace": { logLevel: "none" },
        "tsdoc-malformed-inline-tag": { logLevel: "none" },
      },
    },
  };
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  return configPath;
}

function apiExtractorBin() {
  return join(root, "node_modules/@microsoft/api-extractor/bin/api-extractor");
}

function runExtractor(entry, local) {
  const args = [apiExtractorBin(), "run", "--config", writeConfig(entry)];
  if (local) {
    args.push("--local");
  }
  execFileSync(process.execPath, args, { cwd: root, stdio: "inherit" });
}

function runDocumenter(input, output) {
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  execFileSync(
    process.execPath,
    [
      join(root, "node_modules/@microsoft/api-documenter/bin/api-documenter"),
      "markdown",
      "--input",
      input,
      "--output",
      output,
    ],
    { cwd: root, stdio: "inherit" },
  );
}

function readTree(dir) {
  const files = new Map();
  const walk = (current) => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) {
        walk(path);
      } else {
        files.set(relative(dir, path), readFileSync(path, "utf8"));
      }
    }
  };
  walk(dir);
  return files;
}

if (mode === "update" || mode === "check") {
  mkdirSync(etc, { recursive: true });
  for (const entry of entries) {
    runExtractor(entry, mode === "update");
  }
  const warningHits = [];
  for (const entry of entries) {
    const reportPath = join(etc, `${entry.name}.api.md`);
    const lines = readFileSync(reportPath, "utf8").split("\n");
    lines.forEach((line, index) => {
      if (line.trimStart().startsWith("// Warning:")) {
        warningHits.push(`${entry.name}.api.md:${index + 1}: ${line.trim()}`);
      }
    });
  }
  if (warningHits.length > 0) {
    console.error("API Extractor warnings found in etc/*.api.md (must be zero):");
    for (const hit of warningHits) {
      console.error(`  ${hit}`);
    }
    process.exit(1);
  }
} else if (mode === "docs" || mode === "docs-check") {
  const documented = entries.filter((entry) => entry.docs !== false);
  for (const entry of documented) {
    runExtractor(entry, true);
  }
  const allDifferent = [];
  for (const entry of documented) {
    const output =
      mode === "docs"
        ? join(docs, entry.dir.replace(/^api\/?/, ""))
        : join(temp, "docs-check", entry.dir.replace(/^api\/?/, ""));
    runDocumenter(join(temp, "api", entry.dir), output);
    if (mode === "docs-check") {
      const expected = readTree(output === docs ? docs : join(root, "docs", entry.dir));
      const actual = readTree(output);
      if (process.env.API_DEBUG) {
        console.error(
          entry.name,
          "expected",
          expected.size,
          "actual",
          actual.size,
          expected.keys().next().value,
          actual.keys().next().value,
        );
      }
      const names = new Set([...expected.keys(), ...actual.keys()]);
      for (const name of names) {
        if (expected.get(name) !== actual.get(name)) {
          allDifferent.push(join(entry.dir, name));
        }
      }
    }
  }
  if (mode === "docs-check") {
    if (allDifferent.length > 0) {
      console.error(`docs/api is stale; run pnpm api:docs. Files: ${allDifferent.join(", ")}`);
      process.exit(1);
    }
    console.log("api docs are up to date.");
  }
} else {
  console.error(`Unknown api mode: ${mode}`);
  process.exit(2);
}
