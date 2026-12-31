import { defineRule, type ESTree as TSESTree } from "@oxlint/plugins";
import {
  getEnvAccess,
  isGenericSecretEnvName,
  isImportMetaEnv,
  isProcessEnv,
} from "../../utils/env-access.ts";
import { isNonProductionFile } from "../../utils/file-context.ts";
import { someDescendant } from "../../utils/ast-helpers.ts";

/** Test-runner configs legitimately hardcode throwaway secrets. */
const TEST_CONFIG_FILE =
  /(?:^|[\\/])(?:vitest|jest|playwright|cypress|karma)\.(?:config|setup)[^\\/]*$/i;

/** Fallbacks that are durations or numbers, e.g. `JWT_SECRET_TTL || '15m'`. */
const NON_SECRET_VALUE = /^(?:\d+(?:\.\d+)?[a-z]{0,3}|true|false)$/i;

function getStaticString(node: TSESTree.Node): string | null {
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? null;
  }
  return null;
}

/** Leftmost operands of `a || b || 'x'` (same operator), excluding the final fallback. */
function collectPrimaryOperands(node: TSESTree.LogicalExpression): TSESTree.Expression[] {
  const operands: TSESTree.Expression[] = [];
  let current: TSESTree.Expression = node.left;
  while (current.type === "LogicalExpression" && current.operator === node.operator) {
    operands.unshift(current.right);
    current = current.left;
  }
  operands.unshift(current);
  return operands;
}

const ENVIRONMENT_ENV_NAME = /^(?:NODE_ENV|APP_ENV|ENVIRONMENT|ENV|VERCEL_ENV|DEV|PROD|MODE)$/;
const ENVIRONMENT_FLAG_NAME =
  /^(?:is)?(?:dev|development|local|test|testing|debug)(?:mode|env|build)?$/i;

function containsEnvironmentCheck(node: TSESTree.Node): boolean {
  return someDescendant(node, (n) => {
    const access = getEnvAccess(n);
    if (access) return ENVIRONMENT_ENV_NAME.test(access.name);
    return n.type === "Identifier" && ENVIRONMENT_FLAG_NAME.test(n.name);
  });
}

/** Inside `if (process.env.NODE_ENV !== 'production') { ... }` or `isDev ? ... : ...`. */
function isGuardedByEnvironmentCheck(node: TSESTree.Node): boolean {
  let child: TSESTree.Node = node;
  let parent = node.parent;
  while (parent) {
    if (
      parent.type === "IfStatement" &&
      parent.test !== child &&
      containsEnvironmentCheck(parent.test)
    ) {
      return true;
    }
    if (
      parent.type === "ConditionalExpression" &&
      parent.test !== child &&
      containsEnvironmentCheck(parent.test)
    ) {
      return true;
    }
    if (
      parent.type === "LogicalExpression" &&
      parent.right === child &&
      containsEnvironmentCheck(parent.left)
    ) {
      return true;
    }
    if (
      parent.type === "FunctionDeclaration" ||
      parent.type === "FunctionExpression" ||
      parent.type === "ArrowFunctionExpression"
    ) {
      return false;
    }
    child = parent;
    parent = parent.parent;
  }
  return false;
}

/** Awaits inside nested functions belong to those functions, not this try block. */
function containsAwait(node: TSESTree.Node): boolean {
  return someDescendant(node, (n) => n.type === "AwaitExpression", { skipFunctions: true });
}

function emptyCollection(node: TSESTree.Expression | null): "[]" | "{}" | null {
  if (!node) return null;
  if (node.type === "ArrayExpression" && node.elements.length === 0) return "[]";
  if (node.type === "ObjectExpression" && node.properties.length === 0) return "{}";
  if (node.type === "TSAsExpression") return emptyCollection(node.expression);
  return null;
}

function displayValue(value: string): string {
  return value.length > 24 ? `${value.slice(0, 21)}...` : value;
}

/** `null`, `undefined`, `''` or a bare `return;`. `false` is left alone: existence checks return it by design. */
function nullishReturn(node: TSESTree.ReturnStatement): string | null {
  const arg = node.argument;
  if (!arg) return "undefined";
  if (arg.type === "Literal" && arg.value === null) return "null";
  if (arg.type === "Identifier" && arg.name === "undefined") return "undefined";
  if (arg.type === "Literal" && arg.value === "") return "''";
  if (arg.type === "TSAsExpression") return nullishReturn({ ...node, argument: arg.expression });
  return null;
}

const LOW_LEVEL_CONSOLE = new Set(["log", "warn", "info", "debug"]);

/** `console.warn(...)` and friends; `console.error` and real loggers count as handling. */
function lowLevelConsoleCall(statement: TSESTree.Statement): string | null {
  if (statement.type !== "ExpressionStatement") return null;
  const call = statement.expression;
  if (call.type !== "CallExpression" || call.callee.type !== "MemberExpression") return null;
  const { object, property } = call.callee;
  if (object.type !== "Identifier" || object.name !== "console" || property.type !== "Identifier")
    return null;
  return LOW_LEVEL_CONSOLE.has(property.name) ? property.name : null;
}

export interface NoSilentFallbackOptions {
  /** Also report `catch { return null }` (and `undefined`, `''`, bare `return;`) around awaited calls. */
  checkNullishReturns?: boolean;
  /** Also report catch blocks that only call console.log/warn/info/debug and carry on. */
  checkLogAndContinue?: boolean;
  /** Also report `catch { continue; }` inside loops. */
  checkCatchContinue?: boolean;
}

export const noSilentFallback = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow fallbacks that hide failures: secret env vars that default to a hardcoded value (`process.env.JWT_SECRET || "secret"`) and catch blocks that turn a failed awaited call into an empty result (`catch { return [] }`). AI tools add these to make code run without configuration or to make an error go away, and the failure resurfaces later as forged tokens or silently empty data.',
    },
    schema: [
      {
        type: "object",
        properties: {
          checkNullishReturns: { type: "boolean" },
          checkLogAndContinue: { type: "boolean" },
          checkCatchContinue: { type: "boolean" },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      hardcodedSecretFallback:
        '`{{name}}` falls back to the hardcoded value "{{value}}" when the env var is missing. In production that means running with a secret anyone can read in the repository (for a JWT secret, anyone can forge tokens). Fail at startup instead: `if (!process.env.{{name}}) throw new Error("{{name}} is not set")`.',
      swallowedFailure:
        'This catch block turns any failure of the awaited call into `{{value}}`. Callers cannot tell "no data" from "the request failed", and the error is never logged. Log and rethrow, or return an explicit error state the caller must handle.',
      logAndContinue:
        'This catch block only reports the failure with `console.{{method}}` and carries on as if the awaited call had worked. In production nobody reads that output, so the failure is silent. Rethrow with context (`throw new Error("...", { cause: err })`), or log it as an error and return an explicit error state.',
      catchContinue:
        "This catch block skips the item silently when the awaited call fails. The loop finishes as if every item had worked, and nobody learns how many failed or why. Collect the failures and report or rethrow them after the loop, or at least log each one as an error.",
    },
  },
  create(context) {
    const [options = {}] = context.options as readonly NoSilentFallbackOptions[];
    const filename = context.physicalFilename || context.filename;
    if (isNonProductionFile(filename) || TEST_CONFIG_FILE.test(filename)) return {};

    function reportSecretFallback(node: TSESTree.Node, name: string, value: string): void {
      if (value.trim() === "" || NON_SECRET_VALUE.test(value.trim())) return;
      if (isGuardedByEnvironmentCheck(node)) return;
      context.report({
        node,
        messageId: "hardcodedSecretFallback",
        data: { name, value: displayValue(value) },
      });
    }

    return {
      LogicalExpression(node): void {
        if (node.operator !== "||" && node.operator !== "??") return;
        // Only the outermost expression of a chain carries the final fallback.
        if (
          node.parent.type === "LogicalExpression" &&
          node.parent.left === node &&
          node.parent.operator === node.operator
        ) {
          return;
        }
        const value = getStaticString(node.right);
        if (value === null) return;

        const secretName = collectPrimaryOperands(node)
          .map((operand) => getEnvAccess(operand))
          .find((access) => access !== null && isGenericSecretEnvName(access.name))?.name;
        if (!secretName) return;

        reportSecretFallback(node, secretName, value);
      },

      // process.env.JWT_SECRET ? process.env.JWT_SECRET : 'dev-secret'
      ConditionalExpression(node): void {
        const tested = getEnvAccess(node.test);
        const used = getEnvAccess(node.consequent);
        if (!tested || !used || tested.name !== used.name || !isGenericSecretEnvName(tested.name))
          return;
        const value = getStaticString(node.alternate);
        if (value === null) return;
        reportSecretFallback(node, tested.name, value);
      },

      // const { JWT_SECRET = 'dev-secret' } = process.env;
      VariableDeclarator(node): void {
        if (!node.init || node.id.type !== "ObjectPattern") return;
        if (!isProcessEnv(node.init) && !isImportMetaEnv(node.init)) return;
        for (const property of node.id.properties) {
          if (property.type !== "Property") continue;
          if (property.value.type !== "AssignmentPattern") continue;
          if (property.key.type !== "Identifier") continue;
          const name = property.key.name;
          if (!isGenericSecretEnvName(name)) continue;
          const value = getStaticString(property.value.right);
          if (value === null) continue;
          reportSecretFallback(property, name, value);
        }
      },

      CatchClause(node): void {
        const statements = node.body.body;
        if (statements.length === 0) return; // no-empty-catch reports empty catches
        // A comment in the catch documents that the fallback is deliberate.
        if (context.sourceCode.getCommentsInside(node.body).length > 0) return;
        // Only failures of awaited I/O: synchronous safe-parse helpers return defaults by design.
        const tryStatement = node.parent;
        if (tryStatement.type !== "TryStatement" || !containsAwait(tryStatement.block)) return;

        const only = statements.length === 1 ? statements[0] : null;
        if (only?.type === "ReturnStatement") {
          const value =
            emptyCollection(only.argument) ??
            (options.checkNullishReturns ? nullishReturn(only) : null);
          if (value) context.report({ node: only, messageId: "swallowedFailure", data: { value } });
          return;
        }
        if (only?.type === "ContinueStatement") {
          if (options.checkCatchContinue)
            context.report({ node: only, messageId: "catchContinue" });
          return;
        }
        if (options.checkLogAndContinue) {
          const methods = statements.map(lowLevelConsoleCall);
          if (methods.every((m): m is string => m !== null)) {
            context.report({
              node: statements[0],
              messageId: "logAndContinue",
              data: { method: methods[0] },
            });
          }
        }
      },
    };
  },
});

export default noSilentFallback;
