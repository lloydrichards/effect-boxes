import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";

import { effectMethod } from "../shared/effect-method.ts";
import { unlimited } from "../shared/limits.ts";
import { resolveValue, staticField } from "../shared/static-fields.ts";
import { resolveConst } from "../shared/static-values.ts";

export const noDetachedFiber = defineRule({
  meta: {
    type: "problem",
    messages: {
      detached:
        "Give this worker an owner. Use Effect.forkScoped, forkIn or forkChild so shutdown interrupts it.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(call) {
        const source = context.sourceCode;
        // A bare forkDetach can also be a pipe step or a higher-order callback.
        const detached = (value: ESTree.Expression) =>
          effectMethod(source, resolveConst(source, value)) === "forkDetach";

        if (detached(call.callee))
          context.report({ node: call, messageId: "detached" });
        for (const step of call.arguments) {
          if (step.type !== "SpreadElement" && detached(step))
            context.report({ node: step, messageId: "detached" });
        }
      },
    };
  },
});

const capacities = new Set([
  "bounded",
  "dropping",
  "sliding",
  "makeAtomicBounded",
]);
const buffers = new Set([
  "buffer",
  "bufferArray",
  "toQueue",
  "toQueueArray",
  "broadcast",
  "broadcastN",
  "share",
  "partition",
  "partitionQueue",
  "partitionEffect",
  "toPubSub",
  "toPubSubTake",
  "toPubSubArray",
]);

const replayBuffers = new Set([
  "broadcast",
  "broadcastN",
  "share",
  "toPubSub",
  "toPubSubTake",
  "toPubSubArray",
  "runIntoPubSub",
]);

// Only Queue.make and callback adapters default to an infinite queue.
function unbounded(
  source: SourceCode,
  arg: ESTree.Argument | undefined,
  field: "capacity" | "bufferSize" | "replay",
  implicit = false,
): boolean {
  if (!arg) return implicit;
  if (arg.type === "SpreadElement") return false;
  const options = resolveValue(source, arg);
  if (options.type !== "ObjectExpression") {
    if (
      field === "bufferSize" &&
      options.type === "Literal" &&
      typeof options.value === "boolean"
    )
      return true;
    return unlimited(source, options, implicit);
  }
  const limit = staticField(source, options, field, arg.range[0]);
  if (limit === null) return implicit;
  return !!limit && unlimited(source, resolveValue(source, limit), implicit);
}

export const noUnboundedBuffer = defineRule({
  meta: {
    type: "problem",
    messages: {
      buffer:
        "Set a finite capacity, callback bufferSize or replay limit and choose a backpressure strategy.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(call) {
        const source = context.sourceCode;
        const fn = resolveConst(source, call.callee);
        const queue = effectMethod(source, fn, "Queue");
        const pubsub = effectMethod(source, fn, "PubSub");
        const stream =
          effectMethod(source, fn, "Stream") ??
          effectMethod(source, fn, "Channel");
        const options = call.arguments.at(-1);
        const callback =
          stream === "callback" ||
          stream === "callbackArray" ||
          stream === "fromEventListener";
        const replay =
          capacities.has(pubsub ?? "") || replayBuffers.has(stream ?? "");
        const inspect =
          queue === "make" ||
          capacities.has(queue ?? pubsub ?? "") ||
          buffers.has(stream ?? "");

        if (
          queue === "unbounded" ||
          pubsub === "unbounded" ||
          pubsub === "makeAtomicUnbounded" ||
          (callback &&
            unbounded(
              source,
              call.arguments[stream === "fromEventListener" ? 2 : 1],
              "bufferSize",
              true,
            )) ||
          (replay && unbounded(source, options, "replay")) ||
          (inspect && unbounded(source, options, "capacity", queue === "make"))
        ) {
          context.report({ node: call, messageId: "buffer" });
        }
      },
    };
  },
});
