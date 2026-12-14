#!/usr/bin/env node
/**
 * Source-boundary checks that a linter cannot express.
 *
 * Scans `src/` for:
 * - S1: `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`,
 *   `srcdoc`, `createContextualFragment`, `new DOMParser`
 * - S2: injected `<style>` elements, `style` attributes and `cssText`
 * - NFR-5: `window` / `document` references reached at import time
 * - NFR-1: bare (package) imports
 * - §2.3: imports that reach into a sibling public subpath
 *
 * Failures print as `file:line [code] message` and exit non-zero.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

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

/** @param {ts.Node} node */
function isFunctionLike(node) {
  switch (node.kind) {
    case ts.SyntaxKind.FunctionDeclaration:
    case ts.SyntaxKind.FunctionExpression:
    case ts.SyntaxKind.ArrowFunction:
    case ts.SyntaxKind.MethodDeclaration:
    case ts.SyntaxKind.Constructor:
    case ts.SyntaxKind.GetAccessor:
    case ts.SyntaxKind.SetAccessor:
    case ts.SyntaxKind.ClassStaticBlockDeclaration:
      return true;
    default:
      return false;
  }
}

/** @param {ts.Node} node */
function isInFunction(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (isFunctionLike(parent)) {
      return true;
    }
  }
  return false;
}

/** @param {ts.Node} node */
function isTypePosition(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isTypeNode(parent)) {
      return true;
    }
  }
  return false;
}

/** @param {ts.Identifier} node */
function isMemberName(node) {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isMethodDeclaration(parent) && parent.name === node) ||
    (ts.isPropertyDeclaration(parent) && parent.name === node)
  );
}

/** @param {string} file @param {ts.SourceFile} sourceFile */
function checkBannedAst(file, sourceFile) {
  const report = (node, code, message) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    fail(file, line + 1, code, message);
  };

  /** @param {ts.Node} node */
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const method = node.expression.name.text;
      if (
        method === "write" &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === "document"
      ) {
        report(node, "S1", "document.write is banned; build nodes and append them (S1).");
      }
      if (method === "createContextualFragment") {
        report(node, "S1", "createContextualFragment is an HTML sink; build nodes instead (S1).");
      }
    }

    if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "DOMParser"
    ) {
      report(node, "S1", "DOMParser parses markup strings; build nodes instead (S1).");
    }

    if (ts.isPropertyAccessExpression(node)) {
      if (node.name.text === "srcdoc") {
        report(node, "S1", "srcdoc is an HTML sink; build nodes instead (S1).");
      }
      if (node.name.text === "cssText") {
        report(node, "S2", "cssText is banned; use setProperty/removeProperty (S2).");
      }
    }

    if (ts.isPropertyAssignment(node)) {
      const name = node.name;
      if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
        if (name.text === "srcdoc") {
          report(node, "S1", "srcdoc is an HTML sink; build nodes instead (S1).");
        }
        if (name.text === "cssText") {
          report(node, "S2", "cssText is banned; use setProperty/removeProperty (S2).");
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
}

/** @param {string} file @param {ts.SourceFile} sourceFile */
function checkTopLevelGlobals(file, sourceFile) {
  /** @param {ts.Node} node */
  function visit(node) {
    if (ts.isIdentifier(node) && (node.text === "window" || node.text === "document")) {
      if (!isMemberName(node) && !isTypePosition(node) && !isInFunction(node)) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        fail(
          file,
          line + 1,
          "NFR-5",
          `\`${node.text}\` is referenced at import time; guard it or move it into a function.`,
        );
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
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
  // D36: only `src/internal-api/` may be imported by `src/internal-api/`, and it
  // may reach only `internal/` and `types/`. Nothing else may import it, and the
  // root barrel never re-exports it.
  if (to === "internal-api") {
    return from === "internal-api";
  }
  if (from === "internal-api") {
    return to === "internal" || to === "types";
  }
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

/** Collect every `@internal`-tagged exported symbol from `src/internal/` via TS AST. */
function collectInternalTaggedSymbols(files) {
  /** @type {Map<string, Set<string>>} */
  const taggedByFile = new Map();
  /** @type {Map<string, ts.SourceFile>} */
  const parsed = new Map();

  const hasInternalJsDoc = (node, source) => {
    const fullStart = node.getFullStart();
    const start = node.getStart();
    const trivia = source.slice(fullStart, start);
    return /@internal\b/.test(trivia);
  };

  for (const file of files) {
    if (subpathOf(file) !== "internal") continue;
    const source = readFileSync(file, "utf8");
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    parsed.set(file, sf);
    const tagged = new Set();
    for (const stmt of sf.statements) {
      const modifiers = ts.canHaveModifiers(stmt) ? ts.getModifiers(stmt) : undefined;
      const isExport = modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (isExport && hasInternalJsDoc(stmt, source)) {
        if (ts.isVariableStatement(stmt)) {
          for (const decl of stmt.declarationList.declarations) {
            if (ts.isIdentifier(decl.name)) tagged.add(decl.name.text);
          }
        } else if ("name" in stmt && stmt.name && ts.isIdentifier(stmt.name)) {
          tagged.add(stmt.name.text);
        }
      }
      if (
        ts.isExportDeclaration(stmt) &&
        !stmt.moduleSpecifier &&
        stmt.exportClause &&
        ts.isNamedExports(stmt.exportClause)
      ) {
        if (hasInternalJsDoc(stmt, source)) {
          for (const el of stmt.exportClause.elements) tagged.add(el.name.text);
        }
      }
    }
    taggedByFile.set(file, tagged);
  }

  // Propagate through barrel re-exports inside `src/internal/`.
  let changed = true;
  while (changed) {
    changed = false;
    for (const [file, sf] of parsed) {
      const tagged = taggedByFile.get(file);
      if (!tagged) continue;
      for (const stmt of sf.statements) {
        if (
          !ts.isExportDeclaration(stmt) ||
          !stmt.moduleSpecifier ||
          !ts.isStringLiteral(stmt.moduleSpecifier)
        ) {
          continue;
        }
        const raw = path.resolve(
          path.dirname(file),
          stmt.moduleSpecifier.text.replace(/\.js$/, ".ts"),
        );
        const target = existsSync(raw) ? raw : path.join(raw.replace(/\.ts$/, ""), "index.ts");
        const targetTagged = taggedByFile.get(target);
        if (!targetTagged) continue;
        if (!stmt.exportClause) {
          for (const sym of targetTagged) {
            if (!tagged.has(sym)) {
              tagged.add(sym);
              changed = true;
            }
          }
        } else if (ts.isNamedExports(stmt.exportClause)) {
          for (const el of stmt.exportClause.elements) {
            const orig = (el.propertyName ?? el.name).text;
            if (targetTagged.has(orig) && !tagged.has(el.name.text)) {
              tagged.add(el.name.text);
              changed = true;
            }
          }
        }
      }
    }
  }

  return taggedByFile;
}

/** @param {string} file @param {ts.SourceFile} sourceFile @param {Map<string, Set<string>>} internalTagged */
function checkImports(file, sourceFile, internalTagged) {
  const fromSubpath = subpathOf(file);
  /** @type {Map<string, { target: string, orig: string }>} */
  const importedInternal = new Map();

  /** @param {ts.Node} node */
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const specifier = node.moduleSpecifier;
      if (specifier && ts.isStringLiteral(specifier)) {
        const value = specifier.text;
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));

        if (!value.startsWith(".") && !value.startsWith("node:")) {
          fail(
            file,
            line + 1,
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
            fail(file, line + 1, "§2.3", `Import \`${value}\` leaves \`src/\`.`);
          } else if (!isAllowedImport(fromSubpath, targetSubpath)) {
            fail(
              file,
              line + 1,
              "§2.3",
              `Import \`${value}\` crosses into \`${targetSubpath ?? "the root entry"}\`; ` +
                "subpaths may only import their own files, `types/` and `internal/` " +
                "(and `internal-api/` for that entry only, D36).",
            );
          } else if (fromSubpath !== "internal-api" && targetSubpath === "internal") {
            const targetSet = internalTagged.get(target);
            if (
              ts.isImportDeclaration(node) &&
              node.importClause?.namedBindings &&
              ts.isNamedImports(node.importClause.namedBindings)
            ) {
              for (const el of node.importClause.namedBindings.elements) {
                importedInternal.set(el.name.text, {
                  target,
                  orig: (el.propertyName ?? el.name).text,
                });
              }
            } else if (ts.isExportDeclaration(node) && targetSet) {
              if (!node.exportClause && targetSet.size > 0) {
                fail(
                  file,
                  line + 1,
                  "D36",
                  `Public subpath \`${fromSubpath ?? "root"}\` cannot \`export *\` from \`${value}\` containing @internal symbols.`,
                );
              } else if (node.exportClause && ts.isNamedExports(node.exportClause)) {
                for (const element of node.exportClause.elements) {
                  const name = (element.propertyName ?? element.name).text;
                  if (targetSet.has(name)) {
                    fail(
                      file,
                      line + 1,
                      "D36",
                      `Public subpath \`${fromSubpath ?? "root"}\` cannot re-export @internal symbol \`${name}\` from \`${value}\`.`,
                    );
                  }
                }
              }
            }
          }
        }
      } else if (
        ts.isExportDeclaration(node) &&
        !node.moduleSpecifier &&
        fromSubpath !== "internal-api"
      ) {
        if (node.exportClause && ts.isNamedExports(node.exportClause)) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
          for (const el of node.exportClause.elements) {
            const localName = (el.propertyName ?? el.name).text;
            const srcInfo = importedInternal.get(localName);
            if (srcInfo && internalTagged.get(srcInfo.target)?.has(srcInfo.orig)) {
              fail(
                file,
                line + 1,
                "D36",
                `Public subpath \`${fromSubpath ?? "root"}\` cannot re-export @internal symbol \`${srcInfo.orig}\`.`,
              );
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
}

const sourceFiles = collectSourceFiles(srcDir);
if (sourceFiles.length === 0) {
  console.error("check-source: no files found under src/");
  process.exit(1);
}

const internalTagged = collectInternalTaggedSymbols(sourceFiles);

for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  checkBannedPatterns(file, source);
  checkBannedAst(file, sourceFile);
  checkTopLevelGlobals(file, sourceFile);
  checkImports(file, sourceFile, internalTagged);
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(failure);
  }
  console.error(`\ncheck-source: ${failures.length} violation(s).`);
  process.exit(1);
}

console.log(`check-source: ${sourceFiles.length} file(s) OK.`);
