#!/usr/bin/env bun

/**
 * generate-api-docs.ts
 *
 * Builds references for core, Effect UI and Storybook, then transforms the output
 * into MDX files for the docs app at apps/docs/app/content/api/.
 *
 * Intended to run as a prebuild step in apps/docs.
 */

import { BunRuntime, BunServices } from "@effect/platform-bun";
import { createProcessor } from "@mdx-js/mdx";
import {
  Array as Arr,
  Config,
  Console,
  Data,
  Effect,
  FileSystem,
  Path,
  pipe,
  Schema,
  Stream,
} from "effect";
import { format } from "prettier";
import remarkGfm from "remark-gfm";
import {
  escapeLineForMdx,
  finalizeApiContent,
  normalizeExampleFences,
  prepareUiReference,
  uiPages,
  validateModuleFiles,
} from "./api-docs-generation";
import { publishApi } from "./api-docs-publication";
import { storybookReference } from "./storybook-reference";

// --- Pure helpers ---

const stripFrontmatter = (content: string): string =>
  content.replace(/^---[\s\S]*?---\n*/, "");

const replaceTocHeader = (content: string): string =>
  content.replace(
    /<h2 class="text-delta">Table of contents<\/h2>/,
    "## Table of contents"
  );

/** Remove docgen's inline contents section (heading + list + separator). */
const stripInlineToc = (content: string): string =>
  content.replace(
    /^## (?:Table of contents|Exports Grouped by Category)\n(?:\n|[ \t]*-[^\n]*\n)*---\n*/m,
    ""
  );

const escapeMdxUnsafe = (content: string): string =>
  pipe(
    content.split("\n"),
    Arr.mapAccum(false, (inCodeBlock, line) => {
      if (line.startsWith("```")) return [!inCodeBlock, line];
      if (inCodeBlock) return [inCodeBlock, line];
      return [inCodeBlock, escapeLineForMdx(line)];
    }),
    ([_, lines]) => lines.join("\n")
  );

/** Bump all headings down one level (h1→h2, h2→h3, etc.) */
const bumpHeadings = (content: string): string =>
  content.replace(/^(#{1,5}) /gm, "#$1 ");

/** Promote the first heading to h1 (page title) */
const promoteFirstHeading = (content: string): string =>
  content.replace(/^#{2,6} /m, "# ");

const transformContent = (content: string, title: string): string =>
  pipe(
    content,
    stripFrontmatter,
    replaceTocHeader,
    stripInlineToc,
    bumpHeadings,
    promoteFirstHeading,
    (text) => text.replace(/^# (\w+)\.ts overview$/m, `# ${title}`),
    escapeMdxUnsafe,
    finalizeApiContent
  );

class DocgenError extends Data.TaggedError("DocgenError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

const readJson = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

const mdxParser = createProcessor({ remarkPlugins: [remarkGfm] });
const stagePage = Effect.fn("Docgen.stagePage")(function* (
  directory: string,
  file: string,
  content: string
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const mdx = yield* Effect.tryPromise({
    try: async () => {
      const formatted = await format(content, { parser: "mdx" });
      mdxParser.parse(formatted);
      return formatted;
    },
    catch: (cause) =>
      new DocgenError({ message: `Cannot prepare ${file}`, cause }),
  });
  yield* fs.writeFileString(path.join(directory, file), mdx);
});

// Core and UI have separate docgen projects for source links and examples.
const generatePackage = Effect.fn("Docgen.generatePackage")(function* (
  name: "effect-boxes" | "effect-boxes-ui",
  root: string,
  work: string,
  stagedApi: string
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const pkg = path.join(root, "packages", name);
  const core = path.join(root, "packages/effect-boxes");
  const ui = name === "effect-boxes-ui";
  const staging = path.join(work, name);
  yield* fs.makeDirectory(staging);
  const sourceDir = path.join(staging, "src");
  const docgenOut = path.join(staging, "output/modules");
  const config = yield* readJson(
    yield* fs.readFileString(path.join(core, "docgen.json"))
  );
  const manifest = yield* readJson(
    yield* fs.readFileString(path.join(pkg, "package.json"))
  );
  yield* fs.writeFileString(
    path.join(staging, "package.json"),
    JSON.stringify({
      homepage: "https://github.com/lloydrichards/effect-boxes",
      ...manifest,
    })
  );
  const coreSources = path.join(core, "src/*");
  if (ui) {
    yield* fs.writeFileString(
      path.join(staging, "tsconfig.json"),
      JSON.stringify({
        extends: "../../tsconfig.docgen.json",
        compilerOptions: {
          strict: true,
          paths: { "effect-boxes/*": [coreSources] },
        },
      })
    );
  }
  yield* fs.writeFileString(
    path.join(staging, "docgen.json"),
    JSON.stringify({
      ...config,
      srcDir: "src",
      outDir: "output",
      parseCompilerOptions: ui ? "tsconfig.json" : "../../tsconfig.docgen.json",
      examplesCompilerOptions: {
        strict: true,
        skipLibCheck: true,
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "Bundler",
        paths: ui
          ? {
              "effect-boxes/*": [coreSources],
              "@effect-boxes/ui": ["../../src/index.ts"],
              "@effect-boxes/ui/testing": ["../../src/testing.ts"],
            }
          : { "effect-boxes/*": ["../../src/*"] },
      },
    })
  );

  // Docgen wraps @example text in its own fence. Normalize only the temporary
  // source copy so the published JSDoc keeps conventional fenced examples.
  yield* fs.copy(path.join(pkg, "src"), sourceDir);
  const sources = yield* fs.readDirectory(sourceDir);
  yield* Effect.forEach(
    sources.filter((file) => file.endsWith(".ts")),
    (file) =>
      Effect.gen(function* () {
        const filePath = path.join(sourceDir, file);
        const source = yield* fs.readFileString(filePath);
        yield* fs.writeFileString(filePath, normalizeExampleFences(source));
      }),
    { discard: true }
  );

  // Run docgen in the staged package; explicit CLI source links avoid docgen's
  // homepage-derived links (this version ignores srcLink in docgen.json).
  yield* Console.log(`Running @effect/docgen for ${name}...`);

  const pathEnv = [
    path.join(core, "node_modules/.bin"),
    path.join(root, "node_modules/.bin"),
    yield* Config.String("PATH").pipe(Config.withDefault("")),
  ].join(":");

  const result = yield* Effect.tryPromise({
    try: async () => {
      const proc = Bun.spawn(
        [
          "docgen",
          "--srcLink",
          `https://github.com/lloydrichards/effect-boxes/blob/main/packages/${name}/src/`,
        ],
        {
          cwd: staging,
          env: { ...process.env, PATH: pathEnv },
          stdout: "pipe",
          stderr: "pipe",
        }
      );
      const [code, stdout, stderr] = await Promise.all([
        proc.exited,
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
      ]);
      return { code, stdout, stderr };
    },
    catch: (cause) =>
      new DocgenError({ message: `Cannot run docgen for ${name}`, cause }),
  });

  if (result.stdout) yield* Console.log(result.stdout);
  if (result.stderr) yield* Console.error(result.stderr);
  if (result.code !== 0) {
    return yield* new DocgenError({
      message: `Docgen failed with exit code ${result.code} for ${name}. Existing API pages were preserved.`,
    });
  }

  const allFiles = yield* fs.readDirectory(docgenOut);
  yield* Effect.try({
    try: () =>
      validateModuleFiles(
        allFiles,
        ui ? Array.from(uiPages.keys()) : undefined
      ),
    catch: (cause) =>
      new DocgenError({ message: `Invalid API modules for ${name}`, cause }),
  });
  const mdFiles = allFiles.filter((file) => file.endsWith(".ts.md"));
  yield* Effect.forEach(
    mdFiles,
    (file) =>
      Effect.gen(function* () {
        const content = yield* fs
          .stream(path.join(docgenOut, file))
          .pipe(Stream.decodeText(), Stream.mkString);
        const moduleName = file.replace(/\.ts\.md$/, "");
        const page = ui ? uiPages.get(moduleName) : undefined;
        const outputName = `${page?.slug ?? moduleName.toLowerCase()}.mdx`;
        yield* stagePage(
          stagedApi,
          outputName,
          transformContent(
            ui ? prepareUiReference(content) : content,
            page?.title ?? moduleName
          )
        );
      }),
    { discard: true }
  );

  return mdFiles.length;
});

const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.resolve(import.meta.dirname, "../../..");
  const apiDir = path.join(root, "apps/docs/app/content/api");
  const staging = yield* fs.makeTempDirectoryScoped({
    directory: path.join(root, "packages/effect-boxes"),
    prefix: ".docgen-",
  });
  const stagedApi = path.join(staging, "api");
  yield* fs.makeDirectory(stagedApi);
  const core = yield* generatePackage("effect-boxes", root, staging, stagedApi);
  const ui = yield* generatePackage(
    "effect-boxes-ui",
    root,
    staging,
    stagedApi
  );

  const storybook = yield* Effect.try({
    try: () => storybookReference(root),
    catch: (cause) =>
      new DocgenError({
        message: "Cannot generate the Storybook reference",
        cause,
      }),
  });
  for (const page of storybook) {
    yield* stagePage(stagedApi, page.file, page.content);
  }

  yield* publishApi(fs, stagedApi, apiDir, path.join(staging, "previous-api"));
  yield* Console.log(`Published ${core + ui + storybook.length} API pages.`);

  yield* Console.log("API docs generation complete.");
}).pipe(Effect.scoped, Effect.provide(BunServices.layer));

BunRuntime.runMain(program);
