import { defineRule, type ESTree } from "@oxlint/plugins";

import {
	isMatchPatternObject,
	isStringLiteral,
	propertyName,
} from "../shared/tagged-values.ts";

const testFile = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;
const matchers = new Set(["toEqual", "toStrictEqual", "toMatchObject"]);

// Only follow literal data inside an expectation. Calls, callbacks and the
// actual value passed to expect() still construct values subject to the rule.
function isExpectedValue(node: ESTree.ObjectExpression): boolean {
	let value: ESTree.Expression = node;
	while (true) {
		const parent: ESTree.Node = value.parent;
		if (parent.type === "ArrayExpression") {
			value = parent;
		} else if (
			parent.type === "Property" &&
			parent.value === value &&
			parent.parent.type === "ObjectExpression"
		) {
			value = parent.parent;
		} else {
			if (parent.type !== "CallExpression" || parent.arguments[0] !== value)
				return false;
			const matcher = parent.callee;
			return (
				matcher.type === "MemberExpression" &&
				!matcher.computed &&
				matcher.property.type === "Identifier" &&
				matchers.has(matcher.property.name) &&
				matcher.object.type === "CallExpression" &&
				matcher.object.callee.type === "Identifier" &&
				matcher.object.callee.name === "expect"
			);
		}
	}
}

export const noManualTaggedConstructionRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Construct tagged values with their existing Effect constructor instead of writing `_tag` manually.",
		},
		messages: {
			manualConstruction:
				"Use the existing Schema tagged `.make`, tagged class/error constructor, or Data.taggedEnum variant constructor instead of writing a literal `_tag` object.",
		},
	},
	createOnce(context) {
		return {
			ObjectExpression(node) {
				if (isMatchPatternObject(node)) return;
				const tag = node.properties.find(
					(property) =>
						property.type === "Property" &&
						propertyName(property) === "_tag" &&
						isStringLiteral(property.value),
				);
				if (tag !== undefined) {
					if (testFile.test(context.filename) && isExpectedValue(node)) return;
					context.report({ node: tag, messageId: "manualConstruction" });
				}
			},
		};
	},
});
