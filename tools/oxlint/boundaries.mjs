import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { posix } from "node:path";
import ts from "typescript-6";
import { checkServiceKeys } from "./anti-slop/service-keys.mjs";

const workspace = /^(effect-boxes|@effect-boxes\/(?:ui|storybook))(?:\/|$)/;
const library = /^packages\/(effect-boxes(?:-storybook|-ui)?)\/src\//;

// Package build projects include the whole src directory. A filename alone
// must never grant test-only permissions to a module that ships to consumers.
export function fixtureKind(file) {
  if (/^packages\/[^/]+\/src\//.test(file)) return;
  if (/^packages\/[^/]+\/compatibility\//.test(file)) return "consumer";
  if (
    /\/(?:tests|__tests__)\//.test(file) ||
    /\.(?:test|spec)\.[cm]?tsx?$/.test(file) ||
    file === "apps/docs/stories/support/renderer.types.tsx"
  )
    return "test";
}

function violation(file, specifier) {
  const source = library.exec(file)?.[0];
  if (
    workspace.test(specifier) &&
    /\/(?:src|dist|internal)(?:\/|$)/.test(specifier)
  ) {
    return "Import a public package entry point";
  }
  if (!source) return;
  if (
    file.startsWith("packages/effect-boxes-storybook/") &&
    /^\.\.\/[a-z]+\.css$/.test(specifier)
  )
    return;
  if (
    specifier.startsWith(".") &&
    !posix.join(posix.dirname(file), specifier).startsWith(source)
  ) {
    return "Relative imports must stay inside the package source directory";
  }
  if (
    specifier.startsWith("@effect-boxes/") ||
    specifier.startsWith("@repo/")
  ) {
    return "Packages cannot depend on the host or demo workspaces";
  }
  const preset = file === "packages/effect-boxes-storybook/src/preset.ts";
  if (
    (isBuiltin(specifier) && !(preset && specifier === "node:url")) ||
    /^(bun$|bun:|@effect\/platform-(bun|node))/.test(specifier)
  ) {
    return "Keep platform-specific imports in application entry points";
  }
}

export function checkSource(file, text) {
  const errors = [];
  for (const imported of ts.preProcessFile(text, true, true).importedFiles) {
    const message = violation(file, imported.fileName);
    if (message) errors.push(`${file}: ${message} (${imported.fileName})`);
  }
  if (!/(?:oxlint|eslint)-disable|@ts-/.test(text)) return errors;

  // Read comments, including trailing directives, without treating examples
  // in string literals as suppressions.
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  const positions = new Set();
  function visit(node) {
    const comments = [
      ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
      ...(ts.getTrailingCommentRanges(text, node.end) ?? []),
    ];
    for (const { pos, end } of comments) {
      if (positions.has(pos)) continue;
      positions.add(pos);
      const content = text
        .slice(pos, end)
        .replace(/^\/(?:\/+|\*+)|\*\/$/g, "")
        .trim();
      const line = source.getLineAndCharacterOfPosition(pos).line + 1;
      if (
        /^(?:(?:oxlint|eslint)-disable|@ts-(?:ignore|nocheck))/m.test(content)
      ) {
        errors.push(
          `${file}:${line}: Remove the suppression or narrow the rule in the reviewed policy`
        );
      }
      if (
        /@ts-expect-error/.test(content) &&
        (!fixtureKind(file) || !/@ts-expect-error\s+.{10}/.test(content))
      ) {
        errors.push(
          `${file}:${line}: Explain the expected compiler error in a test fixture`
        );
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return errors;
}

export function boundaries(files) {
  return [
    ...checkServiceKeys(files.filter((file) => library.test(file))),
    ...files.flatMap((file) => checkSource(file, readFileSync(file, "utf8"))),
  ];
}
