// Shared with the local adaptation of cevr/effect-oxlint's retry rule (MIT).
import type { ESTree, SourceCode } from "@oxlint/plugins";
import { keyName, resolveIdentifier, unwrapExpression, unwrapNode } from "./effect-modules.ts";

const MAX_RESOLUTION_DEPTH = 16;

/** Include transparent type assertions and parentheses around a value. */
export function wrapped(value: ESTree.Node): ESTree.Node {
	let node = value;
	while (node.parent && unwrapNode(node.parent) === value) { node = node.parent; }
	return node;
}

const mutations = new Set(["copyWithin", "fill", "pop", "push", "shift", "splice", "unshift"]);

const growth = new Set(["push", "unshift"]);

function writesMember(member: ESTree.MemberExpression, mode: "size" | "content"): boolean {
	let target = wrapped(member);
	const call = target.parent;
	const property = member.property;
	const key = property.type === "TemplateLiteral" && property.expressions.length === 0
		? property.quasis[0]?.value.cooked
		: !member.computed || property.type === "Literal" ? keyName(property) : undefined;
	if (call?.type === "CallExpression" && call.callee === target) {
		if (mode === "content") return mutations.has(key ?? "");
		if (key === "splice") return call.arguments.length > 2 || call.arguments.some(arg => arg.type === "SpreadElement");
		return growth.has(key ?? "");
	}
	if (mode === "size" && key === "length" && call?.type === "AssignmentExpression" &&
		call.left === target && call.operator === "=") {
		const length = unwrapExpression(call.right);
		if (length.type === "Literal" && length.value === 0) return false;
	}
	for (;;) {
		const parent = target.parent;
		if (!parent) { return false; }
		switch (parent.type) {
			case "AssignmentExpression": return parent.left === target;
			case "UpdateExpression": return true;
			case "UnaryExpression": return parent.operator === "delete";
			case "ForInStatement": case "ForOfStatement": return parent.left === target;
			case "Property": if (parent.value !== target) { return false; } break;
			case "AssignmentPattern": if (parent.left !== target) { return false; } break;
			case "ArrayPattern": case "ObjectPattern": case "RestElement": break;
			default: return false;
		}
		target = parent;
	}
}

type Identifier = Extract<ESTree.Node, { type: "Identifier" }>;

/** A rebind holds through the rest of its branch, including standalone nested blocks.
 * Beyond that branch the assignment may not have run, so the alias is possible again. */
function rebindRegion(write: Identifier): ESTree.Node | undefined {
	const assignment = wrapped(write).parent;
	if (assignment?.type !== "AssignmentExpression" || assignment.operator !== "=") { return; }
	const next = unwrapExpression(assignment.right);
	if (next.type === "Identifier" && next.name === write.name) { return; }
	const statement = wrapped(assignment).parent;
	if (statement?.type !== "ExpressionStatement") { return; }
	return enclosingBlock(statement);
}

function enclosingBlock(statement: ESTree.Node) {
	let region = statement;
	while (region.parent?.type === "BlockStatement" || region.parent?.type === "Program" || region.parent?.type === "SwitchCase") {
		region = region.parent;
	}
	return region;
}

/** Both alternatives must replace the source before the joined read. */
export function reboundBetween(source: SourceCode, id: Identifier, start: number, end: number): boolean {
	const replaced = new Set<ESTree.Node>();
	for (const ref of resolveIdentifier(source, id)?.references ?? []) {
		if (!ref.isWrite() || ref.identifier.range[0] <= start || ref.identifier.range[0] >= end) continue;
		let region = rebindRegion(ref.identifier);
		while (region) {
			if (region.range[1] > end) return true;
			replaced.add(region);
			const branch: ESTree.Node | null = region.parent;
			if (branch?.type !== "IfStatement" || !branch.alternate ||
				!replaced.has(branch.consequent) || !replaced.has(branch.alternate)) break;
			region = enclosingBlock(branch);
		}
	}
	return false;
}

/** Inspect reads that can still point at the tuple before the schedule is built. */
export function memberWritten(source: SourceCode, id: Identifier, before: number | ((offset: number) => boolean), mode: "content" | "size" = "content"): boolean {
	const variable = resolveIdentifier(source, id);
	if (!variable) { return false; }
	let start = id.parent.type === "VariableDeclarator" || id.parent.type === "AssignmentExpression"
		? id.parent.range[1] : id.range[1];
	for (const reference of variable.references) {
		const { identifier } = reference;
		const offset = identifier.range[0];
		if (offset < start || (typeof before === "number" ? offset >= before : !before(offset))) { continue; }
		if (reference.isWrite()) {
			start = Math.max(start, rebindRegion(identifier)?.range[1] ?? 0);
			continue;
		}
		const value = wrapped(identifier);
		const parent = value.parent;
		if (parent?.type === "MemberExpression" && parent.object === value && writesMember(parent, mode)) { return true; }
		const alias = parent?.type === "VariableDeclarator" && parent.init === value ? parent.id :
			parent?.type === "AssignmentExpression" && parent.operator === "=" && parent.right === value ? parent.left : null;
		if (alias?.type === "Identifier" && memberWritten(source, alias, before, mode)) { return true; }
	}
	return false;
}

/** The initializer of a single `const` binding, or null. */
function constInitializer(sourceCode: SourceCode, identifier: ESTree.IdentifierReference): ESTree.Expression | null {
	const variable = resolveIdentifier(sourceCode, identifier);
	if (variable === null || variable.defs.length !== 1) { return null; }
	const [definition] = variable.defs;
	if (definition?.type !== "Variable" || definition.node.type !== "VariableDeclarator" || definition.node.id.type !== "Identifier") { return null; }
	if (definition.parent?.type !== "VariableDeclaration" || definition.parent.kind !== "const") { return null; }
	return definition.node.init ?? null;
}

/** Follow `const` bindings and strip wrappers until the expression is not an identifier. */
export function resolveConst(sourceCode: SourceCode, expression: ESTree.Expression): ESTree.Expression {
	let current = unwrapExpression(expression);
	for (let depth = 0; depth < MAX_RESOLUTION_DEPTH && current.type === "Identifier"; depth++) {
		const initializer = constInitializer(sourceCode, current);
		if (initializer === null) { return current; }
		current = unwrapExpression(initializer);
	}
	return current;
}
