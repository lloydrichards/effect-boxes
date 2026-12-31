import type { ESTree, SourceCode } from "@oxlint/plugins";

import { resolveVariable } from "../../shared/scope.ts";
import { isStringLiteral } from "./tagged-values.ts";
import { selection } from "./static-fields.ts";
import { resolveConst } from "./static-values.ts";

const importBinding = (sourceCode: SourceCode, node: ESTree.Expression) => {
  if (node.type !== "Identifier") return undefined;
  const binding = resolveVariable(sourceCode, node)?.defs[0];

  if (binding?.type !== "ImportBinding" || binding.parent?.type !== "ImportDeclaration") {
    return undefined;
  }

  if (binding.parent.importKind === "type" ||
    (binding.node.type === "ImportSpecifier" && binding.node.importKind === "type")) return undefined;
  return { source: binding.parent.source.value, specifier: binding.node };
};

const importedName = (specifier: ESTree.Node) => {
  if (specifier.type !== "ImportSpecifier") return undefined;
  const { imported } = specifier;

  return imported.type === "Literal" ? imported.value : imported.name;
};

export const memberName = (member: ESTree.MemberExpression) => {
  if (member.computed) {
    return isStringLiteral(member.property) ? member.property.value : undefined;
  }

  return member.property.type === "Identifier" ? member.property.name : undefined;
};

const modulePath = (name: string) => name.startsWith("@effect/") ? name : "effect/" + name;

export const isEffectModule = (
  sourceCode: SourceCode,
  expression: ESTree.Expression,
  moduleName: string,
) => {
  const path = modulePath(moduleName);
  const split = path.lastIndexOf("/");
  const barrel = path.slice(0, split);
  const name = path.slice(split + 1);
  if (expression.type === "MemberExpression" && memberName(expression) === name) {
    const binding = importBinding(sourceCode, expression.object);

    return binding?.source === barrel && binding.specifier.type === "ImportNamespaceSpecifier";
  }

  const binding = importBinding(sourceCode, expression);

  return (
    (binding?.source === barrel && importedName(binding.specifier) === name) ||
    (binding?.source === path &&
      binding.specifier.type === "ImportNamespaceSpecifier")
  );
};

export const effectMethod = (
  sourceCode: SourceCode,
  callee: ESTree.Expression,
  moduleName = "Effect",
) => {
  const field = selection(sourceCode, callee);
  if (field && isEffectModule(sourceCode, resolveConst(sourceCode, field.object), moduleName)) {
    return field.key ?? undefined;
  }

  const binding = importBinding(sourceCode, callee);

  return binding?.source === modulePath(moduleName) ? importedName(binding.specifier) : undefined;
};

/** The data-first pipe function from the barrel or the Function module. */
export function isEffectPipe(source: SourceCode, callee: ESTree.Expression) {
  const binding = importBinding(source, callee);
  return (binding?.source === "effect" && importedName(binding.specifier) === "pipe")
    || effectMethod(source, callee, "Function") === "pipe";
}
