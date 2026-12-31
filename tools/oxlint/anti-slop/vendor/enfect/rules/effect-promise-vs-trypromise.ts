import { defineRule } from "@oxlint/plugins";
import { effectMethod } from "../../../effect/shared/effect-method.ts";

const message =
  "Prefer `Effect.tryPromise` over `Effect.promise`. `tryPromise` captures rejections in the typed error channel via a `catch` handler, while `promise` treats rejections as defects. (EF-22)";

export default defineRule({
  meta: {
    type: "suggestion",
    docs: { description: message },
    messages: { promise: message },
  },
  createOnce(context) {
    return {
      MemberExpression(node) {
        if (effectMethod(context.sourceCode, node) === "promise") {
          context.report({ node, messageId: "promise" });
        }
      },
      CallExpression({ callee }) {
        if (callee.type === "Identifier" && effectMethod(context.sourceCode, callee) === "promise") {
          context.report({ node: callee, messageId: "promise" });
        }
      },
    };
  },
});
