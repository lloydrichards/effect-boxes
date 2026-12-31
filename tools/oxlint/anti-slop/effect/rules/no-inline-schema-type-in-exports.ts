import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";

import { resolveVariable } from "../../shared/scope.ts";
import { effectMethod } from "../shared/effect-method.ts";

const implementationNodes = new Set<ESTree.Node["type"]>([
  "BlockStatement",
  "CallExpression",
  "NewExpression",
  "TSAsExpression",
  "TSTypeAssertion",
  "TSSatisfiesExpression",
]);

const isExportedSignature = (node: ESTree.TSTypeQuery) => {
  for (let parent: ESTree.Node | null = node.parent; parent; parent = parent.parent) {
    if (implementationNodes.has(parent.type)) return false;

    if (parent.type === "MethodDefinition" || parent.type === "PropertyDefinition") {
      if (parent.key.type === "PrivateIdentifier") return false;
      if (parent.accessibility === "private" || parent.accessibility === "protected") return false;
    }

    if (parent.type === "ExportNamedDeclaration" || parent.type === "ExportDefaultDeclaration") {
      return true;
    }
  }

  return false;
};

const isLocalSchema = (sourceCode: SourceCode, identifier: ESTree.IdentifierReference) =>
  resolveVariable(sourceCode, identifier)?.defs.some(({ node }) => {
    if (node.type !== "VariableDeclarator" || node.init === null) return false;
    const expression = node.init.type === "CallExpression" ? node.init.callee : node.init;

    return effectMethod(sourceCode, expression, "Schema") !== undefined;
  }) === true;

export const noInlineSchemaTypeInExportsRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Use named schema types in exported signatures." },
    messages: {
      inline:
        "Use {{name}} in this exported signature. Define it once with type {{name}} = typeof {{name}}.Type.",
    },
  },
  createOnce(context) {
    return {
      TSTypeQuery(node) {
        const name = node.exprName;
        if (
          name.type !== "TSQualifiedName" ||
          name.right.name !== "Type" ||
          name.left.type !== "Identifier"
        )
          return;
        const identifier = name.left;
        const alias = node.parent;
        if (alias?.type === "TSTypeAliasDeclaration" && alias.id.name === identifier.name) return;
        if (!isExportedSignature(node) || !isLocalSchema(context.sourceCode, identifier)) return;

        context.report({ node, messageId: "inline", data: { name: identifier.name } });
      },
    };
  },
});
