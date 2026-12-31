import { defineRule, type ESTree } from "@oxlint/plugins";

const equalityOperators = new Set(["==", "===", "!=", "!=="]);

function dispatch(statement: ESTree.Statement) {
	if (statement.type !== "IfStatement" || statement.alternate) return;
	const { test, consequent } = statement;
	const result = consequent.type === "BlockStatement" ? consequent.body.at(-1) : consequent;
	if (result?.type !== "ReturnStatement" || test.type !== "BinaryExpression" || test.operator !== "===") return;
	if (consequent.type === "BlockStatement" &&
		consequent.body.slice(0, -1).some((step) => step.type !== "VariableDeclaration")) return;
	const { left, right } = test;
	if (left.type !== "MemberExpression" || left.computed || left.object.type !== "Identifier" ||
		left.property.type !== "Identifier" || !["$type", "action", "kind"].includes(left.property.name)) return;
	if (right.type === "Literal" && typeof right.value === "string")
		return left.object.name + "." + left.property.name;
	if (right.type === "MemberExpression" && right.object.type === "Identifier" && /^[A-Z]/u.test(right.object.name))
		return left.object.name + "." + left.property.name + ":" + right.object.name;
}

export const preferEffectMatchRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Use Effect Match for repeated dispatch on one value.",
		},
		messages: {
			preferMatch:
				"Use Effect Match for exhaustive dispatch on the same value.",
		},
	},
	createOnce(context) {
		const isLiteral = (node: ESTree.Node): boolean =>
			node.type === "Literal" ||
			(node.type === "TemplateLiteral" && node.expressions.length === 0);

		const comparedValue = (node: ESTree.Expression): string | undefined => {
			if (
				node.type !== "BinaryExpression" ||
				!equalityOperators.has(node.operator)
			) {
				return undefined;
			}
			if (isLiteral(node.left)) return context.sourceCode.getText(node.right);
			if (isLiteral(node.right)) return context.sourceCode.getText(node.left);
			return undefined;
		};

		return {
			BlockStatement(node) {
				let previous: string | undefined;
				for (const statement of node.body) {
					if (
						statement.type === "VariableDeclaration" && statement.kind === "const" &&
						statement.declarations.every(({ id, init }) => id.type === "Identifier" && init && isLiteral(init))
					) continue;
					const current = dispatch(statement);
					if (current && current === previous) {
						context.report({ node: statement, messageId: "preferMatch" });
						return;
					}
					previous = current;
				}
			},
			ConditionalExpression(node) {
				if (node.parent?.type === "ConditionalExpression") return;
				const value = comparedValue(node.test);
				if (value === undefined) return;

				let alternate = node.alternate;
				let literalChecks = 1;
				while (alternate.type === "ConditionalExpression") {
					if (comparedValue(alternate.test) !== value) return;
					literalChecks += 1;
					alternate = alternate.alternate;
				}

				if (literalChecks > 1) {
					context.report({ node, messageId: "preferMatch" });
				}
			},
		};
	},
});
