import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as BunFileSystem from "@effect/platform-bun/BunFileSystem";
import { Cause, Effect, Exit, FileSystem } from "effect";
import { describe, expect, it } from "vitest";
import {
  escapeLineForMdx,
  finalizeApiContent,
  normalizeExampleFences,
  prepareUiReference,
  uiPages,
  validateModuleFiles,
} from "../../../apps/docs/scripts/api-docs-generation";
import { publishApi } from "../../../apps/docs/scripts/api-docs-publication";
import { storybookReference } from "../../../apps/docs/scripts/storybook-reference";
import storybookPackage from "../../effect-boxes-storybook/package.json";
import corePackage from "../package.json";

const coreModules = Object.keys(corePackage.exports)
  .filter((entry) => entry !== ".")
  .map((entry) => entry.slice(2));

describe("API documentation generation", () => {
  it("links re-exports to the public TSX declaration", () => {
    const pages = storybookReference(resolve(import.meta.dirname, "../../.."));
    const preview = pages.find(
      (page) => page.file === "storybook-preview.mdx"
    )?.content;
    expect(preview).toContain("declare function definePreview<");
    expect(preview).toContain("### TerminalOptions");
    expect(preview).toContain("src/terminal.tsx#L");
    expect(preview).not.toMatch(/### (beforeEach|afterEach|applyDecorators)/);
  });

  it.each([{ types: "./dist/missing.d.ts" }, { default: "./dist/test.js" }])(
    "rejects a mismatched Storybook preview target %o",
    (target) => {
      const entries = storybookPackage.exports;
      expect(() =>
        storybookReference(resolve(import.meta.dirname, "../../.."), {
          ...storybookPackage,
          exports: {
            ...entries,
            "./preview": { ...entries["./preview"], ...target },
          },
        })
      ).toThrow("Storybook export ./preview does not match its source");
    }
  );

  it("makes overview sections siblings of categories and links local references", () => {
    const source =
      "# Box\n### Common tasks\nUse `text` and `Options`. Already [`text`](#text).\n```ts\nconst x = `text`;\n```\n## constructors\n### text\n### Options (interface)\n### Options (interface)";
    const generated = finalizeApiContent(source);
    expect(generated).toContain("# Box\n## Common tasks");
    expect(generated).toContain(
      "Use [`text`](#text) and [`Options`](#options-interface)."
    );
    expect(generated).toContain("Already [`text`](#text).");
    expect(generated).toContain("const x = `text`;");
  });
  it("preserves inline code containing nested generics and quotes prose generics", () => {
    const inline = "`Effect<ReadonlyArray<string>, FrameEncodingError>`";
    expect(escapeLineForMdx(inline)).toBe(inline);
    expect(
      escapeLineForMdx(
        "Return Effect<ReadonlyArray<string>, FrameEncodingError> for each row."
      )
    ).toBe(`Return ${inline} for each row.`);
    expect(escapeLineForMdx("Use ``Box<A>`` with {@link FrameEncoder}.")).toBe(
      "Use ``Box<A>`` with `FrameEncoder`."
    );
  });
  it("leaves one executable fence after docgen wraps a JSDoc example", () => {
    const source = [
      "/**",
      " * Module overview",
      " * ```typescript",
      " * overview()",
      " * ```",
      " * @example",
      " * ```typescript",
      " * example()",
      " * ```",
      " * @category utilities",
      " */",
      "const literal = `\n```typescript\n`;",
    ].join("\n");
    const normalized = normalizeExampleFences(source);
    expect(normalized.split("\n")).toHaveLength(source.split("\n").length);
    expect(normalized).toContain(" * ```typescript\n * overview()\n * ```");
    expect(normalized).toContain(
      " * @example\n *\n * example()\n *\n * @category utilities"
    );
    expect(normalized).toContain("const literal = `\n```typescript\n`;");
    expect(normalizeExampleFences(normalized)).toBe(normalized);
  });

  it("checks UI examples without inventing constructors for incomplete class signatures", () => {
    const example = "**Example**\n\n```ts\nnew HostError({ cause })\n```";
    const incomplete = "**Signature**\n\n```ts\ndeclare class HostError\n```";
    const complete =
      "**Signature**\n\n```ts\ndeclare class Host { run(): void }\n```";
    const generated = prepareUiReference(
      [example, incomplete, complete].join("\n\n")
    );
    expect(generated).toContain("```ts check\nnew HostError({ cause })");
    expect(generated).not.toContain("declare class HostError");
    expect(generated).toContain(complete);
  });

  it("rejects missing modules and unexpected internal modules", () => {
    const files = coreModules.map((name) => `${name}.ts.md`);
    expect(() => validateModuleFiles([...files, "index.md"])).not.toThrow();
    expect(() =>
      validateModuleFiles(files.filter((name) => name !== "Box.ts.md"))
    ).toThrow("Missing: Box.ts.md");
    expect(() => validateModuleFiles([...files, "resolver.ts.md"])).toThrow(
      "unexpected: resolver.ts.md"
    );
    expect(() => validateModuleFiles([])).toThrow("Incomplete API output");
  });
});

it.each([
  {
    problem: "malformed MDX",
    body: "Unclosed <Tag",
    error: "Cannot prepare box.mdx",
  },
  {
    problem: "missing Storybook sources",
    body: "",
    error: "Missing Storybook entry point",
  },
])("keeps the published API on $problem", ({ body, error }) => {
  const root = mkdtempSync(join(tmpdir(), "api-docs-test-"));
  const repository = resolve(import.meta.dirname, "../../..");
  const api = join(root, "apps/docs/app/content/api");
  try {
    mkdirSync(api, { recursive: true });
    writeFileSync(join(api, "existing.mdx"), "Previous complete API page");
    for (const path of [
      "apps/docs/app/nav.config.ts",
      "apps/docs/scripts/generate-api-docs.ts",
      "apps/docs/scripts/api-docs-generation.ts",
      "apps/docs/scripts/api-docs-publication.ts",
      "apps/docs/scripts/storybook-reference.ts",
      "packages/effect-boxes/docgen.json",
      "packages/effect-boxes/package.json",
      "packages/effect-boxes-ui/package.json",
      "packages/effect-boxes-storybook/package.json",
    ]) {
      cpSync(join(repository, path), join(root, path));
    }
    for (const path of ["node_modules", "apps/docs/node_modules"]) {
      symlinkSync(join(repository, path), join(root, path), "dir");
    }

    // With valid pages, generation reaches the missing Storybook sources.
    for (const [name, modules] of [
      ["effect-boxes", coreModules],
      ["effect-boxes-ui", uiPages.keys()],
    ] as const) {
      const src = join(root, "packages", name, "src");
      mkdirSync(src);
      for (const module of modules) {
        writeFileSync(
          join(src, `${module}.ts.md`),
          `# ${module}.ts overview\n\n${module === "Box" ? body : ""}\n`
        );
      }
    }
    const bin = join(root, "packages/effect-boxes/node_modules/.bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, "docgen"),
      "#!/bin/sh\nmkdir output && cp -R src output/modules\n",
      { mode: 0o755 }
    );

    const result = spawnSync(
      "bun",
      ["--no-install", join(root, "apps/docs/scripts/generate-api-docs.ts")],
      { encoding: "utf8" }
    );
    expect(result.status).not.toBe(0);
    expect(result.stdout + result.stderr).toContain(error);
    expect(readFileSync(join(api, "existing.mdx"), "utf8")).toBe(
      "Previous complete API page"
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("API directory replacement", () => {
  it.each(["interruption", "replacement failure"])(
    "restores previous pages after %s and scope cleanup",
    async (failure) => {
      const root = mkdtempSync(join(tmpdir(), "api-publication-test-"));
      const api = join(root, "api");
      mkdirSync(api);
      writeFileSync(join(api, "existing.mdx"), "Previous complete API page");
      try {
        const exit = await Effect.runPromiseExit(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const staging = yield* fs.makeTempDirectoryScoped({
              directory: root,
            });
            const stagedApi = join(staging, "api");
            const previousApi = join(staging, "previous-api");
            yield* fs.makeDirectory(stagedApi);
            yield* fs.writeFileString(
              join(stagedApi, "new.mdx"),
              "New complete API page"
            );
            const publicationFs = FileSystem.FileSystem.of({
              ...fs,
              rename: (from, to) => {
                if (failure === "interruption" && from === api) {
                  return fs
                    .rename(from, to)
                    .pipe(Effect.andThen(Effect.interrupt));
                }
                if (failure === "replacement failure" && from === stagedApi) {
                  return fs.rename(join(staging, "missing"), to);
                }
                return fs.rename(from, to);
              },
            });
            yield* publishApi(publicationFs, stagedApi, api, previousApi);
          }).pipe(Effect.scoped, Effect.provide(BunFileSystem.layer))
        );
        expect(Exit.isFailure(exit)).toBe(true);
        expect(Exit.isFailure(exit) && Cause.hasInterrupts(exit.cause)).toBe(
          failure === "interruption"
        );
        expect(readFileSync(join(api, "existing.mdx"), "utf8")).toBe(
          "Previous complete API page"
        );
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );
});
