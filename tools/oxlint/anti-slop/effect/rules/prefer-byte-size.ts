import { defineRule, type ESTree } from "@oxlint/plugins";

function quantity(node: ESTree.Expression): number | undefined {
  if (node.type === "Literal" && typeof node.value === "number") return node.value;
  if (node.type !== "BinaryExpression" || node.operator !== "*") return;
  const left = quantity(node.left);
  const right = quantity(node.right);
  if (left !== undefined && right !== undefined) return left * right;
}

export const preferByteSize = defineRule({
  meta: {
    type: "suggestion",
    messages: { units: "Use Effect ByteSize to distinguish decimal and binary byte limits." },
  },
  createOnce(context) {
    return {
      VariableDeclarator({ id, init }) {
        if (!init || id.type !== "Identifier" || !/^(?:max|min|limit).*Bytes(?:[A-Z]|$)/u.test(id.name)) return;
        const bytes = quantity(init);
        if (bytes && (bytes % 1000 === 0 || bytes % 1024 === 0))
          context.report({ node: init, messageId: "units" });
      },
    };
  },
});
