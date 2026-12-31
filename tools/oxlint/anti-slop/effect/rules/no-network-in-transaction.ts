import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import {
  effectMethod,
  isEffectModule,
  isEffectPipe,
  memberName,
} from "../shared/effect-method.ts";
import {
  isFunction,
  pipeReceiver,
  resolveIdentifier,
  returnedExpressions,
  walk,
} from "../shared/effect-modules.ts";
import { resolveConst } from "../shared/static-values.ts";

const http = new Set([
  "execute",
  "get",
  "head",
  "post",
  "put",
  "patch",
  "del",
  "options",
]);

const drivers = [
  "sql/SqlClient",
  "@effect/sql-pg/PgClient",
  "@effect/sql-sqlite-bun/SqliteClient",
  "@effect/sql-sqlite-node/SqliteClient",
] as const;

type Client = (typeof drivers)[number] | "http/HttpClient";

const transforms = new Set([
  "filterStatusOk",
  "filterStatus",
  "followRedirects",
  "retry",
  "retryTransient",
  "withScope",
  "timeout",
  "mapRequest",
  "mapRequestEffect",
  "transform",
  "transformResponse",
]);

function httpTransform(source: SourceCode, arg: ESTree.Argument) {
  if (arg.type === "SpreadElement") return false;
  const step = resolveConst(source, arg);
  const fn =
    step.type === "CallExpression" ? resolveConst(source, step.callee) : step;
  return transforms.has(effectMethod(source, fn, "http/HttpClient") ?? "");
}

function service(source: SourceCode, tag: ESTree.Expression, kind: Client) {
  return effectMethod(source, tag, kind) === kind.split("/").at(-1);
}

// Match a real client binding rather than relying on local names like sql or client.
function client(
  source: SourceCode,
  receiver: ESTree.Expression,
  kind: Client,
  seen = new Set<ESTree.Node>(),
): boolean {
  const value = resolveConst(source, receiver);
  if (seen.has(value)) return false;
  seen.add(value);
  if (value.type === "YieldExpression" && value.delegate && value.argument)
    return service(source, resolveConst(source, value.argument), kind);
  if (value.type === "CallExpression" && kind === "http/HttpClient") {
    const [input, ...steps] = httpTransform(source, value.callee)
      ? value.arguments.slice(0, 1)
      : pipeline(source, value);
    return (
      !!input &&
      input.type !== "SpreadElement" &&
      steps.every((step) => httpTransform(source, step)) &&
      client(source, input, kind, seen)
    );
  }
  if (value.type !== "Identifier") return false;
  const def = resolveIdentifier(source, value)?.defs[0];
  if (def?.type !== "Parameter" || def.name.type !== "Identifier") return false;
  const annotation = def.name.typeAnnotation?.typeAnnotation;
  if (annotation?.type === "TSTypeReference") {
    const type = annotation.typeName;
    if (
      type.type === "TSQualifiedName" &&
      type.left.type === "Identifier" &&
      type.right.name === kind.split("/").at(-1) &&
      isEffectModule(source, type.left, kind)
    )
      return true;
    if (type.type === "Identifier" && service(source, type, kind)) return true;
  }
  const parent = def.node.parent;
  if (
    parent?.type !== "CallExpression" ||
    parent.callee.type !== "MemberExpression"
  )
    return false;
  return (
    memberName(parent.callee) === "use" &&
    service(source, parent.callee.object, kind)
  );
}

type Owner = { readonly driver: Client; readonly binding: ESTree.Node };

function sameClient(left: Owner | undefined, right: Owner) {
  return left?.driver === right.driver && left.binding === right.binding;
}

function sqlStep(source: SourceCode, step: ESTree.Expression, method: string) {
  const value = resolveConst(source, step);
  if (value.type !== "MemberExpression" || memberName(value) !== method) return;
  const driver = drivers.find((kind) => client(source, value.object, kind));
  if (!driver) return;
  const owner = resolveConst(source, value.object);
  // Repeated yields of a service in one generator share its context.
  if (owner.type === "YieldExpression") {
    let parent: ESTree.Node | null = owner.parent;
    while (parent && !isFunction(parent)) parent = parent.parent;
    if (parent) return { driver, binding: parent };
  }
  const binding =
    owner.type === "Identifier"
      ? resolveIdentifier(source, owner)?.defs[0]?.name
      : owner;
  return binding && { driver, binding };
}

function network(source: SourceCode, method: ESTree.Expression) {
  if (http.has(effectMethod(source, method, "http/HttpClient") ?? ""))
    return true;
  return (
    method.type === "MemberExpression" &&
    http.has(memberName(method) ?? "") &&
    client(source, method.object, "http/HttpClient")
  );
}

function pipeline(source: SourceCode, call: ESTree.CallExpression) {
  const receiver = pipeReceiver(call);
  if (receiver) return [receiver, ...call.arguments];
  const fn = resolveConst(source, call.callee);
  if (
    isEffectPipe(source, fn) ||
    effectMethod(source, fn) === "fnUntraced" ||
    (fn.type === "CallExpression" && effectMethod(source, fn.callee) === "fn")
  )
    return call.arguments;
  return [];
}

// Only this client's afterCommit is known to defer the preceding steps.
function duringTransaction(
  source: SourceCode,
  steps: readonly ESTree.Argument[],
  owner: Owner,
) {
  const deferred = steps.findLastIndex(
    (step) =>
      step.type !== "SpreadElement" &&
      sameClient(sqlStep(source, step, "afterCommit"), owner),
  );
  return steps.slice(deferred + 1);
}

// Inspect executed Effects only. Building a request in a generator and returning
// it as a value is different from yielding it. afterCommit runs outside the write.
function requests(
  source: SourceCode,
  roots: readonly ESTree.Argument[],
  owner: Owner,
) {
  const seen = new Set<ESTree.Node>();
  const found: ESTree.Node[] = [];
  const visit = (arg: ESTree.Argument): void => {
    if (arg.type === "SpreadElement") return;
    const value = resolveConst(source, arg);
    if (seen.has(value)) return;
    seen.add(value);
    if (isFunction(value)) {
      if (!value.generator) returnedExpressions(value).forEach(visit);
      else if (value.body)
        walk(value.body, (node) => {
          if (isFunction(node)) return false;
          if (node.type === "YieldExpression" && node.argument)
            visit(node.argument);
          return true;
        });
      return;
    }
    if (value.type === "ConditionalExpression") {
      visit(value.consequent);
      visit(value.alternate);
      return;
    }
    if (value.type === "ArrayExpression") {
      for (const item of value.elements) if (item) visit(item);
      return;
    }
    if (value.type !== "CallExpression") {
      if (network(source, value)) found.push(value);
      return;
    }
    const fn = resolveConst(source, value.callee);
    if (network(source, fn)) {
      found.push(value);
      return;
    }
    if (sameClient(sqlStep(source, fn, "afterCommit"), owner)) return;
    const steps = pipeline(source, value);
    if (steps.length) {
      duringTransaction(source, steps, owner).forEach(visit);
      return;
    }
    const method = effectMethod(source, fn);
    if (method === "succeed" || method === "sync") return;
    if (
      method === "all" ||
      method === "catchTags" ||
      method === "matchEffect"
    ) {
      const handlers = method !== "all";
      if (handlers && value.arguments.length === 2) visit(value.arguments[0]);
      const input = handlers ? value.arguments.at(-1) : value.arguments[0];
      if (!input || input.type === "SpreadElement") return;
      const items = resolveConst(source, input);
      if (items.type !== "ObjectExpression") return visit(items);
      for (const prop of items.properties)
        if (prop.type === "Property") visit(prop.value);
      return;
    }
    if (method === "map" || method === "as") {
      if (value.arguments.length === 2) visit(value.arguments[0]);
      return;
    }
    value.arguments.forEach(visit);
  };
  roots.forEach(visit);
  return found;
}

export const noNetworkInTransaction = defineRule({
  meta: {
    type: "problem",
    messages: {
      network:
        "Move the network request outside the SQL transaction so it cannot hold a connection while waiting for a response.",
    },
  },
  create(context) {
    const reported = new Set<ESTree.Node>();
    return {
      CallExpression(call) {
        const source = context.sourceCode;
        const check = (body: readonly ESTree.Argument[], owner: Owner) => {
          for (const node of requests(
            source,
            duringTransaction(source, body, owner),
            owner,
          )) {
            if (reported.has(node)) continue;
            reported.add(node);
            context.report({ node, messageId: "network" });
          }
        };
        const direct = sqlStep(source, call.callee, "withTransaction");
        if (direct) return check(call.arguments, direct);
        const steps = pipeline(source, call);
        steps.forEach((step, index) => {
          if (!index || step.type === "SpreadElement") return;
          const owner = sqlStep(source, step, "withTransaction");
          if (owner) check(steps.slice(0, index), owner);
        });
      },
    };
  },
});
