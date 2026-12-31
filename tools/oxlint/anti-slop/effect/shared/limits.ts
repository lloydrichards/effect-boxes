import type { ESTree, SourceCode } from "@oxlint/plugins";
import { keyName, resolveIdentifier } from "./effect-modules.ts";
import { resolveConst } from "./static-values.ts";

export function unlimited(
  source: SourceCode,
  value: ESTree.Expression,
  implicit: boolean,
  seen = new Set<ESTree.Node>(),
): boolean {
  if (seen.has(value)) return false;
  seen.add(value);
  switch (value.type) {
    case "TemplateLiteral":
      return (
        value.expressions.length === 0 &&
        value.quasis[0].value.cooked === "unbounded"
      );
    case "Literal":
      return (
        value.value === "unbounded" ||
        value.value === Infinity ||
        (implicit && value.value === null)
      );
    case "Identifier":
      return (
        (value.name === "Infinity" ||
          (implicit && value.name === "undefined")) &&
        !resolveIdentifier(source, value)?.defs.length
      );
    case "MemberExpression":
      return (
        value.object.type === "Identifier" &&
        value.object.name === "Number" &&
        !resolveIdentifier(source, value.object)?.defs.length &&
        keyName(value.property) === "POSITIVE_INFINITY" &&
        (!value.computed || value.property.type === "Literal")
      );
    case "UnaryExpression":
      return (
        (implicit && value.operator === "void") ||
        (value.operator === "+" &&
          unlimited(source, resolveConst(source, value.argument), false, seen))
      );
    case "ConditionalExpression":
      return (
        unlimited(
          source,
          resolveConst(source, value.consequent),
          implicit,
          seen,
        ) ||
        unlimited(source, resolveConst(source, value.alternate), implicit, seen)
      );
    default:
      return false;
  }
}
