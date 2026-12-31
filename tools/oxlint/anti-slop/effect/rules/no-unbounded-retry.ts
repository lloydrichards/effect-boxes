// Ported from cevr/effect-oxlint's `no-unbounded-retry` (https://github.com/cevr/effect-oxlint, MIT,
// oxlint-plugin-effect 0.32.4). This version also accepts the bounds Effect 4.1 offers: `Schedule.upTo`,
// `Schedule.max` with a bounded schedule, bounded schedule constructors, and a later `Effect.timeout`.
import { memberWritten, resolveConst, wrapped } from "../shared/static-values.ts";
import { defineRule } from "@oxlint/plugins";

import type { ESTree, SourceCode } from "@oxlint/plugins";

import { effectMethod, isEffectPipe } from "../shared/effect-method.ts";
import { unlimited } from "../shared/limits.ts";
import { resolveValue, staticField } from "../shared/static-fields.ts";
import { resolveIdentifier, unwrapExpression, unwrapNode } from "../shared/effect-modules.ts";

/** What the rule can tell about whether a schedule stops on its own. */
type Bound = "bounded" | "unbounded" | "unknown";

/** Constructors whose schedules recur forever. */
const unboundedConstructors: ReadonlySet<string> = new Set(["cron", "exponential", "fibonacci", "fixed", "spaced", "windowed"]);

/** Combinators that keep recurring only while every schedule recurs, so one bounded schedule bounds them all. */
const intersections: ReadonlySet<string> = new Set(["max"]);

/** Combinators that keep recurring while any schedule recurs, so every schedule must be bounded. */
const unions: ReadonlySet<string> = new Set(["concat", "min"]);

/** Combinators that bound the schedule they are applied to. `take` is the Effect 3 name. */
const limits: ReadonlySet<string> = new Set(["take", "upTo"]);

/** Effect operators that bound the elapsed time of everything before them in a pipeline. */
const timeouts: ReadonlySet<string> = new Set(["timeout", "timeoutOption", "timeoutOrElse"]);

/** The expression arguments of a call, or null when one is a spread. */
function expressionArguments(call: ESTree.CallExpression): readonly ESTree.Expression[] | null {
	const expressions: ESTree.Expression[] = [];
	for (const argument of call.arguments) {
		if (argument.type === "SpreadElement") { return null; }
		expressions.push(argument);
	}
	return expressions;
}

const both = (bounds: readonly Bound[]): Bound => {
	if (bounds.includes("bounded")) { return "bounded"; }
	return bounds.includes("unknown") ? "unknown" : "unbounded";
};

const every = (bounds: readonly Bound[]): Bound => {
	if (bounds.includes("unbounded")) { return "unbounded"; }
	return bounds.includes("unknown") ? "unknown" : "bounded";
};

function isUndefined(source: SourceCode, value: ESTree.Expression): boolean {
	return (value.type === "Identifier" && value.name === "undefined" && !resolveIdentifier(source, value)?.defs.length)
		|| (value.type === "UnaryExpression" && value.operator === "void");
}

/** Missing options and positive infinity impose no cap. Dynamic limits may still stop a retry. */
function limitBound(source: SourceCode, limit: ESTree.Expression | null | undefined): Bound {
	if (limit === null) { return "unbounded"; }
	if (!limit) { return "unknown"; }
	const value = resolveValue(source, limit);
	if (value.type === "ConditionalExpression") { return "unknown"; }
	if (isUndefined(source, value) || unlimited(source, value, false) ||
		(value.type === "Literal" && value.value === "Infinity") ||
		effectMethod(source, value, "Duration") === "infinity") { return "unbounded"; }
	return value.type === "Literal" ? "bounded" : "unknown";
}

/** Apply `Schedule.<member>(...args)` to a schedule with bound `current`. Other combinators keep the bound. */
function applyCombinator(source: SourceCode, current: Bound, member: string, args: readonly ESTree.Expression[]): Bound {
	if (member === "while") { return both([current, "unknown"]); }
	if (limits.has(member) && args[0]) {
		const options = args[0];
		const limit = (key: string) => limitBound(source, staticField(source, options, key, options.range[0]));
		return both([current, limit("times"), limit("duration")]);
	}
	const others = args.map((argument) => scheduleBound(source, argument));
	if (intersections.has(member)) { return both([current, ...others]); }
	if (unions.has(member)) { return every([current, ...others]); }
	return current;
}

/** Apply one `.pipe` step to the bound of the schedule before it. A step that is not a Schedule combinator is unknown. */
function applyStep(source: SourceCode, current: Bound, step: ESTree.Expression): Bound {
	const resolved = resolveConst(source, step);
	// A point-free combinator such as `Schedule.jittered` keeps the bound.
	if (resolved.type !== "CallExpression") {
		return effectMethod(source, resolved, "Schedule") ? current : "unknown";
	}
	const member = effectMethod(source, resolveConst(source, resolved.callee), "Schedule");
	if (!member) { return "unknown"; }
	const args = expressionArguments(resolved);
	return args === null ? "unknown" : applyCombinator(source, current, member, args);
}

/** Whether a schedule expression stops on its own. */
function scheduleBound(source: SourceCode, expression: ESTree.Expression): Bound {
	const node = resolveConst(source, expression);
	const constant = effectMethod(source, node, "Schedule");
	if (constant === "forever") { return "unbounded"; }
	if (constant === "once") { return "bounded"; }
	if (node.type !== "CallExpression") { return "unknown"; }

	const callee = unwrapExpression(node.callee);
	if (callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier" && callee.property.name === "pipe") {
		const args = expressionArguments(node);
		if (args === null || callee.object.type === "Super") { return "unknown"; }
		return args.reduce<Bound>((bound, step) => applyStep(source, bound, step), scheduleBound(source, callee.object));
	}

	const member = effectMethod(source, resolveConst(source, callee), "Schedule");
	if (!member) { return "unknown"; }
	if (unboundedConstructors.has(member)) { return "unbounded"; }
	if (member === "duration") { return "bounded"; }
	const args = expressionArguments(node);
	const [self, ...rest] = args ?? [];
	if (member === "recurs" || member === "during") { return limitBound(source, self); }
	if (self && (member === "min" || member === "max")) {
		const schedules = resolveConst(source, self);
		if (schedules.type === "ArrayExpression" && schedules.elements.length > 0) {
			const binding = wrapped(schedules).parent;
			if (binding?.type === "VariableDeclarator" && binding.id.type === "Identifier" &&
				memberWritten(source, binding.id, node.range[0])) { return "unknown"; }
			const bounds = schedules.elements.map((item): Bound =>
				item === null || item.type === "SpreadElement" ? "unknown" : scheduleBound(source, item));
			return member === "max" ? both(bounds) : every(bounds);
		}
	}
	// Data-first combinators take the schedule first: `Schedule.upTo(schedule, { times: 3 })`.
	if (self && member === "jittered") { return scheduleBound(source, self); }
	if (self === undefined || rest.length === 0) { return "unknown"; }
	return applyCombinator(source, scheduleBound(source, self), member, rest);
}

/** The retry policy argument of an Effect, Stream, or HttpClient retry call, and whether a timeout may bound it. */
interface RetryCall {
	readonly policy: ESTree.Expression;
	readonly timeoutApplies: boolean;
	readonly acceptsOptions: boolean;
	readonly transient: boolean;
}

function retryCall(call: ESTree.CallExpression, source: SourceCode): RetryCall | null {
	const callee = resolveConst(source, call.callee);
	const effectMember = effectMethod(source, callee);
	const httpMember = effectMethod(source, callee, "http/HttpClient");
	let arity: number | null = null;
	if (effectMember === "retry") { arity = 1; }
	else if (effectMember === "retryOrElse") { arity = 2; }
	else if (effectMethod(source, callee, "Stream") === "retry" || httpMember === "retry" || httpMember === "retryTransient") { arity = 1; }
	if (arity === null) { return null; }
	const args = expressionArguments(call);
	if (args === null || args.length < arity) { return null; }
	// The data-first form takes the effect, stream, or client first.
	const policy = args.length === arity ? args[0] : args[1];
	if (policy === undefined) { return null; }
	return {
		policy,
		timeoutApplies: effectMember !== undefined,
		acceptsOptions: effectMember === "retry" || httpMember === "retry" || httpMember === "retryTransient",
		transient: httpMember === "retryTransient",
	};
}

function policyBound(source: SourceCode, retry: RetryCall): Bound {
	const value = resolveConst(source, retry.policy);
	if (!retry.acceptsOptions || value.type !== "ObjectExpression") { return scheduleBound(source, value); }
	const option = (key: string) => {
		const field = staticField(source, value, key, retry.policy.range[0]);
		return field && isUndefined(source, resolveConst(source, field)) ? null : field;
	};
	// A predicate may stop the retry. HttpClient.retryTransient.while only adds retryable errors.
	if (!retry.transient && (option("while") !== null || option("until") !== null)) { return "unknown"; }
	const schedule = option("schedule");
	if (schedule === undefined) { return "unknown"; }
	// Effect.retry and HttpClient default to Schedule.forever when no schedule is supplied.
	const bound = schedule === null ? "unbounded" : scheduleBound(source, schedule);
	return both([bound, limitBound(source, option("times"))]);
}

const isPipeMember = (callee: ESTree.Node): boolean =>
	(callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier" && callee.property.name === "pipe");

/** Whether a call's arguments after the first run as a pipeline: `Effect.fn(body, ...steps)` or `Effect.fn("name")(body, ...steps)`. */
function isEffectFnPipeline(call: ESTree.CallExpression, source: SourceCode): boolean {
	const callee = unwrapExpression(call.callee);
	const fn = callee.type === "CallExpression" ? unwrapExpression(callee.callee) : callee;
	const member = effectMethod(source, resolveConst(source, fn));
	return member === "fn" || member === "fnUntraced";
}

/** A timeout can wrap the retry directly or follow it as a pipeline step. */
function timeoutBound(source: SourceCode, call: ESTree.CallExpression, arity: 1 | 2): Bound | undefined {
	if (call.arguments.length !== arity) { return; }
	const member = effectMethod(source, resolveConst(source, call.callee));
	if (!member || !timeouts.has(member)) { return; }
	const argument = call.arguments[arity - 1];
	if (argument.type === "SpreadElement") { return "unknown"; }
	const duration = member === "timeoutOrElse"
		? staticField(source, argument, "duration", argument.range[0])
		: argument;
	return limitBound(source, duration);
}

/** Whether a later step of the pipeline that `call` runs in is an Effect timeout. */
function hasLaterTimeout(call: ESTree.CallExpression, source: SourceCode): boolean {
	const isTimeoutStep = (step: ESTree.Argument): boolean => {
		if (step.type === "SpreadElement") { return false; }
		const value = resolveConst(source, step);
		if (value.type !== "CallExpression") { return false; }
		const bound = timeoutBound(source, value, 1);
		return bound !== undefined && bound !== "unbounded";
	};
	let current: ESTree.Node = call;
	for (;;) {
		let parent: ESTree.Node | null = current.parent;
		while (parent !== null && unwrapNode(parent) !== parent) {
			current = parent;
			parent = parent.parent;
		}
		if (parent === null) { return false; }
		if (parent.type === "MemberExpression" && parent.object === current && isPipeMember(parent)) {
			const pipeCall: ESTree.Node | null = parent.parent;
			if (pipeCall?.type !== "CallExpression" || pipeCall.callee !== parent) { return false; }
			if (pipeCall.arguments.some(isTimeoutStep)) { return true; }
			current = pipeCall;
			continue;
		}
		if (parent.type !== "CallExpression") { return false; }
		if (parent.arguments[0] === current) {
			const bound = timeoutBound(source, parent, 2);
			if (bound === "unbounded") {
				current = parent;
				continue;
			}
			if (bound !== undefined) { return true; }
		}
		const index = parent.arguments.findIndex((argument) => argument === current);
		if (index < 0) { return false; }
		const callee = unwrapExpression(parent.callee);
		if (!isPipeMember(callee) && !isEffectPipe(source, resolveConst(source, callee)) && !isEffectFnPipeline(parent, source)) { return false; }
		if (parent.arguments.slice(index + 1).some(isTimeoutStep)) { return true; }
		current = parent;
	}
}

/** Require retry policies to stop after a number of attempts or an elapsed time. */
export const noUnboundedRetryRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description: "Require Effect retry policies to have an attempt or duration bound.",
		},
		messages: {
			unboundedRetry:
				"This retry never gives up. Bound it with `times`, `Schedule.upTo({ times })` or `Schedule.upTo({ duration })`, `Schedule.max([schedule, Schedule.recurs(n)])`, or a later `Effect.timeout`.",
		},
	},
	create(context) {
		const source = context.sourceCode;

		return {
			CallExpression(node) {
				const retry = retryCall(node, source);
				if (retry === null) { return; }
				if (policyBound(source, retry) !== "unbounded") { return; }
				if (retry.timeoutApplies && hasLaterTimeout(node, source)) { return; }
				context.report({ node, messageId: "unboundedRetry" });
			},
		};
	},
});
