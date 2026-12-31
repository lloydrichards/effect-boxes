import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { effectMethod } from "../shared/effect-method.ts";
import { resolveConst } from "../shared/static-values.ts";

// Effect.setContext replaces the execution context, which can be intentional
// when the lifetime of a resource belongs to a different scope.
function providesContext(source: SourceCode, callee: ESTree.Expression): boolean {
  const fn = resolveConst(source, callee);
  for (const module of ["Effect", "Stream"]) {
    const name = effectMethod(source, fn, module);
    if (name === "provide" || name === "provideContext") return true;
  }
  return effectMethod(source, fn, "Layer") === "succeedContext";
}

function captured(source: SourceCode, argument: ESTree.Argument): boolean {
  if (argument.type === "SpreadElement") return false;
  const value = resolveConst(source, argument);
  if (value.type !== "YieldExpression" || !value.delegate || !value.argument) return false;
  const capture = resolveConst(source, value.argument);
  return capture.type === "CallExpression" &&
    effectMethod(source, resolveConst(source, capture.callee)) === "context";
}

export const preferYieldServiceRule = defineRule({
  meta: {
    type: "problem",
    messages: {
      reprovidedContext:
        "Yield the services you need instead of passing a captured Effect.context() into a nested operation.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    return {
      CallExpression(node) {
        // Stream.provide accepts trailing options in both direct and curried calls.
        const argument = node.arguments.slice(0, 2).find((arg) => captured(source, arg));
        if (argument && providesContext(source, node.callee)) {
          context.report({ node: argument, messageId: "reprovidedContext" });
        }
      },
    };
  },
});
