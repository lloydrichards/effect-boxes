import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import { posix } from "node:path";
import ts from "typescript-6";
import { checkServiceKeys } from "./anti-slop/service-keys.mjs";

const workspace = /^(effect-boxes|@effect-boxes\/(?:ui|storybook))(?:\/|$)/;
const library = /^packages\/(effect-boxes(?:-storybook|-ui)?)\/src\//;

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
  for (const [line, value] of text.split("\n").entries()) {
    if (
      /^\s*(?:\/\/|\/\*+|\*)\s*(?:(?:oxlint|eslint)-disable|@ts-(?:ignore|nocheck))/.test(
        value
      )
    ) {
      errors.push(
        `${file}:${line + 1}: Remove the suppression or narrow the rule in the reviewed policy`
      );
    }
    if (
      /^\s*\/\/\s*@ts-expect-error/.test(value) &&
      (!/(?:\.test\.|\.types\.|\/tests\/|\/compatibility\/)/.test(file) ||
        !/@ts-expect-error\s+.{10}/.test(value))
    ) {
      errors.push(
        `${file}:${line + 1}: Explain the expected compiler error in a test fixture`
      );
    }
  }
  return errors;
}

export function boundaries(files) {
  return [
    ...checkServiceKeys(files.filter((file) => library.test(file))),
    ...files.flatMap((file) => checkSource(file, readFileSync(file, "utf8"))),
  ];
}
