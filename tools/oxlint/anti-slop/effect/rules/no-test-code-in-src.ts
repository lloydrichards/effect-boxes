import { existsSync } from "node:fs";
import { basename, dirname, join, posix, relative, resolve, sep } from "node:path";
import { defineRule, type ESTree } from "@oxlint/plugins";
import { resolveIdentifier } from "../shared/effect-modules.ts";
import { resolveConst } from "../shared/static-values.ts";

// Test imports are a stronger signal than naming conventions. A service
// that fronts an external system can legitimately export a layerTest.
const runner =
  /^(?:@effect\/vitest|vitest|node:test|bun:test|@jest\/globals|@playwright\/test)(?:\/|$)/u;
const directory = /(?:^|\/)(?:tests?|__tests__|e2e)(?:\/|$)/u;
const fixture = /\.(?:test|spec|fixture)(?:\.[cm]?[jt]sx?)?$/u;

const testDependency = (specifier: string) => {
  const path = specifier.split(/[?#]/u, 1)[0];
  // Keep project aliases such as @/ and ~/ separate from scoped packages.
  if (!/^(?:\.\.?|[@~])\//u.test(path)) return runner.test(path);
  const normalized = posix.normalize(path);
  return directory.test(normalized) || fixture.test(normalized);
};

// Oxlint can start inside app/ or src/. Stop at a package or checkout so
// a parent directory with one of those names does not widen the rule.
const roots = new Map<string, string>();

function scanRoot(cwd: string): string {
  const known = roots.get(cwd);
  if (known) return known;

  let root = cwd;
  let fallback = cwd;
  while (!existsSync(join(root, "package.json")) && !existsSync(join(root, ".git"))) {
    const parent = dirname(root);
    if (parent === root) {
      root = fallback;
      break;
    }
    // Also handle a standalone directory with no manifest.
    if (/^(?:app|src)$/u.test(basename(root)) && fallback === cwd) fallback = parent;
    root = parent;
  }
  roots.set(cwd, root);
  return root;
}

export const noTestCodeInSrcRule = defineRule({
  meta: {
    type: "problem",
    messages: {
      testImport:
        "Keep {{name}} in the test suite. Move shared production code into a source module.",
    },
  },
  create(context) {
    const filename = resolve(context.cwd, context.filename);
    const file = relative(scanRoot(dirname(filename)), filename).split(sep).join("/");
    // tests/src is a fixture tree, but src/tests is part of the production build.
    const sourceRoot = /(?:^|\/)(?:src|app)\//u.exec(file);
    if (!sourceRoot || directory.test(file.slice(0, sourceRoot.index))) return {};

    const check = (source: ESTree.Expression) => {
      const value = resolveConst(context.sourceCode, source);
      const name =
        value.type === "Literal"
          ? value.value
          : value.type === "TemplateLiteral" && !value.expressions.length
            ? value.quasis[0].value.cooked
            : null;
      if (typeof name === "string" && testDependency(name)) {
        context.report({ node: source, messageId: "testImport", data: { name } });
      }
    };

    return {
      ImportDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
      ExportNamedDeclaration(node) {
        if (node.source) check(node.source);
      },
      ExportAllDeclaration: (node) => check(node.source),
      TSImportType: (node) => check(node.source),
      TSExternalModuleReference: (node) => check(node.expression),
      CallExpression(node) {
        const { callee, arguments: args } = node;
        if (callee.type !== "Identifier" || callee.name !== "require" || args.length !== 1) return;
        if (resolveIdentifier(context.sourceCode, callee)?.defs.length) return;
        if (args[0].type !== "SpreadElement") check(args[0]);
      },
    };
  },
});
