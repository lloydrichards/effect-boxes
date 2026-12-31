import { defineRule, type ESTree as TSESTree, type SourceCode } from "@oxlint/plugins";
import { resolveVariable } from "../../../../shared/scope.ts";
import { getEnvAccess } from "../../utils/env-access.ts";
import { isNonProductionFile } from "../../utils/file-context.ts";

/** Env vars compared against 'test': NODE_ENV === 'test'. */
const MODE_ENV_NAMES = new Set(["NODE_ENV", "APP_ENV", "ENV", "ENVIRONMENT", "BABEL_ENV", "MODE"]);
/** Env vars that are only set by test runners. */
const TEST_FLAG_ENV_NAMES = new Set([
  "VITEST",
  "VITEST_WORKER_ID",
  "VITEST_POOL_ID",
  "JEST_WORKER_ID",
  "MOCHA_WORKER_ID",
  "NODE_TEST_CONTEXT",
  "TEST",
  "IS_TEST",
  "TESTING",
]);
/** Globals that exist only inside a test runner: typeof jest !== 'undefined'. */
const TEST_GLOBALS = new Set(["jest", "vi", "describe", "it", "expect", "beforeEach"]);

/** Test setup, helpers and tooling config legitimately branch on the test environment. */
const TEST_SUPPORT_FILE =
  /(?:^|[\\/])(?:setup-?tests?|test-?setup|vitest\.setup|jest\.setup|jest\.config|vitest\.config|test-?utils?|test-?helpers?)\.[cm]?[jt]sx?$|[\\/](?:testing|test-?utils|test-?helpers|__testutils__)[\\/]|(?:^|[\\/])[^\\/]*\.config\.[cm]?[jt]s$|(?:^|[\\/])\.?(?:babel|eslint|prettier)rc\.[cm]?js$/i;

type Polarity = "test" | "not-test" | "in-source" | null;

function isTestString(node: TSESTree.Node): boolean {
  return (
    node.type === "Literal" && typeof node.value === "string" && /^test(?:ing)?$/i.test(node.value)
  );
}

function isImportMetaVitest(node: TSESTree.Node): boolean {
  return (
    node.type === "MemberExpression" &&
    node.object.type === "MetaProperty" &&
    node.property.type === "Identifier" &&
    node.property.name === "vitest"
  );
}

function flip(p: Polarity): Polarity {
  if (p === "test") return "not-test";
  if (p === "not-test") return "test";
  return p;
}

type FunctionNode = TSESTree.Function | TSESTree.ArrowFunctionExpression;

/** Whether the code inside `if (expr)` runs only (or always) under a test runner. */
function polarityOf(expr: TSESTree.Node, sourceCode: Readonly<SourceCode>, depth = 0): Polarity {
  if (depth > 3) return null;
  if (isImportMetaVitest(expr)) return "in-source";

  const access = getEnvAccess(expr);
  if (access && TEST_FLAG_ENV_NAMES.has(access.name)) return "test";

  switch (expr.type) {
    case "UnaryExpression":
      return expr.operator === "!" ? flip(polarityOf(expr.argument, sourceCode, depth + 1)) : null;
    case "BinaryExpression": {
      if (!["===", "==", "!==", "!="].includes(expr.operator)) return null;
      const equal = expr.operator === "===" || expr.operator === "==";
      const sides: Array<[TSESTree.Node, TSESTree.Node]> = [
        [expr.left, expr.right],
        [expr.right, expr.left],
      ];
      for (const [a, b] of sides) {
        const env = getEnvAccess(a);
        if (env && MODE_ENV_NAMES.has(env.name) && isTestString(b))
          return equal ? "test" : "not-test";
        // typeof jest !== 'undefined'
        if (
          a.type === "UnaryExpression" &&
          a.operator === "typeof" &&
          a.argument.type === "Identifier" &&
          TEST_GLOBALS.has(a.argument.name) &&
          b.type === "Literal" &&
          typeof b.value === "string"
        ) {
          const defined = b.value !== "undefined";
          return equal === defined ? "test" : "not-test";
        }
      }
      return null;
    }
    case "LogicalExpression": {
      const left = polarityOf(expr.left, sourceCode, depth + 1);
      const right = polarityOf(expr.right, sourceCode, depth + 1);
      if (left === "in-source" || right === "in-source") return "in-source";
      if (expr.operator === "&&") return left === "test" || right === "test" ? "test" : null;
      return left ?? right;
    }
    case "Identifier": {
      // const isTest = process.env.NODE_ENV === 'test'
      const variable = resolveVariable(sourceCode, expr);
      const def = variable?.defs[0];
      if (def?.type !== "Variable" || variable!.references.some((r) => r.isWrite() && !r.init))
        return null;
      const init = (def.node as TSESTree.VariableDeclarator).init;
      return init ? polarityOf(init, sourceCode, depth + 1) : null;
    }
    case "CallExpression": {
      // const isTestEnv = () => process.env.NODE_ENV === 'test'
      if (expr.callee.type !== "Identifier" || expr.arguments.length > 0) return null;
      const variable = resolveVariable(sourceCode, expr.callee);
      const def = variable?.defs[0];
      let fn: FunctionNode | null = null;
      if (def?.type === "FunctionName" && def.node.type === "FunctionDeclaration") fn = def.node;
      if (def?.type === "Variable") {
        const init = (def.node as TSESTree.VariableDeclarator).init;
        if (init?.type === "ArrowFunctionExpression" || init?.type === "FunctionExpression")
          fn = init;
      }
      if (!fn?.body) return null;
      if (fn.body?.type !== "BlockStatement") return polarityOf(fn.body, sourceCode, depth + 1);
      const only = fn.body.body.length === 1 ? fn.body.body[0] : null;
      return only?.type === "ReturnStatement" && only.argument
        ? polarityOf(only.argument, sourceCode, depth + 1)
        : null;
    }
    default:
      return null;
  }
}

/** A hard-coded result: a literal, a literal object/array, a mock-named value, Promise.resolve(literal). */
function isCanned(
  node: TSESTree.Node | null | undefined,
  sc: Readonly<SourceCode>,
  depth = 0,
): boolean {
  if (!node || depth > 6) return false;
  switch (node.type) {
    case "Literal":
      return !("regex" in node && node.regex);
    case "TemplateLiteral":
      return node.expressions.length === 0;
    case "Identifier":
      if (node.name === "undefined") return true;
      // const MOCK_USER = { id: 1 } — a constant bound to a literal value
      {
        const variable = resolveVariable(sc, node);
        const def = variable?.defs[0];
        if (def?.type !== "Variable") return false;
        const declarator = def.node as TSESTree.VariableDeclarator;
        const declaration = declarator.parent as TSESTree.VariableDeclaration;
        return (
          declaration.kind === "const" &&
          declarator.id.type === "Identifier" &&
          isCanned(declarator.init, sc, depth + 1)
        );
      }
    case "UnaryExpression":
      return isCanned(node.argument, sc, depth + 1);
    case "ArrayExpression":
      return node.elements.every(
        (e) => e !== null && e.type !== "SpreadElement" && isCanned(e, sc, depth + 1),
      );
    case "ObjectExpression":
      return node.properties.every(
        (p) => p.type === "Property" && !p.computed && isCanned(p.value, sc, depth + 1),
      );
    case "CallExpression":
      return (
        node.callee.type === "MemberExpression" &&
        node.callee.object.type === "Identifier" &&
        node.callee.object.name === "Promise" &&
        node.callee.property.type === "Identifier" &&
        node.callee.property.name === "resolve" &&
        (node.arguments.length === 0 || isCanned(node.arguments[0], sc, depth + 1))
      );
    case "AwaitExpression":
      return isCanned(node.argument, sc, depth + 1);
    case "TSAsExpression":
    case "TSNonNullExpression":
    case "TSSatisfiesExpression":
      return isCanned(node.expression, sc, depth + 1);
    default:
      return false;
  }
}

function isNullish(node: TSESTree.Node): boolean {
  if (node.type === "Literal") return node.value === null;
  if (node.type === "Identifier") return node.name === "undefined";
  if (node.type === "UnaryExpression") return node.operator === "void";
  return false;
}

/** A fabricated result: canned, and not just null/undefined ("do nothing in tests"). */
function isFabricated(node: TSESTree.Node, sc: Readonly<SourceCode>): boolean {
  return isCanned(node, sc) && !isNullish(node);
}

/** Return statements in a branch, not counting nested functions. */
function cannedReturns(
  node: TSESTree.Node | null | undefined,
  sc: Readonly<SourceCode>,
  out: TSESTree.ReturnStatement[] = [],
): TSESTree.ReturnStatement[] {
  if (!node) return out;
  switch (node.type) {
    case "ReturnStatement":
      if (node.argument && isFabricated(node.argument, sc)) out.push(node);
      return out;
    case "BlockStatement":
      for (const statement of node.body) cannedReturns(statement, sc, out);
      return out;
    case "IfStatement":
      cannedReturns(node.consequent, sc, out);
      cannedReturns(node.alternate, sc, out);
      return out;
    case "TryStatement":
      cannedReturns(node.block, sc, out);
      return out;
    default:
      return out;
  }
}

function enclosingFunction(node: TSESTree.Node): FunctionNode | null {
  let current: TSESTree.Node | null | undefined = node.parent;
  while (current) {
    if (
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression" ||
      current.type === "ArrowFunctionExpression"
    ) {
      return current;
    }
    current = current.parent;
  }
  return null;
}

/** Every return statement of a function, not counting nested functions. */
function allReturns(
  node: TSESTree.Node,
  out: TSESTree.ReturnStatement[] = [],
): TSESTree.ReturnStatement[] {
  if (node.type === "ReturnStatement") {
    out.push(node);
    return out;
  }
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const value = (node as unknown as Record<string, unknown>)[key];
    const children = Array.isArray(value) ? value : [value];
    for (const child of children) {
      if (!child || typeof child !== "object" || !("type" in child)) continue;
      const c = child as TSESTree.Node;
      if (
        c.type === "FunctionDeclaration" ||
        c.type === "FunctionExpression" ||
        c.type === "ArrowFunctionExpression"
      )
        continue;
      allReturns(c, out);
    }
  }
  return out;
}

/**
 * `function logLevel() { if (isTest) return 'silent'; return 'info'; }` picks between
 * constants: configuration, not a shortcut. True when the function has other returns
 * and all of them are constants too.
 */
function isConstantSelector(
  fn: FunctionNode,
  testReturns: Set<TSESTree.ReturnStatement>,
  sc: Readonly<SourceCode>,
): boolean {
  if (fn.body?.type !== "BlockStatement") return false;
  const others = allReturns(fn.body).filter((r) => !testReturns.has(r));
  return others.length > 0 && others.every((r) => r.argument !== null && isCanned(r.argument, sc));
}

function enclosingFunctionName(node: TSESTree.Node): string | null {
  let current: TSESTree.Node | null | undefined = node.parent;
  while (current) {
    if (current.type === "FunctionDeclaration" && current.id) return current.id.name;
    if (current.type === "FunctionExpression" || current.type === "ArrowFunctionExpression") {
      const parent = current.parent;
      if (parent?.type === "VariableDeclarator" && parent.id.type === "Identifier")
        return parent.id.name;
      if (
        (parent?.type === "MethodDefinition" || parent?.type === "Property") &&
        parent.key.type === "Identifier"
      ) {
        return parent.key.name;
      }
      if (current.type === "FunctionExpression" && current.id) return current.id.name;
      return null;
    }
    current = current.parent;
  }
  return null;
}

export const noTestEnvBranch = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow production code that returns a hard-coded result when it detects a test runner (`if (process.env.NODE_ENV === "test") return { ok: true }`). Tests then pass without running the real code. AI agents add these shortcuts to make failing tests pass. Test-environment checks that skip side effects (`if (NODE_ENV !== "test") app.listen()`) are allowed.',
    },
    schema: [],
    messages: {
      cannedTestResult:
        "{{name}} returns a hard-coded result when running under tests (`{{condition}}`), so tests pass without exercising the real code. AI agents add shortcuts like this to make failing tests pass. Remove the branch and make the real path testable: inject the dependency, or mock it in the test.",
    },
  },
  create(context) {
    const filename = context.physicalFilename || context.filename;
    if (isNonProductionFile(filename) || TEST_SUPPORT_FILE.test(filename)) return {};
    const sourceCode = context.sourceCode;

    function report(node: TSESTree.Node, condition: TSESTree.Node): void {
      // Module-level test switches are configuration, not shortcuts.
      if (!enclosingFunction(node)) return;
      const name = enclosingFunctionName(node);
      const text = sourceCode.getText(condition).replace(/\s+/g, " ");
      context.report({
        node,
        messageId: "cannedTestResult",
        data: {
          name: name ? `\`${name}\`` : "This function",
          condition: text.length > 60 ? `${text.slice(0, 57)}...` : text,
        },
      });
    }

    return {
      IfStatement(node): void {
        const polarity = polarityOf(node.test, sourceCode);
        if (polarity !== "test" && polarity !== "not-test") return;
        const testBranch = polarity === "test" ? node.consequent : node.alternate;
        const returns = cannedReturns(testBranch, sourceCode);
        if (returns.length === 0) return;
        const fn = enclosingFunction(node);
        if (fn && isConstantSelector(fn, new Set(returns), sourceCode)) return;
        for (const ret of returns) report(ret, node.test);
      },
      // return process.env.NODE_ENV === 'test' ? { ok: true } : realCall()
      ConditionalExpression(node): void {
        const parent = node.parent;
        const isReturned =
          parent?.type === "ReturnStatement" ||
          (parent?.type === "ArrowFunctionExpression" && parent.body === node);
        if (!isReturned) return;
        const polarity = polarityOf(node.test, sourceCode);
        if (polarity !== "test" && polarity !== "not-test") return;
        const testValue = polarity === "test" ? node.consequent : node.alternate;
        const realValue = polarity === "test" ? node.alternate : node.consequent;
        // Choosing between two constants (log levels, labels) is configuration, not a shortcut.
        if (isFabricated(testValue, sourceCode) && !isCanned(realValue, sourceCode))
          report(testValue, node.test);
      },
    };
  },
});

export default noTestEnvBranch;
