#!/usr/bin/env node
/**
 * Source-boundary checks that a linter cannot express.
 *
 * Scans `src/` using `oxc-parser` (zero dependency on the TypeScript JS AST API) for:
 * - S1: `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`,
 *   `srcdoc`, `createContextualFragment`, `new DOMParser`
 * - S2: injected `<style>` elements, `style` attributes and `cssText`
 * - NFR-5: `window` / `document` references reached at import time
 * - NFR-1: bare (package) imports
 * - §2.3: imports that reach into a sibling public subpath
 * - D36: public subpaths re-exporting `@internal`-tagged symbols from `src/internal/`
 *
 * Failures print as `file:line [code] message` and exit non-zero.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "oxc-parser";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const srcDir = process.env.CHECK_SOURCE_SRC
  ? path.resolve(process.env.CHECK_SOURCE_SRC)
  : path.join(rootDir, "src");

const failures = [];

/** @param {string} file @param {number} line @param {string} code @param {string} message */
function fail(file, line, code, message) {
  failures.push(`${path.relative(rootDir, file)}:${line} [${code}] ${message}`);
}

/** @param {string} directory @returns {string[]} */
function collectSourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(entryPath));
    } else if (entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
      files.push(entryPath);
    }
  }
  return files;
}

/** @param {string} source @returns {(offset: number) => number} */
function createLineLookup(source) {
  /** @type {number[]} */
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) {
      lineStarts.push(i + 1);
    }
  }
  return (offset) => {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (lineStarts[mid] <= offset) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return high + 1;
  };
}

/**
 * Generic ESTree walker that passes `(node, parent, key)` to the visitor.
 * Returning `false` skips recursing into that node's children.
 *
 * @param {any} node
 * @param {(node: any, parent: any, key: string | null) => boolean | void} enter
 * @param {any} [parent]
 * @param {string | null} [key]
 */
function walk(node, enter, parent = null, key = null) {
  if (!node || typeof node !== "object" || typeof node.type !== "string") {
    return;
  }
  if (enter(node, parent, key) === false) {
    return;
  }
  for (const prop of Object.keys(node)) {
    if (prop === "type" || prop === "start" || prop === "end") continue;
    const value = node[prop];
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item === "object" && typeof item.type === "string") {
          walk(item, enter, node, prop);
        }
      }
    } else if (value && typeof value === "object" && typeof value.type === "string") {
      walk(value, enter, node, prop);
    }
  }
}

const bannedPatterns = [
  {
    code: "S1",
    pattern: /\.innerHTML\b/,
    message: "innerHTML is banned; build nodes and set textContent instead (S1).",
  },
  {
    code: "S1",
    pattern: /\.outerHTML\b/,
    message: "outerHTML is banned; build nodes and set textContent instead (S1).",
  },
  {
    code: "S1",
    pattern: /\.insertAdjacentHTML\s*\(/,
    message: "insertAdjacentHTML is banned; build nodes instead (S1).",
  },
  {
    code: "S2",
    pattern: /\bcreateElement\s*\(\s*(["'])style\1\s*\)/,
    message: "Injecting a <style> element is banned; styling belongs to the consumer (S2).",
  },
  {
    code: "S2",
    pattern: /\.setAttribute\s*\(\s*(["'])style\1/,
    message: 'setAttribute("style") is banned; styling belongs to the consumer (S2).',
  },
];

/** @param {string} file @param {string} source */
function checkBannedPatterns(file, source) {
  const lines = source.split("\n");
  for (const [index, line] of lines.entries()) {
    for (const { code, pattern, message } of bannedPatterns) {
      if (pattern.test(line)) {
        fail(file, index + 1, code, message);
      }
    }
  }
}

/** @param {string} file @param {any} program @param {(offset: number) => number} lineAt */
function checkBannedAst(file, program, lineAt) {
  const report = (node, code, message) => {
    fail(file, lineAt(node.start), code, message);
  };

  walk(program, (node, parent) => {
    if (
      node.type === "CallExpression" &&
      node.callee?.type === "MemberExpression" &&
      !node.callee.computed &&
      node.callee.property?.type === "Identifier"
    ) {
      const method = node.callee.property.name;
      if (
        method === "write" &&
        node.callee.object?.type === "Identifier" &&
        node.callee.object.name === "document"
      ) {
        report(node, "S1", "document.write is banned; build nodes and append them (S1).");
      }
      if (method === "createContextualFragment") {
        report(node, "S1", "createContextualFragment is an HTML sink; build nodes instead (S1).");
      }
    }

    if (
      node.type === "NewExpression" &&
      node.callee?.type === "Identifier" &&
      node.callee.name === "DOMParser"
    ) {
      report(node, "S1", "DOMParser parses markup strings; build nodes instead (S1).");
    }

    if (
      node.type === "MemberExpression" &&
      !node.computed &&
      node.property?.type === "Identifier"
    ) {
      if (node.property.name === "srcdoc") {
        report(node, "S1", "srcdoc is an HTML sink; build nodes instead (S1).");
      }
      if (node.property.name === "cssText") {
        report(node, "S2", "cssText is banned; use setProperty/removeProperty (S2).");
      }
    }

    if (node.type === "Property" && parent?.type === "ObjectExpression") {
      const key = node.key;
      const keyName =
        key?.type === "Identifier" && !node.computed
          ? key.name
          : key?.type === "Literal" && typeof key.value === "string"
            ? key.value
            : null;
      if (keyName === "srcdoc") {
        report(node, "S1", "srcdoc is an HTML sink; build nodes instead (S1).");
      }
      if (keyName === "cssText") {
        report(node, "S2", "cssText is banned; use setProperty/removeProperty (S2).");
      }
    }
  });
}

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "StaticBlock",
]);

const TYPE_ONLY_TYPES = new Set([
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
  "TSTypeAnnotation",
  "TSTypeParameterDeclaration",
  "TSTypeParameterInstantiation",
  "TSInterfaceHeritage",
  "TSClassImplements",
  "TSIndexSignature",
  "TSCallSignatureDeclaration",
  "TSConstructSignatureDeclaration",
  "TSMethodSignature",
  "TSPropertySignature",
  "TSTypeQuery",
  "TSTypeReference",
  "TSFunctionType",
  "TSConstructorType",
]);

/** @param {any} node @param {any} parent @param {string | null} key */
function isMemberName(node, parent, key) {
  if (!parent) return false;
  if (parent.type === "MemberExpression" && key === "property" && !parent.computed) return true;
  if (parent.type === "Property" && key === "key" && !parent.computed) return true;
  if (parent.type === "MethodDefinition" && key === "key" && !parent.computed) return true;
  if (parent.type === "PropertyDefinition" && key === "key" && !parent.computed) return true;
  if (
    parent.type === "ImportSpecifier" ||
    parent.type === "ImportDefaultSpecifier" ||
    parent.type === "ImportNamespaceSpecifier" ||
    parent.type === "ExportSpecifier"
  ) {
    return true;
  }
  return false;
}

/** @param {string} file @param {any} program @param {(offset: number) => number} lineAt */
function checkTopLevelGlobals(file, program, lineAt) {
  walk(program, (node, parent, key) => {
    if (FUNCTION_TYPES.has(node.type)) {
      return false;
    }
    if (TYPE_ONLY_TYPES.has(node.type)) {
      return false;
    }
    if (
      (node.type === "ImportDeclaration" ||
        node.type === "ExportNamedDeclaration" ||
        node.type === "ExportAllDeclaration") &&
      (node.importKind === "type" || node.exportKind === "type")
    ) {
      return false;
    }
    if (
      node.type === "Identifier" &&
      (node.name === "window" || node.name === "document") &&
      !isMemberName(node, parent, key)
    ) {
      fail(
        file,
        lineAt(node.start),
        "NFR-5",
        `\`${node.name}\` is referenced at import time; guard it or move it into a function.`,
      );
    }
  });
}

/** @param {string} file @returns {string | null} */
function subpathOf(file) {
  const relative = path.relative(srcDir, file);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }
  const segments = relative.split(path.sep);
  return segments.length > 1 ? segments[0] : null;
}

/** @param {string | null} from @param {string | null} to */
function isAllowedImport(from, to) {
  if (from === null) {
    return true;
  }
  if (to === null) {
    return false;
  }
  if (from === "types") {
    return to === "types";
  }
  if (from === "internal") {
    return to === "internal" || to === "types";
  }
  return to === from || to === "types" || to === "internal";
}

/** @param {any} comments @param {number} prevEnd @param {number} stmtStart */
function hasInternalJsDoc(comments, prevEnd, stmtStart) {
  for (const comment of comments) {
    if (comment.end <= prevEnd) continue;
    if (comment.start >= stmtStart) break;
    if (/@internal\b/.test(comment.value)) {
      return true;
    }
  }
  return false;
}

/**
 * Collect every `@internal`-tagged exported symbol from `src/internal/` via oxc-parser AST.
 *
 * @param {Map<string, { program: any, comments: any[], lineAt: (offset: number) => number }>} parsed
 * @returns {Map<string, Set<string>>}
 */
function collectInternalTaggedSymbols(parsed) {
  /** @type {Map<string, Set<string>>} */
  const taggedByFile = new Map();

  for (const [file, { program, comments }] of parsed) {
    if (subpathOf(file) !== "internal") continue;
    const tagged = new Set();
    let prevEnd = 0;

    for (const stmt of program.body) {
      if (stmt.type === "ExportNamedDeclaration") {
        if (hasInternalJsDoc(comments, prevEnd, stmt.start)) {
          if (stmt.declaration) {
            const decl = stmt.declaration;
            if (decl.type === "VariableDeclaration") {
              for (const d of decl.declarations) {
                if (d.id?.type === "Identifier") tagged.add(d.id.name);
              }
            } else if (decl.id?.type === "Identifier") {
              tagged.add(decl.id.name);
            }
          } else if (!stmt.source && Array.isArray(stmt.specifiers)) {
            for (const el of stmt.specifiers) {
              if (el.local?.type === "Identifier") tagged.add(el.local.name);
            }
          }
        }
      }
      prevEnd = stmt.end;
    }

    taggedByFile.set(file, tagged);
  }

  // Propagate through barrel re-exports inside `src/internal/`.
  let changed = true;
  while (changed) {
    changed = false;
    for (const [file, { program }] of parsed) {
      const tagged = taggedByFile.get(file);
      if (!tagged) continue;
      for (const stmt of program.body) {
        if (
          (stmt.type !== "ExportNamedDeclaration" && stmt.type !== "ExportAllDeclaration") ||
          !stmt.source ||
          typeof stmt.source.value !== "string"
        ) {
          continue;
        }
        const raw = path.resolve(path.dirname(file), stmt.source.value.replace(/\.js$/, ".ts"));
        const target = existsSync(raw) ? raw : path.join(raw.replace(/\.ts$/, ""), "index.ts");
        const targetTagged = taggedByFile.get(target);
        if (!targetTagged) continue;
        if (stmt.type === "ExportAllDeclaration") {
          for (const sym of targetTagged) {
            if (!tagged.has(sym)) {
              tagged.add(sym);
              changed = true;
            }
          }
        } else if (Array.isArray(stmt.specifiers)) {
          for (const el of stmt.specifiers) {
            const orig = el.local?.name ?? el.local?.value;
            const exported = el.exported?.name ?? el.exported?.value;
            if (orig && exported && targetTagged.has(orig) && !tagged.has(exported)) {
              tagged.add(exported);
              changed = true;
            }
          }
        }
      }
    }
  }

  return taggedByFile;
}

/**
 * @param {string} file
 * @param {any} program
 * @param {(offset: number) => number} lineAt
 * @param {Map<string, Set<string>>} internalTagged
 */
function checkImports(file, program, lineAt, internalTagged) {
  const fromSubpath = subpathOf(file);
  /** @type {Map<string, { target: string, orig: string }>} */
  const importedInternal = new Map();

  for (const node of program.body) {
    if (
      node.type !== "ImportDeclaration" &&
      node.type !== "ExportNamedDeclaration" &&
      node.type !== "ExportAllDeclaration"
    ) {
      continue;
    }

    const value = node.source?.value;
    if (typeof value === "string") {
      const line = lineAt(node.start);

      if (!value.startsWith(".") && !value.startsWith("node:")) {
        fail(
          file,
          line,
          "NFR-1",
          `Bare import \`${value}\` is banned; the engine has no runtime dependencies.`,
        );
      } else if (value.startsWith(".")) {
        const rawTarget = path.resolve(path.dirname(file), value.replace(/\.js$/, ".ts"));
        const target = existsSync(rawTarget)
          ? rawTarget
          : path.join(rawTarget.replace(/\.ts$/, ""), "index.ts");
        const targetSubpath = subpathOf(target);

        if (path.relative(srcDir, target).startsWith("..")) {
          fail(file, line, "§2.3", `Import \`${value}\` leaves \`src/\`.`);
        } else if (!isAllowedImport(fromSubpath, targetSubpath)) {
          fail(
            file,
            line,
            "§2.3",
            `Import \`${value}\` crosses into \`${targetSubpath ?? "the root entry"}\`; ` +
              "subpaths may only import their own files, `types/` and `internal/`.",
          );
        } else if (targetSubpath === "internal") {
          const targetSet = internalTagged.get(target);
          if (node.type === "ImportDeclaration" && Array.isArray(node.specifiers)) {
            for (const el of node.specifiers) {
              if (el.type === "ImportSpecifier" && el.local?.name) {
                const orig = el.imported?.name ?? el.imported?.value ?? el.local.name;
                importedInternal.set(el.local.name, { target, orig });
              }
            }
          } else if (node.type === "ExportAllDeclaration" && targetSet && targetSet.size > 0) {
            fail(
              file,
              line,
              "D36",
              `Public subpath \`${fromSubpath ?? "root"}\` cannot \`export *\` from \`${value}\` containing @internal symbols.`,
            );
          } else if (
            node.type === "ExportNamedDeclaration" &&
            targetSet &&
            Array.isArray(node.specifiers)
          ) {
            for (const el of node.specifiers) {
              const name = el.local?.name ?? el.local?.value;
              if (name && targetSet.has(name)) {
                fail(
                  file,
                  line,
                  "D36",
                  `Public subpath \`${fromSubpath ?? "root"}\` cannot re-export @internal symbol \`${name}\` from \`${value}\`.`,
                );
              }
            }
          }
        }
      }
    } else if (
      node.type === "ExportNamedDeclaration" &&
      !node.source &&
      Array.isArray(node.specifiers)
    ) {
      const line = lineAt(node.start);
      for (const el of node.specifiers) {
        const localName = el.local?.name ?? el.local?.value;
        if (!localName) continue;
        const srcInfo = importedInternal.get(localName);
        if (srcInfo && internalTagged.get(srcInfo.target)?.has(srcInfo.orig)) {
          fail(
            file,
            line,
            "D36",
            `Public subpath \`${fromSubpath ?? "root"}\` cannot re-export @internal symbol \`${srcInfo.orig}\`.`,
          );
        }
      }
    }
  }
}

const sourceFiles = collectSourceFiles(srcDir);
if (sourceFiles.length === 0) {
  console.error("check-source: no files found under src/");
  process.exit(1);
}

/** @type {Map<string, { source: string, program: any, comments: any[], lineAt: (offset: number) => number }>} */
const parsed = new Map();

for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  const result = parseSync(file, source);
  const lineAt = createLineLookup(source);

  for (const error of result.errors) {
    const start = error.labels?.[0]?.start ?? 0;
    fail(file, lineAt(start), "PARSE", error.message);
  }

  parsed.set(file, { source, program: result.program, comments: result.comments, lineAt });
}

const internalTagged = collectInternalTaggedSymbols(parsed);

for (const [file, { source, program, lineAt }] of parsed) {
  checkBannedPatterns(file, source);
  checkBannedAst(file, program, lineAt);
  checkTopLevelGlobals(file, program, lineAt);
  checkImports(file, program, lineAt, internalTagged);
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  console.error(`\ncheck-source: ${failures.length} violation(s).`);
  process.exit(1);
}

console.log(`check-source: ${sourceFiles.length} file(s) OK.`);
