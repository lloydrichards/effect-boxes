import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { effectMethod, memberName, isEffectPipe, isEffectModule } from "../shared/effect-method.ts";
import {
  isFunction,
  keyName,
  resolveIdentifier,
  unwrapExpression,
  type FunctionNode,
} from "../shared/effect-modules.ts";
import { resolveConst } from "../shared/static-values.ts";

function serviceFactory(source: SourceCode, owner: ESTree.Class) {
  if (!owner.superClass) return;
  let base = unwrapExpression(owner.superClass);
  while (base.type === "CallExpression") {
    const factory = base;
    base = resolveConst(source, base.callee);
    if (effectMethod(source, base, "Context") === "Service") return factory;
  }
}

// A single return is important: a guard, metric or other statement before
// forwarding gives the static a distinct responsibility.
function expression(fn: FunctionNode) {
  if (fn.async || fn.generator || !fn.body) return;
  if (fn.body.type !== "BlockStatement") return fn.body;
  const [only, ...rest] = fn.body.body;
  if (!rest.length && only?.type === "ReturnStatement") return only.argument;
}

function serviceReference(source: SourceCode, owner: ESTree.Class, value: ESTree.Expression) {
  const ref = resolveConst(source, value);
  if (ref.type === "ThisExpression") return true;
  return (
    ref.type === "Identifier" &&
    resolveIdentifier(source, ref)?.defs.some((def) => def.node === owner)
  );
}

function serviceYield(source: SourceCode, owner: ESTree.Class, value: ESTree.Expression) {
  const ref = unwrapExpression(value);
  if (ref.type !== "YieldExpression" || !ref.delegate || !ref.argument) return false;
  // A nested generator has its own this.
  return (
    unwrapExpression(ref.argument).type !== "ThisExpression" &&
    serviceReference(source, owner, ref.argument)
  );
}

function forwardsArguments(
  source: SourceCode,
  call: ESTree.CallExpression,
  params: FunctionNode["params"],
) {
  if (call.arguments.length !== params.length) return false;
  return call.arguments.every((arg, i) => {
    const param = params[i];
    const spread = arg.type === "SpreadElement";
    if (spread !== (param.type === "RestElement")) return false;
    const binding = param.type === "RestElement" ? param.argument : param;
    const ref = unwrapExpression(spread ? arg.argument : arg);
    return (
      binding.type === "Identifier" &&
      ref.type === "Identifier" &&
      resolveIdentifier(source, ref)?.defs.some((def) => def.name === binding)
    );
  });
}

function callbackForward(source: SourceCode, arg: ESTree.Argument, params: FunctionNode["params"]) {
  if (!isFunction(arg) || arg.params.length !== 1) return false;
  const result = expression(arg);
  if (!result) return false;
  const call = unwrapExpression(result);
  if (call.type !== "CallExpression" || !forwardsArguments(source, call, params)) return false;
  const fn = unwrapExpression(call.callee);
  const [binding] = arg.params;
  if (binding.type === "Identifier") {
    return (
      fn.type === "MemberExpression" &&
      memberName(fn) !== undefined &&
      fn.object.type === "Identifier" &&
      fn.object.name === binding.name
    );
  }
  if (binding.type !== "ObjectPattern" || binding.properties.length !== 1) return false;
  const [property] = binding.properties;
  return (
    property.type === "Property" &&
    !property.computed &&
    property.value.type === "Identifier" &&
    fn.type === "Identifier" &&
    property.value.name === fn.name
  );
}

// A bare yield* can intentionally discard a result. Require one explicit
// operation signature whose Effect success type is void.
function voidOperation(source: SourceCode, owner: ESTree.Class, name: string) {
  const shape = serviceFactory(source, owner)?.typeArguments?.params[1];
  if (shape?.type !== "TSTypeLiteral") return false;
  const [member, ...overloads] = shape.members.filter((item) =>
    "key" in item && (!item.computed || item.key.type === "Literal") && keyName(item.key) === name
  );
  if (!member || overloads.length) return false;
  const signature = member.type === "TSPropertySignature" ? member.typeAnnotation?.typeAnnotation : member;
  if (signature?.type !== "TSFunctionType" && signature?.type !== "TSMethodSignature") return false;
  const result = signature.returnType?.typeAnnotation;
  if (result?.type !== "TSTypeReference" || result.typeArguments?.params[0]?.type !== "TSVoidKeyword")
    return false;
  const ref = result.typeName;
  return ref.type === "Identifier"
    ? effectMethod(source, ref) === "Effect"
    : ref.type === "TSQualifiedName" && ref.right.name === "Effect" &&
        ref.left.type === "Identifier" && isEffectModule(source, ref.left, "Effect");
}

function generatorForward(
  source: SourceCode,
  owner: ESTree.Class,
  gen: ESTree.Function,
  params: FunctionNode["params"],
) {
  const statements = gen.body?.body ?? [];
  if (statements.length < 1 || statements.length > 2) return false;
  const last = statements.at(-1);
  const value = last?.type === "ReturnStatement" ? last.argument :
    last?.type === "ExpressionStatement" ? last.expression : undefined;
  if (!value) return false;
  const result = unwrapExpression(value);
  if (result.type !== "YieldExpression" || !result.delegate || !result.argument) return false;
  const call = unwrapExpression(result.argument);
  if (
    call.type !== "CallExpression" ||
    !forwardsArguments(source, call, [...params, ...gen.params])
  )
    return false;
  const fn = unwrapExpression(call.callee);
  if (fn.type !== "MemberExpression") return false;
  const name = memberName(fn);
  if (name === undefined || (last?.type === "ExpressionStatement" && !voidOperation(source, owner, name)))
    return false;
  if (statements.length === 1) return serviceYield(source, owner, fn.object);
  const [first] = statements;
  if (first.type !== "VariableDeclaration" || first.declarations.length !== 1) return false;
  const [binding] = first.declarations;
  return (
    binding.id.type === "Identifier" &&
    fn.object.type === "Identifier" &&
    fn.object.name === binding.id.name &&
    !!binding.init &&
    serviceYield(source, owner, binding.init)
  );
}

const chain = (method: string | undefined) => method === "flatMap" || method === "andThen";

function pipedForward(source: SourceCode, step: ESTree.Argument, params: FunctionNode["params"]) {
  if (step.type !== "CallExpression" || step.arguments.length !== 1) return false;
  return (
    chain(effectMethod(source, resolveConst(source, step.callee))) &&
    callbackForward(source, step.arguments[0], params)
  );
}

function staticForward(source: SourceCode, owner: ESTree.Class, value: ESTree.Expression) {
  const field = unwrapExpression(value);
  const result = isFunction(field) ? expression(field) : field;
  if (!result) return false;
  const call = unwrapExpression(result);
  if (call.type !== "CallExpression") return false;
  const params = isFunction(field) ? field.params : [];
  const fn = resolveConst(source, call.callee);
  const [first, second] = call.arguments;
  if (!first || first.type === "SpreadElement") return false;
  if (first.type === "FunctionExpression" && first.generator && call.arguments.length === 1) {
    const op = effectMethod(
      source,
      fn.type === "CallExpression" ? resolveConst(source, fn.callee) : fn,
    );
    if (op === "fn" && fn.type === "CallExpression") {
      // An explicitly configured span adds behavior beyond delegation.
      const [name] = fn.arguments;
      if (fn.arguments.length !== 1 || name.type === "SpreadElement") return false;
      const span = resolveConst(source, name);
      if (span.type !== "Literal" && span.type !== "TemplateLiteral") return false;
    }
    return (
      (op === "gen" || op === "fn" || op === "fnUntraced") &&
      generatorForward(source, owner, first, params)
    );
  }
  if (call.arguments.length === 2 && serviceReference(source, owner, first)) {
    if (isEffectPipe(source, fn)) return pipedForward(source, second, params);
    return chain(effectMethod(source, fn)) && callbackForward(source, second, params);
  }
  if (
    call.arguments.length !== 1 ||
    fn.type !== "MemberExpression" ||
    !serviceReference(source, owner, fn.object)
  )
    return false;
  const method = memberName(fn);
  if (method === "use" || method === "useSync") return callbackForward(source, first, params);
  return method === "pipe" && pipedForward(source, first, params);
}

export const noStaticEffectServiceForwardersRule = defineRule({
  meta: {
    type: "problem",
    messages: {
      forwarder:
        "This static only forwards to the service. Yield the service and call its method directly.",
    },
  },
  create(context) {
    const check = (owner: ESTree.Class) => {
      if (!serviceFactory(context.sourceCode, owner)) return;
      for (const member of owner.body.body) {
        if (member.type !== "MethodDefinition" && member.type !== "PropertyDefinition") continue;
        if (!member.static || !member.value || member.decorators.length || member.override)
          continue;
        if (member.computed && member.key.type !== "Literal") continue;
        if (staticForward(context.sourceCode, owner, member.value)) {
          context.report({ node: member, messageId: "forwarder" });
        }
      }
    };
    return { ClassDeclaration: check, ClassExpression: check };
  },
});
