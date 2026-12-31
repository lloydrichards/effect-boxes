import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { effectMethod, isEffectPipe, memberName } from "./effect-method.ts";
import { pipeReceiver } from "./effect-modules.ts";
import { fixedCollection, usesLengthOf } from "./fixed-collection.ts";
import { unlimited } from "./limits.ts";
import { resolveValue, staticField } from "./static-fields.ts";
import { resolveConst, wrapped } from "./static-values.ts";

const traversals = new Set([
  "forEach",
  "filter",
  "filterMapEffect",
  "partition",
  "validate",
]);
const streams = new Set([
  "mapEffect",
  "flatMap",
  "flatten",
  "flattenEffect",
  "bind",
  "bindEffect",
  "partitionEffect",
  "switchMap",
  "tap",
  "tapBoth",
]);

// Only the first step is known to operate on the original input.
function pipedInput(source: SourceCode, call: ESTree.CallExpression) {
  const step = wrapped(call);
  const parent = step.parent;
  if (parent?.type !== "CallExpression") return;
  if (parent.callee === step) return parent.arguments[0];
  if (parent.arguments[0] === step) return pipeReceiver(parent) ?? undefined;
  if (
    parent.arguments[1] === step &&
    isEffectPipe(source, resolveConst(source, parent.callee))
  )
    return parent.arguments[0];
}

function streamInput(source: SourceCode, call: ESTree.CallExpression) {
  const first = pipedInput(source, call) ?? call.arguments[0];
  if (!first || first.type === "SpreadElement") return;
  const origin = resolveConst(source, first);
  if (origin.type !== "CallExpression") return;
  const factory = effectMethod(
    source,
    resolveConst(source, origin.callee),
    "Stream",
  );
  if (factory === "fromIterable" || factory === "fromArray")
    return origin.arguments[0];
}

function concurrency(source: SourceCode, call: ESTree.CallExpression) {
  if (call.arguments.length < 1) return;
  const callee = resolveConst(source, call.callee);
  const method = effectMethod(source, callee);
  let input: ESTree.Argument | undefined;

  if (method === "all" && call.arguments.length === 2)
    input = call.arguments[0];
  else if (method && traversals.has(method) && call.arguments.length >= 2) {
    input =
      call.arguments.length === 3
        ? call.arguments[0]
        : pipedInput(source, call);
  } else if (method === "replicateEffect") {
    const count = call.arguments.at(-2);
    if (!count || count.type === "SpreadElement") return;
    const n = resolveValue(source, count);
    if (n.type === "Literal" && Number.isSafeInteger(n.value)) return;
    if (n.type === "MemberExpression" && memberName(n) === "length")
      input = n.object;
  } else {
    const stream = effectMethod(source, callee, "Stream");
    if (stream === "mergeAll") {
      input =
        call.arguments.length === 2
          ? call.arguments[0]
          : pipedInput(source, call);
    } else {
      if (!stream || !streams.has(stream)) return;
      input = streamInput(source, call);
    }
  }

  const options = call.arguments.at(-1);
  if (!options || options.type === "SpreadElement") return;
  const limit = staticField(source, options, "concurrency", call.range[0]);
  if (
    !limit ||
    fixedCollection(source, input, {
      record: method === "all",
      deferred: !method,
    })
  )
    return;
  const value = resolveValue(source, limit);
  if (unlimited(source, value, false)) return "unbounded";
  if (
    input &&
    input.type !== "SpreadElement" &&
    value.type === "MemberExpression" &&
    memberName(value) === "length" &&
    usesLengthOf(source, input, value.object)
  )
    return "input";
}

export function concurrencyRule(kind: "unbounded" | "input") {
  return defineRule({
    meta: {
      type: "problem",
      messages: {
        unbounded:
          "Bound concurrency for a collection or stream that can grow. Use a finite concurrency value.",
        input:
          "Concurrency grows with the input. Use a fixed limit or omit concurrency for sequential work.",
      },
    },
    createOnce(context) {
      return {
        CallExpression(call) {
          if (concurrency(context.sourceCode, call) === kind)
            context.report({ node: call, messageId: kind });
        },
      };
    },
  });
}
