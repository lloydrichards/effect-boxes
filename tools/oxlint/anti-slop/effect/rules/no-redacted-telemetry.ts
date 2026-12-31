import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { failureValues } from "../shared/failures.ts";
import {
  effectMethod,
  isEffectPipe,
} from "../shared/effect-method.ts";
import { selection, resolveValue } from "../shared/static-fields.ts";
import {
  keyName,
  pipeReceiver,
  resolveIdentifier,
  isFunction,
  returnedExpressions,
} from "../shared/effect-modules.ts";
import { resolveConst } from "../shared/static-values.ts";

const telemetry = new Set([
  "log",
  "logInfo",
  "logDebug",
  "logTrace",
  "logError",
  "logFatal",
  "logWarning",
  "annotateLogs",
  "annotateLogsScoped",
  "withLogSpan",
  "annotateCurrentSpan",
  "annotateSpans",
  "linkSpans",
  "useSpan",
  "makeSpan",
  "makeSpanScoped",
  "withSpan",
  "withSpanScoped",
  "fn",
]);

function spanWrite(source: SourceCode, fn: ESTree.Expression) {
  const field = selection(source, fn);
  if (!field || (field.key !== "attribute" && field.key !== "event"))
    return false;
  const span = resolveConst(source, field.object);
  if (span.type === "YieldExpression" && span.delegate && span.argument) {
    const effect = resolveConst(source, span.argument);
    if (effect.type !== "CallExpression")
      return effectMethod(source, effect) === "currentSpan";
    const factory = effectMethod(source, effect.callee);
    return factory === "makeSpan" || factory === "makeSpanScoped";
  }
  if (span.type !== "Identifier") return false;
  const def = resolveIdentifier(source, span)?.defs[0];
  if (
    def?.type !== "Parameter" ||
    !isFunction(def.node) ||
    def.node.params[0] !== def.name
  )
    return false;
  const parent = def.node.parent;
  return (
    parent?.type === "CallExpression" &&
    effectMethod(source, resolveConst(source, parent.callee)) === "useSpan"
  );
}

function isTelemetry(source: SourceCode, expression: ESTree.Expression) {
  const fn = resolveConst(source, expression);
  if (fn.type === "CallExpression") {
    return (
      effectMethod(source, resolveConst(source, fn.callee)) === "logWithLevel"
    );
  }
  return telemetry.has(effectMethod(source, fn) ?? "") || spanWrite(source, fn);
}

const bodies = new Set([
  "text",
  "html",
  "htmlStream",
  "json",
  "jsonUnsafe",
  "urlParams",
  "raw",
  "uint8Array",
]);

function responseBody(source: SourceCode, fn: ESTree.Expression) {
  return fn.type === "CallExpression"
    ? effectMethod(
        source,
        resolveConst(source, fn.callee),
        "http/HttpServerResponse",
      ) === "schemaJson"
    : bodies.has(effectMethod(source, fn, "http/HttpServerResponse") ?? "");
}

function sink(source: SourceCode, fn: ESTree.Expression) {
  if (isTelemetry(source, fn)) return "leak";
  if (responseBody(source, fn)) return "response";
  const field = selection(source, fn);
  if (field?.key === "make") {
    const error = taggedError(source, field.object);
    if (
      error &&
      !error.body.body.some(
        (member) =>
          "static" in member &&
          member.static &&
          "key" in member &&
          keyName(member.key) === "make",
      )
    )
      return "failure";
  }
  const method = effectMethod(source, fn);
  if (method === "fail" || method === "die" || method === "failCause")
    return "failure";
}

function taggedError(source: SourceCode, callee: ESTree.Expression) {
  const name = resolveConst(source, callee);
  if (name.type !== "Identifier") return false;
  const declaration = resolveIdentifier(source, name)?.defs[0]?.node;
  if (declaration?.type !== "ClassDeclaration") return false;
  const base = declaration.superClass;
  if (base?.type !== "CallExpression") return false;
  const fn = base.callee;
  return (
    (effectMethod(source, fn, "Data") === "TaggedError" ||
      (fn.type === "CallExpression" &&
        effectMethod(source, fn.callee, "Schema") === "TaggedError")) &&
    declaration
  );
}

function copiesFailure(source: SourceCode, callee: ESTree.Expression) {
  if (callee.type === "Identifier" && callee.name === "Error")
    return !resolveIdentifier(source, callee)?.defs.length;
  const ctor = effectMethod(source, callee, "Cause");
  if (ctor && causeConstructors.has(ctor)) return true;
  const field = selection(source, callee);
  if (field?.key !== "make") return false;
  const schema = resolveConst(source, field.object);
  return (
    schema.type === "CallExpression" &&
    effectMethod(source, resolveConst(source, schema.callee), "Schema") ===
      "TaggedStruct"
  );
}

const causeConstructors = new Set([
  "fail",
  "die",
  "combine",
  "fromReasons",
  "makeFailReason",
  "makeDieReason",
]);

// Follow values copied into the output. A check, a length or a callback containing
// an adapter call does not by itself put the underlying value into the event.
function exposed(
  source: SourceCode,
  argument: ESTree.Argument,
  failure = false,
): boolean {
  const seen = new Set<ESTree.Node>();
  const inspect = (item: ESTree.Argument | null): boolean => {
    if (!item) return false;
    const node = resolveValue(
      source,
      item.type === "SpreadElement" ? item.argument : item,
    );
    if (seen.has(node)) return false;
    seen.add(node);
    switch (node.type) {
      case "NewExpression":
        // Local tagged errors are checked once at construction.
        return (
          failure &&
          !taggedError(source, node.callee) &&
          node.arguments.some(inspect)
        );
      case "CallExpression": {
        const callee = resolveConst(source, node.callee);
        if (effectMethod(source, callee, "Redacted") === "value") return true;
        if (failure && copiesFailure(source, callee))
          return node.arguments.some(inspect);
        const last = node.arguments.at(-1);
        return (
          (pipeReceiver(node) !== null || isEffectPipe(source, callee)) &&
          !!last &&
          last.type !== "SpreadElement" &&
          effectMethod(source, resolveConst(source, last), "Redacted") ===
            "value"
        );
      }
      case "ArrayExpression":
        return node.elements.some(inspect);
      case "ObjectExpression":
        return node.properties.some((p) =>
          p.type === "SpreadElement"
            ? inspect(p)
            : (p.computed &&
                p.key.type !== "PrivateIdentifier" &&
                inspect(p.key)) ||
              inspect(p.value),
        );
      case "TemplateLiteral":
        return node.expressions.some(inspect);
      case "ConditionalExpression":
        return inspect(node.consequent) || inspect(node.alternate);
      case "LogicalExpression":
        return inspect(node.left) || inspect(node.right);
      case "BinaryExpression":
        return (
          node.operator === "+" && (inspect(node.left) || inspect(node.right))
        );
      default:
        return false;
    }
  };
  return inspect(argument);
}

export const noRedactedTelemetry = defineRule({
  meta: {
    type: "problem",
    messages: {
      failure:
        "Redacted.value exposes a secret in a failure. Keep the redacted wrapper or omit the value.",
      response:
        "Redacted.value exposes a secret in a response. Return a public message or status instead.",
      leak: "Redacted.value exposes a secret in telemetry. Omit the value or log a non-sensitive status.",
    },
  },
  createOnce(context) {
    return {
      TaggedTemplateExpression(node) {
        const source = context.sourceCode;
        const tag = effectMethod(
          source,
          resolveConst(source, node.tag),
          "http/HttpServerResponse",
        );
        if (
          (tag === "html" || tag === "htmlStream") &&
          node.quasi.expressions.some((arg) => exposed(source, arg))
        )
          context.report({ node, messageId: "response" });
      },
      NewExpression(node) {
        const source = context.sourceCode;
        if (
          taggedError(source, node.callee) &&
          node.arguments.some((arg) => exposed(source, arg, true))
        )
          context.report({ node, messageId: "failure" });
      },
      YieldExpression(node) {
        if (!node.delegate || !node.argument) return;
        const source = context.sourceCode;
        const value = resolveValue(source, node.argument);
        if (value.type === "NewExpression" && exposed(source, value, true))
          context.report({ node, messageId: "failure" });
      },
      CallExpression(node) {
        const source = context.sourceCode;
        const receiver = pipeReceiver(node);
        if (
          receiver ||
          isEffectPipe(source, resolveConst(source, node.callee))
        ) {
          const [input, ...steps] = receiver
            ? [receiver, ...node.arguments]
            : node.arguments;
          let unwrapped = false;
          for (const [index, step] of steps.entries()) {
            if (!step || step.type === "SpreadElement") break;
            const fn = resolveConst(source, step);
            const messageId = sink(source, fn);
            if (
              messageId &&
              (unwrapped ||
                (index === 0 &&
                  input &&
                  exposed(source, input, messageId === "failure")))
            )
              context.report({ node: step, messageId });
            unwrapped = effectMethod(source, fn, "Redacted") === "value";
          }
          return;
        }
        const fn = resolveConst(source, node.callee);
        if (effectMethod(source, fn) === "failCauseSync") {
          const first = node.arguments[0];
          if (!first || first.type === "SpreadElement") return;
          const lazy = resolveValue(source, first);
          if (
            isFunction(lazy) &&
            returnedExpressions(lazy).some((v) => exposed(source, v, true))
          )
            context.report({ node, messageId: "failure" });
          return;
        }
        const messageId = sink(source, fn);
        if (!messageId) {
          for (const { value } of failureValues(source, node)) {
            if (exposed(source, value, true))
              context.report({ node: value, messageId: "failure" });
          }
          return;
        }
        // Response options may contain intentional authentication cookies.
        const args =
          messageId === "response" && responseBody(source, fn)
            ? node.arguments.slice(0, 1)
            : node.arguments;
        for (const arg of args) {
          if (exposed(source, arg, messageId === "failure"))
            context.report({ node: arg, messageId });
        }
      },
    };
  },
});
