import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { resolveVariable } from "../../shared/scope.ts";
import { keyName, unwrapNode } from "./effect-modules.ts";
import { effectMethod } from "./effect-method.ts";
import { isStringLiteral } from "./tagged-values.ts";

const bridges = new Set(["try", "promise", "tryPromise"]);

const operationsSchema = {
  type: "object",
  properties: {
    operations: { type: "array", items: { type: "string" }, uniqueItems: true },
  },
  additionalProperties: false,
} as const;

export function nested(sourceCode: SourceCode, node: ESTree.Node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "TSTypeQuery") return false;

    if (parent.type !== "CallExpression" || parent.callee === node) continue;

    const { callee } = parent;

    const target = callee.type === "CallExpression" ? callee.callee : callee;

    if (
      effectMethod(sourceCode, target) ||
      effectMethod(sourceCode, target, "Stream") ||
      effectMethod(sourceCode, target, "Layer")
    )
      return true;
  }

  return false;
}

// Preserve the Enfect check for unbound examples without confusing a local
// parameter named Effect with a module import.
function unboundMethod(source: SourceCode, node: ESTree.MemberExpression) {
  if (
    node.object.type !== "Identifier" ||
    node.object.name !== "Effect" ||
    resolveVariable(source, node.object)
  )
    return;
  if (node.computed)
    return isStringLiteral(node.property) ? node.property.value : undefined;
  return node.property.type === "Identifier" ? node.property.name : undefined;
}

// Follow the binding's own path through the pattern. The enclosing object
// may hold both a layer and the options for a different overload.
function providerValue(source: SourceCode, argument: ESTree.Node) {
  const bindings = new Map<ESTree.Node, ESTree.Node | undefined>();
  const properties = new Map<string, Map<ESTree.Node, ESTree.Node | undefined>>();

  function resolve(expression: ESTree.Node): ESTree.Node | undefined {
    const value = unwrapNode(expression);
    if (value.type === "UnaryExpression" && value.operator === "void") return;
    if (value.type !== "Identifier") return value;
    const variable = resolveVariable(source, value);
    const definition = variable?.defs[0];
    if (!definition && value.name === "undefined") return;
    if (!variable || definition?.type !== "Variable") return value;
    // A conditional assignment outside this read’s block leaves the value unknown.
    const write = variable.references.findLast((ref) =>
      ref.isWrite() && !ref.init && ref.identifier.range[0] < value.range[0]);
    const binding = definition.name;
    if (write) {
      const assignment = write.identifier.parent;
      if (assignment.type !== "AssignmentExpression" || assignment.operator !== "=") return value;
      const statement = assignment.parent;
      if (statement.type !== "ExpressionStatement" || assignment.range[1] > value.range[0]) return value;
      const block = statement.parent;
      if ((block.type !== "Program" && block.type !== "BlockStatement") || block.range[1] < value.range[1]) return value;
      return resolve(assignment.right);
    }
    if (!bindings.has(binding)) {
      bindings.set(binding, value); // Stop cycles while resolving the initializer.
      bindings.set(binding, assigned(binding));
    }
    return bindings.get(binding);
  }

  function fieldName(field: Extract<ESTree.Node, { type: "Property" }>) {
    if (!field.computed) return keyName(field.key);
    const key = resolve(field.key);
    if (key?.type === "Literal") return String(key.value);
    if (key?.type === "TemplateLiteral" && !key.expressions.length) return key.quasis[0]?.value.cooked;
  }

  // A repeated spread can revisit the same initializer exponentially often.
  // Cache misses too, and search from the last assignment to the first.
  function propertyOf(object: ESTree.ObjectExpression, key: string): ESTree.Node | undefined {
    const cache = properties.get(key) ?? new Map<ESTree.Node, ESTree.Node | undefined>();
    if (cache.has(object)) return cache.get(object);
    properties.set(key, cache);
    cache.set(object, undefined);
    for (const field of object.properties.toReversed()) {
      if (field.type === "SpreadElement") {
        const spread = resolve(field.argument);
        if (!spread) continue;
        // Array and string spreads only introduce indexed properties.
        if ((spread.type === "ArrayExpression" || spread.type === "Literal") && !/^\d+$/u.test(key)) continue;
        const found = spread.type === "ObjectExpression" ? propertyOf(spread, key) : field;
        if (!found) continue;
        cache.set(object, found);
      } else {
        const name = fieldName(field);
        if (name != null && name !== key) continue;
        cache.set(object, name === key ? field.value : field);
      }
      break;
    }
    return cache.get(object);
  }

  const seen = new Set<ESTree.Node>();
  const empty = new Set<ESTree.Node>();

  // A spread in a tuple can occupy zero or more slots. An unknown spread
  // makes all later indices uncertain, including any destructuring default.
  function* elements(array: ESTree.ArrayExpression): Generator<ESTree.Node | null> {
    if (empty.has(array)) return;
    seen.add(array);
    let emitted = false;
    try {
      for (const item of array.elements) {
        if (item?.type !== "SpreadElement") {
          emitted = true;
          yield item;
          continue;
        }
        const spread = resolve(item.argument);
        if (spread?.type !== "ArrayExpression" || seen.has(spread)) {
          yield item;
          return;
        }
        yield* elements(spread);
        if (!empty.has(spread)) emitted = true;
      }
      if (!emitted) empty.add(array);
    } finally {
      seen.delete(array);
    }
  }

  function assigned(binding: ESTree.Node): ESTree.Node | undefined {
    const parent = binding.parent;
    if (parent?.type === "VariableDeclarator" && parent.init) return resolve(parent.init);
    if (parent?.type === "AssignmentPattern") return assigned(parent) ?? resolve(parent.right);
    if (parent?.type === "Property" && parent.parent.type === "ObjectPattern") {
      const object = assigned(parent.parent);
      if (object?.type !== "ObjectExpression") return;
      const key = fieldName(parent);
      // An unknown key is not a missing property. Its default may never run.
      if (key == null) return parent;
      const property = propertyOf(object, key);
      if (property) return resolve(property);
    }
    if (parent?.type === "ArrayPattern") {
      const array = assigned(parent);
      if (array?.type !== "ArrayExpression") return;
      let index = parent.elements.findIndex((item) => item === binding);
      for (const item of elements(array)) {
        if (item?.type === "SpreadElement") return item;
        if (index-- === 0) return item ? resolve(item) : undefined;
      }
    }
  }

  return resolve(argument);
}

// TS-Go checks provision inside pipelines and the data-first overload.
// A pre-bound provider can otherwise be applied anywhere without a diagnostic.
function providerOperation(source: SourceCode, node: ESTree.Node) {
  const call = node.parent;
  if (call?.type !== "CallExpression" || call.callee !== node) return "provide";
  if (
    call.arguments.length > 2 ||
    (call.arguments.length === 2 && providerValue(source, call.arguments[1])?.type !== "ObjectExpression")
  )
    return;

  const parent = call.parent;
  if (parent.type === "CallExpression") {
    const target = parent.callee;
    if (target.type === "Identifier" && target.name === "pipe") return;
    if (
      target.type === "MemberExpression" &&
      target.property.type === "Identifier" &&
      target.property.name === "pipe"
    )
      return;
  }
  const binding =
    parent.type === "ArrowFunctionExpression" ? parent.parent : parent;
  if (binding.type !== "VariableDeclarator" || binding.id.type !== "Identifier")
    return "provide";
  return binding.id.name + " = " + operationName(source, "provide", call);
}

function operationName(
  source: SourceCode,
  method: string,
  call: ESTree.CallExpression,
) {
  return (
    method +
    "(" +
    call.arguments.map((arg) => source.getText(arg)).join(", ") +
    ")"
  );
}

// Only grant a bridge to a direct object-form call with a known foreign operation.
function bridgeOperation(
  source: SourceCode,
  node: ESTree.Node,
  method: string,
) {
  const call = node.parent;
  if (
    node.type !== "MemberExpression" ||
    call?.type !== "CallExpression" ||
    call.callee !== node ||
    call.arguments.length !== 1
  )
    return method;
  const options = call.arguments[0];
  if (options.type !== "ObjectExpression" || options.properties.length !== 2)
    return method;
  const [attempt, handler] = options.properties;
  if (
    attempt.type !== "Property" ||
    attempt.computed ||
    attempt.key.type !== "Identifier" ||
    attempt.key.name !== "try" ||
    handler.type !== "Property" ||
    handler.computed ||
    handler.key.type !== "Identifier" ||
    handler.key.name !== "catch"
  )
    return method;

  const value = attempt.value;
  const body = value.type === "ArrowFunctionExpression" ? value.body : value;
  const target =
    body.type === "NewExpression"
      ? "new " + source.getText(body.callee)
      : body.type === "CallExpression"
        ? source.getText(body.callee) + "()"
        : source.getText(body);
  return owner(node) + ": " + method + "(" + target + ")";
}

export function owner(node: ESTree.Node) {
  const names: string[] = [];
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "VariableDeclarator" && parent.id.type === "Identifier")
      names.push(parent.id.name);
    if (parent.type === "FunctionDeclaration" && parent.id)
      names.push(parent.id.name);
    if (
      (parent.type === "PropertyDefinition" || parent.type === "Property") &&
      parent.key.type === "Identifier"
    )
      names.push(parent.key.name);
  }
  return names.reverse().join(".");
}

// A React host can start a fiber in a hook and interrupt it in the returned
// cleanup. Do not grant the same permission to nested callbacks or helpers.
function lifecycleOperation(source: SourceCode, call: ESTree.CallExpression, method: string) {
  let cleanup = false;
  for (let node: ESTree.Node = call; node.parent; node = node.parent) {
    if (node.type === "FunctionDeclaration") return;
    if (node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression") continue;
    const parent = node.parent;
    if (!cleanup && parent.type === "ReturnStatement") {
      cleanup = true;
      continue;
    }
    if (parent.type !== "CallExpression" || parent.arguments[0] !== node || parent.callee.type !== "Identifier") return;
    const binding = resolveVariable(source, parent.callee)?.defs[0];
    if (binding?.type !== "ImportBinding" || binding.parent?.type !== "ImportDeclaration" ||
        binding.parent.source.value !== "react" || binding.node.type !== "ImportSpecifier" ||
        keyName(binding.node.imported) !== "useEffect") return;
    return (cleanup ? "useEffect.cleanup:" : "useEffect:") + method;
  }
}

export function interopRule(mode: "boundary" | "runners" | "providers") {
  return defineRule({
    meta: {
      type: "problem",
      schema: [operationsSchema],
      messages: {
        bridge:
          "Keep Effect.{{method}} at a foreign adapter. Unapproved operation: {{operation}}",
        provider:
          "Keep layer provision at the runner or in a named fixture. Unapproved operation: {{operation}}",
        runner:
          "Run the Effect at the entry point or outer test boundary. Unapproved operation: {{operation}}",
      },
    },
    create(context) {
      const { sourceCode, options } = context;
      const test = /\.test\.[cm]?[jt]sx?$/u.test(context.filename);

      const policy = options[0];
      const remaining = new Set(
        policy &&
          typeof policy === "object" &&
          "operations" in policy &&
          Array.isArray(policy.operations)
          ? policy.operations
          : [],
      );

      function check(node: ESTree.Node, method?: string) {
        if (!method) return;
        if (mode === "providers") {
          if (method !== "provide") return;
          const operation = providerOperation(sourceCode, node);
          if (operation && !remaining.delete(operation))
            context.report({
              node,
              messageId: "provider",
              data: { operation },
            });
          return;
        }
        if (bridges.has(method)) {
          if (mode !== "boundary") return;
          const operation = bridgeOperation(sourceCode, node, method);
          if (operation === method || !remaining.delete(operation))
            context.report({
              node,
              messageId: "bridge",
              data: { method, operation },
            });
          return;
        }
        if (!method.startsWith("run")) return;
        const call = node.parent;
        // Passing a runner to pipe or storing it for later is never a direct call.
        const direct =
          node.type === "MemberExpression" &&
          call?.type === "CallExpression" &&
          call.callee === node;
        const outer = !nested(sourceCode, direct ? call : node);
        if (test && outer) return;

        // A With call returns a reusable runner. Only its immediate application
        // to a specific program can consume a permission.
        let operation = method;
        if (direct) {
          const name = operationName(sourceCode, method, call);
          const application = call.parent;
          if (!method.endsWith("With")) operation = name;
          else if (
            application.type === "CallExpression" &&
            application.callee === call &&
            application.arguments.length > 0
          ) operation = operationName(sourceCode, name, application);
        }
        if (outer && direct && operation !== method) {
          if (remaining.delete(operation)) return;
          const lifecycle = lifecycleOperation(sourceCode, call, method);
          if (lifecycle && remaining.delete(lifecycle)) return;
        }
        context.report({ node, messageId: "runner", data: { operation } });
      }

      return {
        MemberExpression(node) {
          check(
            node,
            effectMethod(sourceCode, node) ?? unboundMethod(sourceCode, node),
          );
        },
        ImportSpecifier(node) {
          if (
            node.parent.type !== "ImportDeclaration" ||
            node.parent.source.value !== "effect/Effect" ||
            node.parent.importKind === "type" ||
            node.importKind === "type"
          )
            return;

          const method =
            node.imported.type === "Identifier"
              ? node.imported.name
              : node.imported.value;

          check(node, method);

          if (!test || !method.startsWith("run")) return;

          // A runner can be passed directly to pipe without a call expression.
          for (const variable of sourceCode.getDeclaredVariables(node)) {
            for (const reference of variable.references)
              if (reference.isRead()) check(reference.identifier, method);
          }
        },
        VariableDeclarator(node) {
          if (
            node.id.type !== "ObjectPattern" ||
            node.init?.type !== "Identifier"
          )
            return;

          const binding = resolveVariable(sourceCode, node.init)?.defs[0];

          if (
            binding?.type !== "ImportBinding" ||
            binding.parent?.type !== "ImportDeclaration"
          )
            return;

          const { source } = binding.parent;
          const specifier = binding.node;

          const namespace =
            source.value === "effect/Effect" &&
            specifier.type === "ImportNamespaceSpecifier";

          const named =
            source.value === "effect" &&
            specifier.type === "ImportSpecifier" &&
            specifier.imported.type === "Identifier" &&
            specifier.imported.name === "Effect";

          if (!namespace && !named) return;

          for (const prop of node.id.properties) {
            if (prop.type === "Property" && prop.key.type === "Identifier")
              check(prop, prop.key.name);
          }
        },
      };
    },
  });
}
