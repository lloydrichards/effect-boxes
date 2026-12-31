import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { effectMethod, memberName } from "../shared/effect-method.ts";
import {
  resolveIdentifier,
  singleReturn,
  unwrapExpression,
  type FunctionNode,
} from "../shared/effect-modules.ts";
import { resolveConst } from "../shared/static-values.ts";
import { propertyName } from "../shared/tagged-values.ts";

const primitiveTypes = new Set([
  "TSStringKeyword",
  "TSNumberKeyword",
  "TSBigIntKeyword",
  "TSBooleanKeyword",
  "TSSymbolKeyword",
]);

function forwardsError(source: SourceCode, result: ESTree.Expression, parameter: string) {
  let error = unwrapExpression(result);
  if (error.type === "CallExpression") {
    const [arg] = error.arguments;
    if (
      !arg ||
      arg.type === "SpreadElement" ||
      error.arguments.length !== 1 ||
      effectMethod(source, resolveConst(source, error.callee)) !== "fail"
    )
      return false;
    error = unwrapExpression(arg);
  }
  if (error.type !== "NewExpression" || error.arguments.length !== 1) return false;
  const {
    callee,
    arguments: [input],
  } = error;
  const name =
    callee.type === "Identifier"
      ? callee.name
      : callee.type === "MemberExpression"
        ? memberName(callee)
        : undefined;
  if (!name?.endsWith("Error") || !input) return false;
  if (input.type === "Identifier") return input.name === parameter;
  if (input.type !== "ObjectExpression") return false;

  // Preserve translations that attach context or change the cause.
  let hasCause = false;
  for (const field of input.properties) {
    if (
      field.type !== "Property" ||
      field.computed ||
      field.value.type !== "Identifier" ||
      field.value.name !== parameter
    )
      return false;
    const key = propertyName(field);
    if (key !== "cause" && key !== "userMessage") return false;
    if (key === "cause") hasCause = true;
  }
  return hasCause;
}

export const noTrivialHelper = defineRule({
  meta: {
    type: "suggestion",
    messages: {
      identity: "This private helper returns its argument unchanged. Use the value directly.",
      inline:
        "Construct the error where it is yielded or mapped so callers can see its type and cause.",
    },
  },
  create(context) {
    const source = context.sourceCode;
    function check(fn: FunctionNode) {
      if (
        fn.async ||
        fn.generator ||
        fn.returnType ||
        fn.typeParameters ||
        !fn.body ||
        fn.params.length !== 1 ||
        fn.params[0]?.type !== "Identifier"
      )
        return;
      const declaration = fn.type === "FunctionDeclaration" ? fn : fn.parent;
      if (
        declaration?.type !== "FunctionDeclaration" &&
        (declaration?.type !== "VariableDeclarator" ||
          declaration.parent.type !== "VariableDeclaration" ||
          declaration.parent.kind !== "const")
      )
        return;
      const id = declaration.id;
      if (id?.type !== "Identifier" || id.typeAnnotation) return;
      const statement =
        declaration.type === "VariableDeclarator" ? declaration.parent : declaration;
      const exported =
        statement.parent?.type === "ExportNamedDeclaration" ||
        statement.parent?.type === "ExportDefaultDeclaration";
      if (exported && !/(^|[/\\])(examples|apps)[/\\]/.test(context.filename)) return;

      const result = singleReturn(fn);
      if (!result) return;
      const parameter = fn.params[0].name;
      const identity = result.type === "Identifier" && result.name === parameter;
      if (!identity && !forwardsError(source, result, parameter)) return;
      const binding = resolveIdentifier(source, id);
      if (binding?.defs.length !== 1) return;

      // An overload or a parameter type can supply contextual types to the caller.
      const annotation = fn.params[0].typeAnnotation?.typeAnnotation;
      if (identity && annotation && !primitiveTypes.has(annotation.type)) return;

      const uses = binding.references.filter((ref) => ref.isRead());
      if (uses.length > 3) return;
      for (const { identifier } of uses) {
        const parent = identifier.parent;
        if (parent?.type === "ExportSpecifier" || parent?.type === "ExportDefaultDeclaration")
          return;
        // A callback can need a function even when it passes the input through.
        if (
          identity &&
          (parent?.type !== "CallExpression" ||
            parent.callee !== identifier ||
            parent.arguments.length !== 1 ||
            parent.arguments[0]?.type === "SpreadElement")
        )
          return;
      }
      if (identity && (exported || uses.length === 0)) return;
      context.report({ node: id, messageId: identity ? "identity" : "inline" });
    }
    return {
      ArrowFunctionExpression: check,
      FunctionDeclaration: check,
      FunctionExpression: check,
    };
  },
});
