import { effectMethod, isEffectPipe } from "../shared/effect-method.ts";
import { resolveConst } from "../shared/static-values.ts";
import { resolveValue, staticField } from "../shared/static-fields.ts";
import { handlers, localFunction, narrowingOperators, parameterField, selectors } from "../shared/failures.ts";
import { defineRule } from "@oxlint/plugins";

import type { ESTree, SourceCode } from "@oxlint/plugins";

import {
	collectEffectModuleNames,
	pipeReceiver,
	resolveIdentifier,
	genFunction,
	isFunction,
	moduleCallName,
	moduleMemberName,
	precedingSteps,
	returnedExpressions,
	singleReturn,
	unwrapNode,
	walk,
	type EffectModuleNames,
	type FunctionNode,
} from "../shared/effect-modules.ts";

const tapOperators: ReadonlySet<string> = new Set(["tapError", "tapErrorCause", "tapCause"]);
const effectModuleNamesList: readonly ("Context" | "Effect" | "Layer" | "ManagedRuntime")[] = [
	"Context",
	"Effect",
	"Layer",
	"ManagedRuntime",
];

/** `new X(...)` or `X.make(...)` for a capitalized `X` that is not an Effect module. */
function isErrorConstruction(node: ESTree.Node, names: EffectModuleNames): node is ESTree.NewExpression | ESTree.CallExpression {
	if (node.type === "NewExpression") { return unwrapNode(node.callee).type === "Identifier" || unwrapNode(node.callee).type === "MemberExpression"; }
	if (node.type !== "CallExpression") { return false; }
	const callee = unwrapNode(node.callee);
	if (
		callee.type !== "MemberExpression" ||
		callee.computed ||
		callee.property.type !== "Identifier" ||
		callee.property.name !== "make"
	) {
		return false;
	}
	const owner = unwrapNode(callee.object);
	const ownerName = owner.type === "Identifier" ? owner.name : owner.type === "MemberExpression" && owner.property.type === "Identifier" ? owner.property.name : null;
	if (ownerName === null || !/^[A-Z]/u.test(ownerName)) { return false; }
	return !effectModuleNamesList.some((module) => moduleMemberName(callee, names, module) !== null);
}

/** Only the handler's own input, including a redacted copy, preserves the failure. */
function passesCause(source: SourceCode, handler: FunctionNode, node: ESTree.NewExpression | ESTree.CallExpression): boolean {
	const seen = new Set<ESTree.Node>();
	const owner = node.callee.type === "MemberExpression" && resolveConst(source, node.callee.object);
	const serialized = owner && owner.type === "CallExpression" && effectMethod(source, owner.callee, "Schema") === "TaggedStruct";
	function preserves(arg: ESTree.Argument | undefined | null): boolean {
		if (!arg || arg.type === "SpreadElement") return false;
		const value = resolveValue(source, arg);
		if (seen.has(value)) return false;
		seen.add(value);
		const field = parameterField(source, value, handler.params);
		// A serialized query failure can retain its category without exposing the raw response.
		if (field === "cause" || (serialized && field === "_tag")) return true;
		if (value.type === "Identifier") {
			const binding = resolveIdentifier(source, value);
			return handler.params.some(p => p.type === "Identifier" && binding?.identifiers.includes(p));
		}
		if (value.type === "ObjectExpression") {
			return preserves(staticField(source, value, "cause", node.range[0])) ||
				preserves(staticField(source, value, "reason", node.range[0]));
		}
		if (value.type === "CallExpression" || value.type === "NewExpression") {
			return value.arguments.some(preserves);
		}
		return false;
	}
	return node.arguments.some(preserves);
}

/** The constructed errors a handler produces without descending into nested functions. */
function constructedErrors(handler: FunctionNode, names: EffectModuleNames): readonly (ESTree.NewExpression | ESTree.CallExpression)[] {
	const found: (ESTree.NewExpression | ESTree.CallExpression)[] = [];
	const consider = (node: ESTree.Node) => {
		const expression = unwrapNode(node);
		if (expression.type === "YieldExpression" && expression.argument !== null) {
			consider(expression.argument);
			return;
		}
		if (isErrorConstruction(expression, names)) { found.push(expression); }
	};
	for (const returned of returnedExpressions(handler)) { consider(returned); }
	if (handler.body === null) { return found; }
	walk(handler.body, (node) => {
		// An Effect.gen generator runs as the handler's own effect; other nested functions run later, if at all.
		if (isFunction(node)) { return node.type === "FunctionExpression" && genFunction(node.parent, names) === node; }
		if (moduleCallName(node, names, "Effect") === "fail" && node.type === "CallExpression") {
			const [argument] = node.arguments;
			if (argument !== undefined) { consider(argument); }
		}
		if (node.type === "YieldExpression" && node.delegate && node.argument !== null) { consider(node.argument); }
		return true;
	});
	return [...new Set(found)];
}

function noOp(source: SourceCode, arg: ESTree.Argument | undefined) {
	const fn = localFunction(source, arg);
	if (!fn?.body) return false;
	const result = singleReturn(fn);
	if (!result) return fn.body.type === "BlockStatement" && !fn.body.body.length;
	const value = resolveConst(source, result);
	if (value.type !== "CallExpression") return effectMethod(source, value) === "void";
	if (effectMethod(source, resolveConst(source, value.callee)) !== "succeed") return false;
	const [payload] = value.arguments;
	return !payload || payload.type === "Literal" || payload.type === "Identifier";
}

function recorded(source: SourceCode, step: ESTree.Node, tags: string[]): boolean {
	const node = unwrapNode(step);
	if (node.type !== "CallExpression") return false;
	const fn = resolveConst(source, node.callee);
	const method = effectMethod(source, fn);
	if (method === "tapErrorTag") {
		const covered = selectors(source, node.arguments.at(-2));
		return !!tags.length && tags.every(tag => covered.includes(tag)) && !noOp(source, node.arguments.at(-1));
	}
	if (method && tapOperators.has(method)) return !noOp(source, node.arguments.at(-1));
	if (pipeReceiver(node) || isEffectPipe(source, fn)) return node.arguments.some(arg => recorded(source, arg, tags));
	return false;
}

/** Require narrowing handlers that replace an error to keep the original as `cause`. */
export const requireCauseWhenNarrowingRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Require Effect error mappers and recovery handlers that construct a new error to keep the original error as `cause`.",
		},
		messages: {
			missingCause:
				"This {{operator}} handler discards the original error and constructs a new one without it. Name the handler's parameter and pass it as `cause` (`(error) => new {{error}}({ ..., cause: error })`), or log it first with `Effect.tapError(Effect.logError)` before narrowing.",
		},
	},
	create(context) {
		const names = collectEffectModuleNames(context.sourceCode.ast);

		return {
			CallExpression(node) {
				const source = context.sourceCode;
				const operator = effectMethod(source, resolveConst(source, node.callee));
				if (!operator || !narrowingOperators.has(operator)) return;
				const earlier = [...precedingSteps(node), node.arguments[0]];
				for (const {fn: handler, tags} of handlers(source, node, operator)) {
					if (earlier.some(step => step && recorded(source, step, tags))) continue;
					const constructed = constructedErrors(handler, names).find((construction) => !passesCause(source, handler, construction));
					if (constructed === undefined) continue;
					const callee = unwrapNode(constructed.callee);
					const errorName =
						callee.type === "MemberExpression" ? context.sourceCode.getText(callee.object) : context.sourceCode.getText(callee);
					context.report({ node: constructed, messageId: "missingCause", data: { operator: `Effect.${operator}`, error: errorName } });
				}
			},
		};
	},
});
