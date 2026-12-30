import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("keeps authored peer ranges when Changesets versions compatible patch releases", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const fixture = mkdtempSync(join(tmpdir(), "effect-boxes-release-peers-"));
  const config: unknown = JSON.parse(
    readFileSync(join(root, ".changeset/config.json"), "utf8")
  );
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    throw new Error("Expected an object Changesets configuration");
  }
  const core = {
    name: "effect-boxes",
    version: "0.18.2",
    peerDependencies: { effect: ">=4.0.0" },
  };
  const companion = {
    name: "@effect-boxes/storybook",
    version: "0.2.0",
    peerDependencies: {
      effect: "^4.0.0",
      "effect-boxes": "^0.18.1",
      react: "^18.0.0 || ^19.0.0",
      storybook: "~11.0.2",
    },
  };
  const json = (path: string, value: unknown) =>
    writeFileSync(join(fixture, path), JSON.stringify(value, null, 2));
  try {
    mkdirSync(join(fixture, ".changeset"));
    mkdirSync(join(fixture, "packages/core"), { recursive: true });
    mkdirSync(join(fixture, "packages/companion"));
    symlinkSync(join(root, "node_modules"), join(fixture, "node_modules"));
    json("package.json", {
      name: "release-peer-fixture",
      private: true,
      packageManager: "bun@1.5.0",
      workspaces: ["packages/*"],
    });
    // Changelog formatting is unrelated to range updates and would require GitHub metadata.
    json(".changeset/config.json", { ...config, changelog: false });
    // Bun workspace discovery requires a lockfile even though this fixture never installs.
    json("bun.lock", { lockfileVersion: 1, workspaces: {}, packages: {} });
    json("packages/core/package.json", core);
    json("packages/companion/package.json", companion);
    writeFileSync(
      join(fixture, ".changeset/compatible-dependencies.md"),
      '---\n"effect-boxes": patch\n"@effect-boxes/storybook": patch\n---\n\nRefresh compatible dependencies.\n'
    );
    const result = spawnSync(
      join(root, "node_modules/.bin/changeset"),
      ["version"],
      { cwd: fixture, encoding: "utf8", timeout: 30_000 }
    );
    expect(result.error).toBeUndefined();
    expect(result).toMatchObject({ status: 0 });
    expect(
      JSON.parse(
        readFileSync(join(fixture, "packages/core/package.json"), "utf8")
      )
    ).toEqual({ ...core, version: "0.18.3" });
    expect(
      JSON.parse(
        readFileSync(join(fixture, "packages/companion/package.json"), "utf8")
      )
    ).toEqual({ ...companion, version: "0.2.1" });
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
