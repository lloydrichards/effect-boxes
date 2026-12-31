import { defineRule, type ESTree, type SourceCode } from "@oxlint/plugins";

import { resolveVariable } from "../../shared/scope.ts";

// Extract and Exclude use a structural selector to filter an existing union.
// Only the second argument of the built-in utility has this meaning.
function isSelector(node: ESTree.TSPropertySignature, source: SourceCode): boolean {
	const shape = node.parent;
	if (shape.type !== "TSTypeLiteral" || shape.members.length !== 1) return false;
	const args = shape.parent;
	if (args.type !== "TSTypeParameterInstantiation" || args.params[1] !== shape) return false;
	const ref = args.parent;
	if (ref.type !== "TSTypeReference" || ref.typeName.type !== "Identifier") return false;
	const name = ref.typeName;
	if (name.name !== "Extract" && name.name !== "Exclude") return false;
	const variable = resolveVariable(source, name);
	return variable === null || variable.defs.length === 0;
}

const isTagKey = (key: ESTree.Node): boolean =>
	(key.type === "Identifier" && key.name === "_tag") ||
	(key.type === "Literal" && key.value === "_tag");

export const noManualTaggedTypeRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Derive tagged types from a tagged Schema or Data constructor instead of declaring `_tag` in a type or interface.",
		},
		messages: {
			manualTaggedType:
				"Do not declare `_tag` by hand. Define the value with Schema.TaggedStruct, Schema.TaggedClass, Schema.TaggedError, Schema.TaggedUnion, Data.TaggedClass, Data.TaggedError, or Data.taggedEnum, then infer the type from it, e.g. `export type X = typeof X.Type`.",
		},
	},
	createOnce(context) {
		return {
			TSPropertySignature(node) {
				if (isTagKey(node.key) && !isSelector(node, context.sourceCode)) {
					context.report({ node, messageId: "manualTaggedType" });
				}
			},
		};
	},
});
