import { dirname, relative, resolve, sep } from "node:path";
import { defineRule } from "@oxlint/plugins";

import type { Context, ESTree } from "@oxlint/plugins";

const SERVICE_CONSTRUCTOR_NAME = /^make[A-Z]/u;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;
const SOURCE_EXTENSION = /\.[cm]?[jt]sx?$/u;

function isProjectLocalImport(source: string): boolean {
	return source.startsWith("./") || source.startsWith("../");
}

function getImportedName(specifier: ESTree.ImportSpecifier): string {
	if (specifier.imported.type === "Identifier") return specifier.imported.name;
	return specifier.imported.value;
}

function repositoryPath(cwd: string, filename: string): string {
	return relative(cwd, resolve(cwd, filename)).split(sep).join("/");
}

function protectedModuleOwners(
	context: Context,
): Map<string, string> | undefined {
	const [option] = context.options;
	if (
		option === null ||
		typeof option !== "object" ||
		!("protectedModules" in option) ||
		!Array.isArray(option.protectedModules)
	) {
		return undefined;
	}

	const owners = new Map<string, string>();
	for (const entry of option.protectedModules) {
		if (entry === null || typeof entry !== "object" || Array.isArray(entry)) continue;
		const { module: implementation, owner } = entry;
		if (typeof implementation !== "string" || typeof owner !== "string") continue;
		const module = repositoryPath(context.cwd, implementation).replace(SOURCE_EXTENSION, "");
		owners.set(module, repositoryPath(context.cwd, owner));
	}
	return owners;
}

/** Keep dependency-bearing Effect service constructors local to their owning capability modules. */
export const noServiceConstructorImportsRule = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"Keep configured service implementation modules private to their owners, or disallow project-local make<CapabilityName> imports outside tests and specs by default.",
		},
		messages: {
			serviceConstructorImport:
				'Do not import Effect service constructor "{{name}}" into runtime code. Import the owning Layer, yield the contextual service, and allow its requirements to propagate to the composition root.',
			protectedModuleImport:
				'Only "{{owner}}" may access "{{module}}" directly. Import the service or Layer from its owner.',
		},
		schema: [
			{
				type: "object",
				properties: {
					protectedModules: {
						type: "array",
						minItems: 1,
						items: {
							type: "object",
							properties: {
								module: { type: "string", minLength: 1 },
								owner: { type: "string", minLength: 1 },
							},
							required: ["module", "owner"],
							additionalProperties: false,
						},
					},
				},
				required: ["protectedModules"],
				additionalProperties: false,
			},
		],
	},
	create(context) {
		const owners = protectedModuleOwners(context);
		if (owners !== undefined) {
			const file = repositoryPath(context.cwd, context.filename);
			const checkImport = (node: ESTree.Node, source: string) => {
				if (!isProjectLocalImport(source)) return;
				const module = repositoryPath(
					context.cwd,
					resolve(dirname(context.filename), source),
				).replace(SOURCE_EXTENSION, "");
				const owner = owners.get(module);
				if (owner === undefined || file === owner) return;
				context.report({ node, messageId: "protectedModuleImport", data: { module, owner } });
			};
			return {
				ImportDeclaration(node) {
					checkImport(node.source, node.source.value);
				},
				ExportNamedDeclaration(node) {
					if (node.source) checkImport(node.source, node.source.value);
				},
				ExportAllDeclaration(node) {
					checkImport(node.source, node.source.value);
				},
				ImportExpression(node) {
					if (node.source.type === "Literal" && typeof node.source.value === "string") {
						checkImport(node.source, node.source.value);
					}
				},
			};
		}

		const isTestFile = TEST_FILE.test(context.filename.replaceAll("\\", "/"));

		return {
			ImportDeclaration(node) {
				if (isTestFile || !isProjectLocalImport(node.source.value)) return;

				for (const specifier of node.specifiers) {
					if (specifier.type !== "ImportSpecifier") continue;

					const importedName = getImportedName(specifier);
					if (!SERVICE_CONSTRUCTOR_NAME.test(importedName)) continue;

					context.report({
						node: specifier,
						messageId: "serviceConstructorImport",
						data: { name: importedName },
					});
				}
			},
		};
	},
});
