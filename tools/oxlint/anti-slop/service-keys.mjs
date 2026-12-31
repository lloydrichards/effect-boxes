// Inspect module-level service declarations across files. Oxlint plugin visitors
// see one file at a time and may run concurrently on separate workers.
import { readFileSync } from "node:fs";
import ts from "typescript-6";

const factories = new Set([
  "effect.Context.Service",
  "effect.Context.Reference",
]);

function registerImports(statement, names) {
  if (!ts.isImportDeclaration(statement) || statement.importClause?.isTypeOnly)
    return;
  const bindings = statement.importClause?.namedBindings;
  const path = statement.moduleSpecifier.text;
  if (!bindings || (path !== "effect" && path !== "effect/Context")) return;

  const prefix = path === "effect" ? "effect" : "effect.Context";
  if (ts.isNamespaceImport(bindings)) {
    names.set(bindings.name.text, prefix);
    return;
  }
  for (const specifier of bindings.elements) {
    if (specifier.isTypeOnly) continue;
    const imported = (specifier.propertyName ?? specifier.name).text;
    names.set(specifier.name.text, prefix + "." + imported);
  }
}

function nameOf(expression, names) {
  const node = ts.skipOuterExpressions(expression);
  if (ts.isIdentifier(node)) return names.get(node.text);
  if (
    !ts.isPropertyAccessExpression(node) &&
    !ts.isElementAccessExpression(node)
  )
    return;
  const owner = nameOf(node.expression, names);
  if (owner === undefined) return;
  const member = ts.isPropertyAccessExpression(node)
    ? node.name.text
    : ts.isStringLiteralLike(node.argumentExpression) &&
      node.argumentExpression.text;
  if (member && !member.includes(".")) return owner + "." + member;
}

function serviceCall(initializer, names) {
  const value = ts.skipOuterExpressions(initializer);
  const parent = ts.isClassLike(value)
    ? ts.getClassExtendsHeritageElement(value)?.expression
    : value;
  if (!parent) return;
  const call = ts.skipOuterExpressions(parent);
  if (!ts.isCallExpression(call) || !call.arguments.length) return;

  // Support both Context.Reference("key", ...) and Context.Service<Self>()("key").
  const callee = ts.skipOuterExpressions(call.expression);
  const factory =
    ts.isCallExpression(callee) && !callee.arguments.length
      ? callee.expression
      : callee;
  const name = nameOf(factory, names);
  if (factories.has(name)) return call;
}

function bind(pattern, owner, names) {
  if (ts.isIdentifier(pattern)) {
    names.set(pattern.text, owner);
    return;
  }
  if (!ts.isObjectBindingPattern(pattern)) return;
  for (const { propertyName, name, dotDotDotToken } of pattern.elements) {
    const field = propertyName ?? name;
    if (!dotDotDotToken && ts.isIdentifier(field))
      bind(name, owner + "." + field.text, names);
  }
}

function collectKeys(path, source) {
  if (!source.includes("effect") || !/Service|Reference/u.test(source))
    return [];
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const names = new Map();
  for (const statement of file.statements) registerImports(statement, names);
  if (!names.size) return [];

  const keys = [];
  const inspect = (value) => {
    const call = serviceCall(value, names);
    if (!call) return;
    const arg = ts.skipOuterExpressions(call.arguments[0]);
    const key = ts.isStringLiteralLike(arg) ? arg.text : "";
    const line =
      file.getLineAndCharacterOfPosition(arg.getStart(file)).line + 1;
    keys.push({ key, location: path + ":" + line });
  };

  for (const statement of file.statements) {
    if (ts.isClassDeclaration(statement)) inspect(statement);
    if (!ts.isVariableStatement(statement)) continue;
    const list = statement.declarationList;
    for (const { name, initializer } of list.declarations) {
      if (!initializer) continue;
      inspect(initializer);
      if (!(list.flags & ts.NodeFlags.Const)) continue;
      const right = ts.skipOuterExpressions(initializer);
      const alias = nameOf(
        ts.isCallExpression(right) && !right.arguments.length
          ? right.expression
          : right,
        names
      );
      if (alias !== undefined) bind(name, alias, names);
    }
  }
  return keys;
}

export function checkServiceKeys(files) {
  const owners = new Map();
  const errors = [];
  for (const path of files) {
    for (const { key, location } of collectKeys(
      path,
      readFileSync(path, "utf8")
    )) {
      if (!key.trim()) {
        errors.push(
          location + ": Give the service a nonempty literal Context key."
        );
      } else if (owners.has(key)) {
        errors.push(
          location +
            ": Duplicate Context key " +
            JSON.stringify(key) +
            " first declared at " +
            owners.get(key)
        );
      } else {
        owners.set(key, location);
      }
    }
  }
  return errors;
}
