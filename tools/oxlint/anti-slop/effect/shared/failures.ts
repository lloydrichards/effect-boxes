import type { ESTree, SourceCode } from "@oxlint/plugins";
import { effectMethod } from "./effect-method.ts";
import {
  keyName,
  isFunction,
  returnedExpressions,
  resolveIdentifier,
  type FunctionNode,
} from "./effect-modules.ts";
import { resolveValue, staticField, selection } from "./static-fields.ts";
import { resolveConst } from "./static-values.ts";
import { isStringLiteral, propertyName } from "./tagged-values.ts";

export const narrowingOperators = new Set([
  "mapError",
  "catch",
  "catchAll",
  "catchCause",
  "orElse",
  "catchTag",
  "catchTags",
  "catchIf",
  "catchFilter",
  "catchReason",
  "catchReasons",
]);

// Collect possible names, then let staticField determine the winning write.
function caseKeys(
  source: SourceCode,
  value: ESTree.Expression,
  keys = new Set<string>(),
  seen = new Set<ESTree.Node>(),
) {
  const object = resolveConst(source, value);
  if (object.type !== "ObjectExpression" || seen.has(object)) return keys;
  seen.add(object);
  for (const p of object.properties) {
    if (p.type === "SpreadElement") caseKeys(source, p.argument, keys, seen);
    else {
      const key = propertyName(p);
      if (key) keys.add(key);
    }
  }
  return keys;
}

export function localFunction(
  source: SourceCode,
  arg: ESTree.Argument | null | undefined,
) {
  if (!arg || arg.type === "SpreadElement") return;
  const value = resolveValue(source, arg);
  if (isFunction(value)) return value;
  if (value.type !== "Identifier") return;
  const binding = resolveIdentifier(source, value);
  const fn = binding?.defs[0]?.node;
  if (
    fn?.type === "FunctionDeclaration" &&
    !binding?.references.some((ref) => ref.isWrite())
  )
    return fn;
}

export function selectors(
  source: SourceCode,
  arg: ESTree.Argument | null | undefined,
): string[] {
  if (!arg || arg.type === "SpreadElement") return [];
  const tag = resolveConst(source, arg);
  if (isStringLiteral(tag)) return [tag.value];
  if (tag.type !== "ArrayExpression") return [];
  const values = tag.elements.map((element) =>
    element && element.type !== "SpreadElement"
      ? resolveConst(source, element)
      : null,
  );
  return values.every(isStringLiteral) ? values.map((v) => v.value) : [];
}

// Tagged operators can also have an optional fallback after the primary handler.
export function* handlers(
  source: SourceCode,
  call: ESTree.CallExpression,
  method: string,
): Generator<{ fn: FunctionNode; tags: string[] }> {
  const args = call.arguments;
  if (method === "try" || method === "tryPromise") {
    const first = args[0];
    if (!first || first.type === "SpreadElement") return;
    const fn = localFunction(
      source,
      staticField(source, first, "catch", call.range[0]),
    );
    if (fn) yield { fn, tags: [] };
    return;
  }
  if (!narrowingOperators.has(method) && method !== "failSync") return;
  const cases = method === "catchTags" || method === "catchReasons";
  // Both reason callbacks handle the same outer tag, even if the primary
  // callback or case map is imported and its body is unavailable.
  const reason = method === "catchReason" || method === "catchReasons";
  const dataFirst =
    (method === "catchReason" &&
      (args.length === 5 ||
        (args.length === 4 && selectors(source, args[2]).length > 0))) ||
    (method === "catchReasons" && selectors(source, args[1]).length > 0);
  const tags = reason ? selectors(source, args[dataFirst ? 1 : 0]) : [];
  for (const arg of args.slice(method.startsWith("catch") ? -2 : -1)) {
    if (arg.type === "SpreadElement") continue;
    const value = resolveValue(source, arg);
    const fn = localFunction(source, value);
    const index = args.indexOf(arg);
    if (fn) {
      yield {
        fn,
        tags: method === "catchTag" ? selectors(source, args[index - 1]) : tags,
      };
    } else if (cases && value.type === "ObjectExpression") {
      for (const key of caseKeys(source, value)) {
        const handler = localFunction(
          source,
          staticField(source, value, key, call.range[0]),
        );
        if (handler)
          yield { fn: handler, tags: method === "catchTags" ? [key] : tags };
      }
    }
  }
}

export function* failureValues(
  source: SourceCode,
  call: ESTree.CallExpression,
) {
  const method = effectMethod(source, resolveConst(source, call.callee));
  if (!method) return;
  const first = call.arguments[0];
  if (method === "fail" && first && first.type !== "SpreadElement")
    yield { value: first, parameters: [] };
  for (const { fn } of handlers(source, call, method)) {
    const parameters = fn.params.slice(
      0,
      method === "catchReason" || method === "catchReasons" ? 2 : 1,
    );
    for (const value of returnedExpressions(fn)) yield { value, parameters };
  }
}

export function parameterField(
  source: SourceCode,
  expression: ESTree.Expression,
  parameters: readonly ESTree.Node[],
) {
  const value = resolveValue(source, expression);
  const field = selection(source, value);
  if (field) {
    const obj = resolveConst(source, field.object);
    if (
      obj.type === "Identifier" &&
      parameters.some(
        (p) =>
          p.type === "Identifier" &&
          resolveIdentifier(source, obj)?.identifiers.includes(p),
      )
    )
      return field.key;
  }
  if (value.type !== "Identifier") return;
  const binding = resolveIdentifier(source, value);
  for (const parameter of parameters) {
    if (parameter.type !== "ObjectPattern") continue;
    for (const p of parameter.properties) {
      if (
        p.type === "Property" &&
        (!p.computed || p.key.type === "Literal") &&
        p.value.type === "Identifier" &&
        binding?.identifiers.includes(p.value)
      )
        return keyName(p.key);
    }
  }
}

export function stringFailure(
  source: SourceCode,
  expression: ESTree.Expression,
  parameters: readonly ESTree.Node[],
): boolean {
  const value = resolveValue(source, expression);
  if (isStringLiteral(value) || value.type === "TemplateLiteral") return true;
  if (!parameters.length) return false;
  const message = (arg: ESTree.Expression) =>
    parameterField(source, arg, parameters) === "message";
  if (value.type !== "CallExpression") return message(value);
  const method = effectMethod(source, resolveConst(source, value.callee));
  const payload = value.arguments[0];
  if (!payload || payload.type === "SpreadElement") return false;
  if (method === "fail") return message(payload);
  const lazy = method === "failSync" && localFunction(source, payload);
  return !!lazy && returnedExpressions(lazy).some(message);
}
