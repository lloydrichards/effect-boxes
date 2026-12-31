import type { Definition, ESTree } from "@oxlint/plugins";
import * as Option from "effect/Option";

import { Scope } from "../runtime/index.ts";
import type { RuleContext } from "../runtime/index.ts";

export const importedNamespaces = (
  node: ESTree.ImportDeclaration,
  exportName: string,
  directModule: string,
): ReadonlyArray<string> => {
  const source = node.source.value;
  if (source !== "effect" && source !== directModule) return [];

  const namespaces: Array<string> = [];
  for (const specifier of node.specifiers) {
    if (specifier.type === "ImportNamespaceSpecifier" && source === directModule) {
      namespaces.push(specifier.local.name);
      continue;
    }
    if (
      specifier.type === "ImportSpecifier" &&
      source === "effect" &&
      specifier.imported.type === "Identifier" &&
      specifier.imported.name === exportName
    ) {
      namespaces.push(specifier.local.name);
    }
  }
  return namespaces;
};

/** Whether a definition is an import from the effect package, one of its subpaths, or an @effect package. */
const isEffectImportBinding = (definition: Definition): boolean =>
  definition.type === "ImportBinding" &&
  definition.parent?.type === "ImportDeclaration" &&
  isEffectPackageImport(definition.parent);

/**
 * The namespace names that mean effect's module where `node` is read: a name
 * bound nowhere (the ambient default), or one imported from an effect package.
 * A local declaration or an import from any other module shadows the name.
 */
export const visibleNamespaces = (
  ctx: RuleContext["Service"],
  node: ESTree.Node,
  namespaces: ReadonlySet<string>,
): ReadonlySet<string> =>
  new Set(
    [...namespaces].filter((namespace) =>
      Option.match(Scope.findVariableUp(ctx.sourceCode.getScope(node), namespace), {
        onNone: () => true,
        onSome: (variable) => variable.defs.some(isEffectImportBinding),
      }),
    ),
  );

export const isStaticMember = (
  node: ESTree.Expression,
  namespaces: ReadonlySet<string>,
  property: string,
): node is ESTree.MemberExpression =>
  node.type === "MemberExpression" &&
  !node.computed &&
  node.object.type === "Identifier" &&
  namespaces.has(node.object.name) &&
  node.property.type === "Identifier" &&
  node.property.name === property;

export const isStaticCall = (
  node: ESTree.Expression,
  namespaces: ReadonlySet<string>,
  property: string,
): node is ESTree.CallExpression =>
  node.type === "CallExpression" &&
  node.callee.type !== "Super" &&
  isStaticMember(node.callee, namespaces, property);

/** Whether an import loads the effect package, one of its subpaths, or an @effect package. */
export const isEffectPackageImport = (node: ESTree.ImportDeclaration): boolean => {
  const source = node.source.value;
  return source === "effect" || source.startsWith("effect/") || source.startsWith("@effect/");
};
