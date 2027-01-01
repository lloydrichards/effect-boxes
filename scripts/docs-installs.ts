import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import docs from "../apps/docs/package.json";
import core from "../packages/effect-boxes/package.json";
import storybook from "../packages/effect-boxes-storybook/package.json";
import ui from "../packages/effect-boxes-ui/package.json";

const tools = docs.devDependencies;
const preset = storybook.dependencies["@storybook/react-vite"];
assert.equal(preset, tools.storybook, "Match Storybook to the React preset");
assert.equal(
  preset,
  tools["@storybook/addon-vitest"],
  "Match the Storybook addon"
);
assert.equal(
  tools.vitest,
  tools["@vitest/browser-playwright"],
  "Match Vitest's browser provider"
);

// Changesets assigns the first version in the release PR. Never instruct
// readers to install the workspace placeholder.
const uiPackage = ui.version === "0.0.0" ? ui.name : `${ui.name}@${ui.version}`;
const peers = ui.peerDependencies;
const framework = storybook.peerDependencies;
export const installs = {
  ui: [
    `npm install --save-exact ${uiPackage} effect-boxes@${core.version}`,
    `effect@${peers.effect} @effect/platform-node@${docs.dependencies["@effect/platform-node"]}`,
  ],
  core: [
    `npm install "effect-boxes@${framework["effect-boxes"]}" "effect@${framework.effect}"`,
  ],
  storybook: [
    `npm install -D --save-exact ${storybook.name}@${storybook.version}`,
    `storybook@${preset} "vite@${framework.vite}"`,
    '"react@^19" "react-dom@^19"',
    '"@types/react@^19" "@types/react-dom@^19" "typescript@^6"',
  ],
  browser: [
    `npm install -D --save-exact @storybook/addon-vitest@${preset}`,
    `vitest@${tools.vitest} @vitest/browser-playwright@${tools["@vitest/browser-playwright"]} playwright@${tools.playwright}`,
  ],
};

const files = {
  "apps/docs/app/content/tutorials/ticket-counter.mdx": ["ui"],
  "apps/docs/app/content/guides/using-effect-ui.mdx": ["ui"],
  "packages/effect-boxes-ui/README.md": ["ui"],
  "apps/docs/app/content/guides/using-storybook.mdx": [
    "core",
    "storybook",
    "browser",
  ],
  "packages/effect-boxes-storybook/README.md": ["storybook"],
} satisfies Record<string, ReadonlyArray<keyof typeof installs>>;

export function syncInstalls(write: boolean): void {
  for (const [file, keys] of Object.entries(files)) {
    const path = resolve(import.meta.dirname, "..", file);
    const source = readFileSync(path, "utf8");
    let updated = source;
    for (const key of keys) {
      const marker = `\`\`\`sh install=${key}\n`;
      const parts = updated.split(marker);
      assert.equal(
        parts.length,
        2,
        `${file}: expected one install=${key} block`
      );
      const end = updated.indexOf("\n```", updated.indexOf(marker));
      assert.ok(
        end >= 0 && updated.slice(end + 4, end + 5).trim() === "",
        `${file}: unclosed install=${key} block`
      );
      // The unversioned README must not send readers to a staged placeholder.
      const warning =
        file === "packages/effect-boxes-ui/README.md" && ui.version === "0.0.0"
          ? "# Wait for the first public UI release before installing.\n"
          : "";
      updated =
        parts[0] +
        marker +
        warning +
        installs[key].join(" \\\n  ") +
        updated.slice(end);
    }
    if (updated === source) continue;
    if (!write) throw new Error(`${file}: run bun run docs:sync-installs`);
    writeFileSync(path, updated);
  }
}

if (import.meta.main) syncInstalls(process.argv.includes("--write"));
