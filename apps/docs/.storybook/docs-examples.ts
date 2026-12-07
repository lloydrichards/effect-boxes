import { readFile } from "node:fs/promises";
import { createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import * as ts from "typescript-6";
import { visit } from "unist-util-visit";
import { type Plugin, transformWithOxc } from "vite";

const processor = createProcessor({ remarkPlugins: [remarkGfm] });

export function docsExamples(): Plugin {
  return {
    name: "effect-boxes-docs-examples",
    enforce: "pre",
    async load(id) {
      const match = /^(.+\.mdx)\?storybook-example=([\w-]+)&as=[\w-]+$/.exec(
        id
      );
      if (!match) return;
      const [, file, name] = match;
      if (!file || !name) return;
      this.addWatchFile(file);
      const document = processor.parse(await readFile(file, "utf8"));
      const examples: { code: string; binding: string }[] = [];
      visit(document, "code", (node) => {
        const metadata = node.meta?.split(/\s+/);
        if (node.lang !== "typescript" || !metadata?.includes("check")) return;
        for (const token of metadata) {
          if (!token.startsWith("storybook=")) continue;
          const [key, binding = key] = token
            .slice("storybook=".length)
            .split(":");
          if (key === name && binding)
            examples.push({ code: node.value, binding });
        }
      });
      const [example] = examples;
      if (!example || examples.length !== 1) {
        this.error(
          `${file} must have one checked Storybook example for ${name}`
        );
      }
      const source = ts.createSourceFile(
        `${file}.ts`,
        example.code,
        ts.ScriptTarget.ESNext
      );
      // The browser supplies the platform services and renders the exported value.
      const statements = source.statements.filter((statement) => {
        if (
          ts.isImportDeclaration(statement) &&
          ts.isStringLiteral(statement.moduleSpecifier)
        ) {
          return statement.moduleSpecifier.text !== "@effect/platform-node";
        }
        return !(
          ts.isExpressionStatement(statement) &&
          ts.isCallExpression(statement.expression) &&
          ["NodeRuntime.runMain", "console.log"].includes(
            statement.expression.expression.getText(source)
          )
        );
      });
      const code = statements
        .map((node) => node.getFullText(source))
        .join("\n");
      return transformWithOxc(
        `${code}\nexport default ${example.binding};`,
        `${file}.ts`
      );
    },
  };
}
