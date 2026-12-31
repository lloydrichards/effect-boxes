import { memberWritten, resolveConst, wrapped } from "../shared/static-values.ts";
import { concurrencyRule } from "../shared/concurrency.ts";
import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";
import { localFunction } from "../shared/failures.ts";
import { effectMethod } from "../shared/effect-method.ts";
import { keyName, resolveIdentifier, singleReturn, unwrapExpression } from "../shared/effect-modules.ts";

// Dynamic keys and spreads can change which policy actually runs.
function staticOptions(call: ESTree.CallExpression, source: SourceCode): ESTree.ObjectExpression | undefined {
	const last = call.arguments.at(-1);
	if (!last || last.type === "SpreadElement") return;
	const options = resolveConst(source, last);
	if (options.type !== "ObjectExpression" || options.properties.some(p => p.type !== "Property" || p.computed)) return;
	// Effect reads the predicates on failure, so even writes after retry() matter.
	const owner = wrapped(options).parent;
	if (owner?.type === "VariableDeclarator" && owner.id.type === "Identifier" &&
		memberWritten(source, owner.id, Infinity)) return;
	return options;
}

function option(source: SourceCode, options: ESTree.ObjectExpression, name: string) {
	const property = options.properties.findLast(p => p.type === "Property" && keyName(p.key) === name);
	if (property?.type !== "Property") return;
	const value = resolveConst(source, property.value);
	if (value.type === "UnaryExpression" && value.operator === "void") return;
	if (value.type === "Identifier" && value.name === "undefined" && !resolveIdentifier(source, value)?.defs.length) return;
	return value;
}

function alwaysContinues(source: SourceCode, predicate: ESTree.Expression, continueOn: boolean) {
	if (effectMethod(source, predicate, "Function") === (continueOn ? "constTrue" : "constFalse")) return true;
	const fn = localFunction(source, predicate);
	if (!fn || fn.async || fn.generator) return false;
	const result = singleReturn(fn);
	if (!result) return false;
	const body = unwrapExpression(result);
	return body.type === "Literal" && body.value === continueOn;
}

export const noConstantRetryFilter = defineRule({
	meta: {
		type: "suggestion",
		messages: { check: "This retry predicate always continues. Remove it or select the failures to retry." },
	},
	create(context) {
		const source = context.sourceCode;
		return {
			CallExpression(call) {
				if (effectMethod(source, resolveConst(source, call.callee)) !== "retry") return;
				const options = staticOptions(call, source);
				const keepGoing = options && option(source, options, "while");
				const stop = options && option(source, options, "until");
				if ((keepGoing && alwaysContinues(source, keepGoing, true)) || (stop && alwaysContinues(source, stop, false))) {
					context.report({ node: call, messageId: "check" });
				}
			},
		};
	},
});

export const noInputSizedConcurrency = concurrencyRule("input");
