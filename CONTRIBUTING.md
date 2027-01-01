# Contributing to Effect Boxes

## Set up a checkout

Use Node.js 24 and the Bun version in [package.json](package.json).
If you use Nix, run `nix develop` in the repository root to get both tools.

```sh
bun install --frozen-lockfile
bun run build
```

Build once before running individual tests or examples. The workspaces import
each other through their compiled package exports.

## Find the code

| To change | Start here |
| --- | --- |
| Layout, rendering, or prompts | [effect-boxes](packages/effect-boxes) |
| The Effect UI terminal host | [@effect-boxes/ui](packages/effect-boxes-ui) |
| Storybook controls or terminal stories | [Storybook framework](packages/effect-boxes-storybook) and [stories](apps/docs/stories) |
| Guides and tutorials | [Docs](apps/docs) |
| Runnable terminal examples | [Scratchpad](apps/scratchpad) |

Run `bun run --cwd apps/scratchpad dev` to try an example.
For a focused test, use the package’s Vitest script. For example, run
`bun run --cwd packages/effect-boxes test tests/box.test.ts` to check Box behavior.

## Check your change

For a bug fix, show the failure in the smallest example that exercises the
public API. Extend an existing test or story when it already covers that behavior.

For a public API change, update the JSDoc example in the source module.
Run `bun run build` to regenerate the API pages and include the resulting
changes in your pull request. Edit guides and tutorials directly.

Run the workspace checks from the repository root.

```sh
bun run test
bun run type-check
bun run lint
```

Use `bun run docs:check` for documentation examples. If lint reports a
resolved finding, follow the [lint guide](tools/oxlint/README.md) to update
the baseline.

## Open a pull request

Describe what changed for users and how you verified it. For a change that
needs a package release, run `bunx changeset`. Select the affected packages
and write a short release note. Commit the generated Markdown file in
`.changeset/` with your change.
