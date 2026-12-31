import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { installs, syncInstalls } from "./docs-installs";

syncInstalls(false);
const root = resolve(import.meta.dirname, "..");
const latest = process.argv.includes("--latest");
const registry = process.argv.includes("--registry");
assert.ok(!(registry && latest), "Choose either --registry or --latest");

function pack(name: string, cwd: string): string {
  const tar = execFileSync(
    "npm",
    ["pack", "--ignore-scripts", "--silent", "--pack-destination", cwd],
    {
      cwd: join(root, "packages", name),
      encoding: "utf8",
    }
  );
  return join(cwd, tar.trim());
}

function example(file: string, path: string): string {
  const source = readFileSync(
    join(root, "apps/docs/app/content", file),
    "utf8"
  );
  const block = source.split(`\`\`\`typescript check file=${path}`)[1];
  assert.ok(block, `Missing ${path} in ${file}`);
  return block.slice(block.indexOf("\n") + 1, block.indexOf("\n```"));
}

function verify(cwd: string, entry: "ui" | "core"): void {
  writeFileSync(join(cwd, "package.json"), '{"private":true,"type":"module"}');
  const run = (command: string, ...args: string[]) => {
    const result = spawnSync(command, args, {
      cwd,
      encoding: "utf8",
      timeout: 180_000,
    });
    if (result.error) throw result.error;
    const output = result.stdout + result.stderr;
    if (result.status !== 0)
      throw new Error(`${command} ${args[0]} failed\n${output}`);
    return output;
  };
  const install = (key: keyof typeof installs) => {
    // Use the same arguments as the checked Markdown without executing a shell.
    const args = installs[key]
      .join(" ")
      .split(/\s+/)
      .slice(2)
      .map((arg) => {
        const spec = arg.replaceAll('"', "");
        if (spec.startsWith("-") || registry) return spec;
        if (/^@effect-boxes\/ui(@|$)/.test(spec))
          return pack("effect-boxes-ui", cwd);
        if (/^@effect-boxes\/storybook(@|$)/.test(spec))
          return pack("effect-boxes-storybook", cwd);
        if (!latest && spec.startsWith("effect-boxes@")) {
          return run(
            "bun",
            join(root, "packages/effect-boxes/scripts/pack-for-example.ts"),
            spec.slice("effect-boxes@".length),
            cwd
          ).trim();
        }
        return latest ? spec.replace(/@[^@]+$/, "@latest") : spec;
      });
    run(
      "npm",
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      ...args
    );
  };
  const write = (path: string, code: string) =>
    writeFileSync(join(cwd, path), code);
  const counter = (path: string) =>
    example("tutorials/ticket-counter.mdx", path);
  const story = (path: string) => example("guides/using-storybook.mdx", path);
  install(entry);
  mkdirSync(join(cwd, "src"));
  mkdirSync(join(cwd, ".storybook"));
  if (entry === "ui") {
    for (const path of ["counter.ts", "check.ts", "src/counter.stories.ts"]) {
      write(path, counter(path));
    }
    assert.equal(run("node", "check.ts").trim(), "Confirmed for 2");
  }
  install("storybook");
  run("npm", "ls", "--all", "effect", "effect-boxes", "storybook");
  if (latest) {
    install("browser");
    run(
      "npm",
      "ls",
      "--all",
      "storybook",
      "vitest",
      "@vitest/browser-playwright",
      "playwright"
    );
    return;
  }
  write(".storybook/preview.ts", story(".storybook/preview.ts"));
  write("src/status.stories.ts", story("src/status.stories.ts"));
  const main = story(".storybook/main.ts");
  write(".storybook/main.ts", main);
  if (entry === "ui") {
    install("browser");
    write("vitest.config.ts", story("vitest.config.ts"));
    write("src/animation.stories.ts", story("src/animation.stories.ts"));
    write(
      ".storybook/main.ts",
      main.replace(
        "framework:",
        'addons: ["@storybook/addon-vitest"],\n  framework:'
      )
    );
    run("npm", "ls", "--all", "effect", "vitest", "storybook");
    run("npx", "--no-install", "vitest", "run");
  }
  // Storybook can exit successfully even if its React preset failed to load.
  const output = run(
    "npx",
    "--no-install",
    "storybook",
    "build",
    "--disable-telemetry",
    "--quiet"
  );
  assert.doesNotMatch(output, /Failed to load preset/i);
}

for (const entry of ["core", "ui"] as const) {
  const dir = mkdtempSync(join(tmpdir(), "boxes-install-"));
  try {
    verify(dir, entry);
    console.log(`Verified ${entry} install and Storybook setup`);
  } catch (error) {
    if (!latest) throw error;
    console.warn(
      `Latest dependency check failed for ${entry}`,
      error instanceof Error ? error.message : error
    );
    process.exitCode = 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
