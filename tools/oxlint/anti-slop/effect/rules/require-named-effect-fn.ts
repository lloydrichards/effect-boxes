import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";

import { resolveVariable } from "../../shared/scope.ts";
import { resolveValue } from "../shared/static-fields.ts";
import { resolveConst } from "../shared/static-values.ts";
import { effectMethod } from "../shared/effect-method.ts";
import { isStringLiteral, propertyName } from "../shared/tagged-values.ts";

const isFunction = (node: ESTree.Node | null | undefined) =>
  node?.type === "FunctionExpression" || node?.type === "ArrowFunctionExpression";

const isBodyArgument = (sourceCode: SourceCode, node: ESTree.Argument) => {
  if (isFunction(node)) return true;

  if (node.type === "ObjectExpression") {
    return node.properties.some(
      (property) => property.type === "Property" && propertyName(property) === "self",
    );
  }

  if (node.type !== "Identifier") return false;
  const binding = resolveVariable(sourceCode, node)?.defs[0];
  return binding?.node.type === "FunctionDeclaration";
};

// An imported span constant can be shared by the producer and trace viewer.
const unqualified = (node: ESTree.Expression) => {
  const name = isStringLiteral(node) ? node.value
    : node.type === "TemplateLiteral" && node.expressions.length === 0
      ? node.quasis[0]?.value.cooked
      : undefined;

  return name != null && !/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+$/u.test(name);
};

export const requireNamedEffectFnRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Require a qualified span name on Effect.fn." },
    messages: {
      unnamed:
        'Give Effect.fn a span name such as Effect.fn("Owner.operation")(body), or use Effect.fnUntraced for a step that needs no span.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const first = node.arguments[0];
        if (!first || first.type === "SpreadElement") return;
        const source = context.sourceCode;
        if (effectMethod(source, resolveConst(source, node.callee)) !== "fn") return;

        const argument = resolveValue(source, first);

        if (isBodyArgument(source, argument) || unqualified(argument)) {
          context.report({ node: first, messageId: "unnamed" });
        }
      },
    };
  },
});
