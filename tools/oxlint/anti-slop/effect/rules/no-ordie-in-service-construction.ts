import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { effectMethod, isEffectPipe } from "../shared/effect-method.ts";
import { isFunction, keyName, pipeReceiver, returnedExpressions } from "../shared/effect-modules.ts";
import { resolveConst } from "../shared/static-values.ts";

const layerFactories = new Set(["effectContext", "effectDiscard", "unwrap"]);
const continuations = new Set(["flatMap", "flatMapEager", "andThen", "tap", "suspend"]);
const operations = new Set(["fn", "fnUntraced", "fnUntracedEager"]);

function service(source: SourceCode, node: ESTree.Node | null) {
  if (node?.type !== "ClassDeclaration" && node?.type !== "ClassExpression") return false;
  const base = node.superClass;
  if (base?.type !== "CallExpression") return false;
  const factory = resolveConst(source, base.callee);
  return (
    factory.type === "CallExpression" &&
    effectMethod(source, resolveConst(source, factory.callee), "Context") === "Service"
  );
}

function member(source: SourceCode, node: ESTree.Node | null, child: ESTree.Node) {
  if (node?.type === "PropertyDefinition" || node?.type === "MethodDefinition") {
    return (
      node.static &&
      node.value === child &&
      (!node.computed || node.key.type === "Literal") &&
      /^(?:make$|layer(?:$|[A-Z0-9_]))/u.test(keyName(node.key) ?? "") &&
      service(source, node.parent.parent)
    );
  }
  if (
    node?.type !== "Property" ||
    node.value !== child ||
    node.computed ||
    keyName(node.key) !== "make"
  )
    return false;
  const call = node.parent.parent;
  return call?.type === "CallExpression" && service(source, call.parent);
}

// Layer.effect(Tag)(acquire) and acquire.pipe(Layer.effect(Tag)) both run acquire.
function appliesLayer(source: SourceCode, expression: ESTree.Expression) {
  const value = resolveConst(source, expression);
  if (value.type === "CallExpression") {
    return effectMethod(source, resolveConst(source, value.callee), "Layer") === "effect";
  }
  return layerFactories.has(effectMethod(source, value, "Layer") ?? "");
}

function buildsLayer(source: SourceCode, call: ESTree.CallExpression, child: ESTree.Node) {
  const fn = resolveConst(source, call.callee);
  if (effectMethod(source, fn, "Layer") === "effect") return call.arguments[1] === child;
  if (appliesLayer(source, fn)) return call.arguments[0] === child;
  const pipe = pipeReceiver(call);
  if (!pipe && !isEffectPipe(source, fn)) return false;
  const position =
    pipe && call.callee === child ? -1 : call.arguments.findIndex((arg) => arg === child);
  return call.arguments
    .slice(position + 1)
    .some((step) => step.type !== "SpreadElement" && appliesLayer(source, step));
}

// A generator may build effects for later use. Only its yielded effects
// escape into the surrounding construction, not returned operation values.
function constructing(source: SourceCode, node: ESTree.Node) {
  let yielded = false;
  let child = node;
  for (let current = node.parent; current; current = current.parent) {
    // Once yielded, acquisition has run even if the result is a property
    // of an object or wrapped with Effect.succeed.
    if (yielded && !isFunction(current)) {
      child = current;
      continue;
    }
    if (member(source, current, child)) return true;
    if (isFunction(current)) {
      if (member(source, current.parent, current)) return true;
      const parent = current.parent;
      if (parent?.type !== "CallExpression") return false;
      const method = effectMethod(source, resolveConst(source, parent.callee));
      if (method === "gen" && yielded) yielded = false;
      else if (
        !(continuations.has(method ?? "") && returnedExpressions(current).some(
          (value) => value.range[0] <= node.range[0] && value.range[1] >= node.range[1],
        ))
      ) return false;
    } else if (current.type === "CallExpression") {
      if (buildsLayer(source, current, child)) return true;
      const fn = resolveConst(source, current.callee);
      const factory = fn.type === "CallExpression" ? resolveConst(source, fn.callee) : fn;
      const method = effectMethod(source, factory);
      // Cleanup runs later and its error channel must be never.
      const scope = effectMethod(source, fn, "Scope");
      if (scope === "addFinalizer" || scope === "addFinalizerExit") return false;
      // map/as may return an operation as a service value without running it.
      if ((method === "ensuring" || method === "map" || method === "as") &&
          current.arguments.at(-1) === child) return false;
      if (method === "succeed" || operations.has(method ?? "")) return false;
    } else if (current.type === "Property") {
      // Effect.all executes a record of effects. Plain service records store operations.
      const record = current.parent;
      const call = record?.parent;
      if (call?.type !== "CallExpression" || call.arguments[0] !== record ||
          effectMethod(source, resolveConst(source, call.callee)) !== "all") return false;
    } else if (current.type === "YieldExpression" && current.delegate) yielded = true;
    child = current;
  }
  return false;
}

// A const may hold the acquisition before a layer consumes it.
function abortsAcquisition(source: SourceCode, value: ESTree.Expression) {
  if (value.type !== "CallExpression") return false;
  const fn = resolveConst(source, value.callee);
  if (effectMethod(source, fn) === "orDie") return true;
  if (!pipeReceiver(value) && !isEffectPipe(source, fn)) return false;
  return value.arguments.some((arg) => arg.type !== "SpreadElement" &&
    effectMethod(source, resolveConst(source, arg)) === "orDie");
}

export const noOrDieInServiceConstructionRule = defineRule({
  meta: {
    type: "problem",
    messages: {
      construction:
        "Keep service acquisition errors in the layer's error channel or recover from a specific failure at setup.",
      layer:
        "Layer.orDie turns acquisition failures into defects. Keep the typed error until the runtime boundary.",
    },
  },
  create(context) {
    if (/\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(context.filename)) return {};
    const source = context.sourceCode;
    const check = (arg: ESTree.Argument) => {
      if (arg.type === "SpreadElement") return;
      const fn = resolveConst(source, arg);
      if (effectMethod(source, fn, "Layer") === "orDie") {
        context.report({ node: arg, messageId: "layer" });
      } else if (
        (effectMethod(source, fn) === "orDie" ||
          (arg.type === "Identifier" && arg.parent?.type === "CallExpression" &&
           buildsLayer(source, arg.parent, arg) && abortsAcquisition(source, fn))) &&
        constructing(source, arg)
      ) {
        context.report({ node: arg, messageId: "construction" });
      }
    };
    return {
      YieldExpression(node) {
        const arg = node.argument;
        if (node.delegate && arg?.type === "Identifier" &&
            abortsAcquisition(source, resolveConst(source, arg)) && constructing(source, arg))
          context.report({ node: arg, messageId: "construction" });
      },
      CallExpression(call) {
        check(call.callee);
        for (const step of call.arguments) check(step);
      },
    };
  },
});
