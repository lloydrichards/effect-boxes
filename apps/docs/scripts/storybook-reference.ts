import assert from "node:assert/strict";
import { join, relative } from "node:path";
import { Order } from "effect";
import * as ts from "typescript-6";
import storybookPackage from "../../../packages/effect-boxes-storybook/package.json";
import { storybookPages } from "../app/nav.config";
import { escapeLineForMdx, finalizeApiContent } from "./api-docs-generation";

const fence = "```";

// Docgen scans .ts only. Follow the package exports with TypeScript so TSX
// components and re-exported types link back to their original declarations.
export function storybookReference(
  root: string,
  manifest = storybookPackage
): Array<{ file: string; content: string }> {
  const src = join(root, "packages/effect-boxes-storybook/src");
  const entries = storybookPages.flatMap((page) => page.entries);
  assert.deepEqual(
    [...entries].sort(Order.String),
    Object.keys(manifest.exports)
      .filter((key) => key !== "./styles.css")
      .sort(Order.String),
    "Register every Storybook entry point in the docs navigation"
  );
  // Doc generation also runs before the package is built. Check the emitted
  // paths against the source files without relying on an existing dist tree.
  const source = (key: string) =>
    join(src, key === "." ? "index.tsx" : `${key}.ts`);
  for (const [entry, targets] of Object.entries(manifest.exports)) {
    if (entry === "./styles.css") continue;
    const file = relative(src, source(entry)).replace(/\.tsx?$/, "");
    const types = `./dist/${file}.d.ts`;
    const runtime = `./dist/${file}.js`;
    const expected =
      entry === "." || entry === "./ansi"
        ? { types, import: runtime }
        : { types, default: runtime };
    assert.deepEqual(
      targets,
      entry === "./ansi" ? { ...expected, bun: `./src/${file}.ts` } : expected,
      `Storybook export ${entry} does not match its source`
    );
  }
  const program = ts.createProgram(entries.map(source), {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    types: [],
    paths: { "effect-boxes/*": [join(root, "packages/effect-boxes/src/*.ts")] },
  });
  const checker = program.getTypeChecker();

  function renderEntry(entry: string): string {
    const file = program.getSourceFile(source(entry));
    const module = file && checker.getSymbolAtLocation(file);
    assert.ok(module, `Missing Storybook entry point: ${entry}`);
    const path = manifest.name + entry.slice(1);
    const sections: string[] = [];
    for (const exported of checker.getExportsOfModule(module)) {
      const symbol =
        exported.flags & ts.SymbolFlags.Alias
          ? checker.getAliasedSymbol(exported)
          : exported;
      const definition = symbol.declarations?.[0];
      assert.ok(definition, `Unresolved export: ${path}#${exported.name}`);
      if (symbol.getJsDocTags(checker).some((tag) => tag.name === "internal"))
        continue;

      // Describe upstream bindings at our re-export, without copying third-party declarations.
      const external = definition.getSourceFile().isDeclarationFile;
      const local = external ? exported : symbol;
      const node = local.declarations?.[0];
      assert.ok(node, `Missing declaration: ${exported.name}`);
      const text = ts.displayPartsToString(
        local.getDocumentationComment(checker)
      );
      assert.ok(text, `Missing JSDoc: ${path}#${exported.name}`);
      const sourceFile = node.getSourceFile();
      const { line } = sourceFile.getLineAndCharacterOfPosition(
        node.getStart()
      );
      const url = `https://github.com/lloydrichards/effect-boxes/blob/main/${relative(root, sourceFile.fileName)}#L${line + 1}`;
      const name = exported.name;
      let signature: string;
      if (ts.isFunctionDeclaration(definition)) {
        const call = checker.getSignatureFromDeclaration(definition);
        assert.ok(call, `Missing signature: ${name}`);
        signature = `declare function ${name}${checker.signatureToString(call, definition, ts.TypeFormatFlags.NoTruncation)};`;
      } else if (ts.isExportSpecifier(node)) {
        signature = `import { ${node.getText()} } from "${path}";`;
      } else if (ts.isVariableDeclaration(node)) {
        signature = `declare const ${name}: ${checker.typeToString(checker.getTypeAtLocation(node))};`;
      } else {
        assert.ok(
          ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node),
          `Unsupported export: ${name}`
        );
        signature = node.getText();
      }
      const parts = [
        `### ${name}`,
        text.split("\n").map(escapeLineForMdx).join("\n"),
      ];
      for (const tag of local.getJsDocTags(checker)) {
        if (tag.name === "example") {
          const code = ts.displayPartsToString(tag.text);
          assert.ok(
            code.startsWith(`${fence}typescript\n`),
            `Expected a TypeScript example for ${name}`
          );
          parts.push(
            "**Example**",
            code.replace("typescript\n", "typescript check\n")
          );
        }
      }
      parts.push(
        signature.startsWith("import ") ? "**Import**" : "**Signature**",
        `${fence}ts\n${signature}\n${fence}`,
        `[Source](${url})`
      );
      sections.push(parts.join("\n\n"));
    }
    assert.ok(sections.length, `No public Storybook exports: ${path}`);
    const heading =
      entry === "./node"
        ? "Node configuration"
        : entry === "./preset"
          ? "Framework preset"
          : "Exports";
    return [`## ${heading}`, `\`${path}\``, ...sections].join("\n\n");
  }

  return storybookPages.map((page) => ({
    file: `${page.href.slice("/api/".length)}.mdx`,
    content: finalizeApiContent(
      [
        `# ${page.label}`,
        page.description,
        "[Install and configure Storybook](/guides/using-storybook#install-and-configure-storybook)",
        ...page.entries.map(renderEntry),
      ].join("\n\n")
    ),
  }));
}
