import { defineRule, type ESTree } from "@oxlint/plugins";

import { isStringLiteral, propertyName } from "../shared/tagged-values.ts";

function isLocalAlias(node: ESTree.Node) {
	if (node.type !== "TSTypeAliasDeclaration") return false;
	const scope = node.parent;
	if (scope.type === "ExportNamedDeclaration") return false;
	if (scope.type !== "Program" && scope.type !== "TSModuleBlock") return true;
	return !scope.body.some((item) =>
		item.type === "ExportNamedDeclaration" && !item.source &&
		item.specifiers.some(({ local }) => local.type === "Identifier" && local.name === node.id.name)
	);
}

const literalTag = (type: ESTree.TSType, field: string): string | undefined => {
	if (type.type === "TSParenthesizedType") {
		return literalTag(type.typeAnnotation, field);
	}
	if (type.type === "TSIntersectionType") {
		return type.types.map((part) => literalTag(part, field)).find((tag) => tag !== undefined);
	}
	if (type.type !== "TSTypeLiteral") return undefined;

	for (const member of type.members) {
		if (
			member.type !== "TSPropertySignature" ||
			propertyName(member) !== field
		) {
			continue;
		}
		const annotation = member.typeAnnotation?.typeAnnotation;
		if (
			annotation?.type === "TSLiteralType" &&
			isStringLiteral(annotation.literal)
		) {
			return annotation.literal.value;
		}
	}
	return undefined;
};

export const noManualTaggedUnionRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Define internal tagged unions with Data.TaggedEnum or derive them from a Schema.",
		},
		messages: {
			manualUnion:
				"Use Data.TaggedEnum for internal variants or derive this tagged union from a Schema.",
		},
	},
	createOnce(context) {
		return {
			TSUnionType(node) {
				const local = isLocalAlias(node.parent);
				for (const field of local ? ["_tag", "action", "$type", "kind"] : ["_tag"]) {
					const tags = node.types.map((part) => literalTag(part, field));
					if (field !== "_tag" && tags.includes(undefined)) continue;
					if (new Set(tags.filter((tag) => tag !== undefined)).size < 2) continue;
					context.report({ node, messageId: "manualUnion" });
					return;
				}
			},
		};
	},
});
