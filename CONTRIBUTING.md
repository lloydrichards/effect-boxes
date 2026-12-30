# Contributing to Effect Boxes

Thank you for your interest in contributing to Effect Boxes! This guide covers
everything you need to get started with development.

## Development Setup

### Option A: Nix (recommended)

The project includes a `flake.nix` that provides Bun, Node.js, and all other
tools automatically. Nothing else to install.

```bash
git clone https://github.com/lloydrichards/effect-boxes.git
cd effect-boxes

# If you use direnv (recommended alongside nix):
direnv allow

# Otherwise, enter the dev shell manually:
nix develop

# Then install dependencies
bun install
```

### Option B: Manual setup

Install these yourself:

- [Bun](https://bun.sh/) runtime
- Node.js 24+

```bash
git clone https://github.com/lloydrichards/effect-boxes.git
cd effect-boxes
bun install
```

## Development Commands

Run these commands from the repository root. The root test script delegates to
Vitest through Turbo; `bun test` invokes a different test runner.

```bash
# Run tests
bun run test

# Run tests in watch mode
bun run --cwd packages/effect-boxes test --watch

# Type check
bun run type-check

# Lint code
bun run lint

# Format code
bun run format

# Validate documentation
bun run docs:check

# Run examples/scratchpad
bun run --cwd apps/scratchpad dev
```

## Project Structure

```txt
packages/effect-boxes/
├── src/           # Public modules and internal implementations
├── tests/         # Vitest suites
├── benchmarks/    # Vitest benchmarks
└── scripts/       # Documentation validation
apps/
├── docs/          # Documentation website
└── scratchpad/    # Runnable examples; 00-index.ts is the launcher
```

## Development Workflow

### Using the Scratchpad

The `apps/scratchpad/` directory is your playground for experimenting with the
library:

```bash
# Create a test file
touch apps/scratchpad/my-experiment.ts

# Run it
bun run apps/scratchpad/my-experiment.ts

# Clean up when done
rm apps/scratchpad/my-experiment.ts
```

### Running Specific Tests

```bash
# Run a single test file
bun run --cwd packages/effect-boxes test tests/box.test.ts

# Run tests matching a pattern
bun run --cwd packages/effect-boxes test -t "alignment"
```

## Testing Guidelines

- Use regular `vitest` for pure functions that don't return Effect types
- Use regular `vitest` with `Effect.runSync` or `Effect.runPromise` for the current renderer tests. Provide the renderer layer explicitly.
- If tests need managed fibers, scopes, or a test clock, choose a compatible Effect test runner and document that setup when introducing it.
- Focus on testing mathematical properties and edge cases
- See existing tests in `packages/effect-boxes/tests/` for patterns

## Code Style

Run `bun run lint` for type-aware Oxlint and CSS checks. Use `bun run format`
for Biome and Markdown formatting. See the [lint guide](tools/oxlint/README.md)
to fix existing findings and expand rule coverage.

Key conventions:

- Pure functions with immutable data
- Use `pipe()` for function composition
- Implement Effect interfaces (`Pipeable`, `Equal`, `Hash`) where appropriate
- All public functions need JSDoc with `@example` blocks

## Generating the Demo GIF

The demo GIF in the README is generated using
[VHS](https://github.com/charmbracelet/vhs):

```bash
# Install VHS (macOS)
brew install vhs

# Generate the demo GIF
vhs media/demo.tape
```

## Releasing a New Version

This project uses [changesets](https://github.com/changesets/changesets) for
versioning and publishing.

Versioning only rewrites internal dependency ranges declared with `workspace:`.
Published peer ranges remain compatibility contracts. Change them only after
checking the supported versions. If a release no longer fits an existing peer
range, make that compatibility change explicitly.

### Adding a Changeset

When making a noteworthy change, add a changeset:

```bash
bunx changeset
```

Follow the prompts to:

1. Select a semver bump type (patch/minor/major)
2. Describe the change

This creates a markdown file in `.changeset/`.

### Release Process

1. **Commit the changeset** along with your code changes
2. **Push to `main`**: CI detects pending changesets and opens a "Version
   Packages" PR
3. **Merge the release PR**: This bumps `package.json`, updates `CHANGELOG.md`,
   and removes consumed changeset files
4. **Publish**: The Release workflow publishes new versions to npm using
   trusted publishing.
5. **Verify**: Check
   [GitHub Actions](https://github.com/lloydrichards/effect-boxes/actions)
   and the package page for [effect-boxes](https://www.npmjs.com/package/effect-boxes)
   or [@effect-boxes/storybook](https://www.npmjs.com/package/@effect-boxes/storybook).

### First release of @effect-boxes/ui

Keep the release preparation PR in draft until a maintainer confirms access
to the npm scope and an authorized way to publish the first version. Review
the tarball with `bun run --cwd packages/effect-boxes-ui verify:package` after
building core. Check that the version PR selects `@effect-boxes/ui` at 0.1.0
and leaves the Storybook version alone. Remove the prerelease notice from
the UI package README in the version PR so it stays out of the tarball.

The release workflow runs on every push to main. Coordinate the first
publication before merging the version PR. If the new package needs a manual
bootstrap, publish the reviewed, versioned artifact once using the maintainer
account. Register the GitHub Actions publisher on the UI package separately
using the repository and workflow below. Storybook's registration covers
only Storybook.

After publication, run `bun run docs:verify-installs --registry` to check
both UI entry points against npm. The default check uses local tarballs.
Once the registry check passes, remove the prerelease notices from the
ticket counter tutorial and the Effect UI guide.

### Set up npm trusted publishing

In the [Storybook package settings](https://www.npmjs.com/package/@effect-boxes/storybook),
add a GitHub Actions trusted publisher. Enter `lloydrichards` as the owner,
`effect-boxes` as the repository, and `publish.yml` as the workflow filename.
Leave the environment blank and enable direct publishing with `npm publish`.

To register from a terminal, sign in as a package maintainer. Use Node.js 24
and run the command with the pinned npm CLI so the direct publishing flag is
available.

```bash
npx --yes --package=npm@11.20.0 -- npm trust github @effect-boxes/storybook \
  --repo lloydrichards/effect-boxes --file publish.yml \
  --allow-publish --browser=false --registry=https://registry.npmjs.org
```

Open the URL npm prints and approve the registration with 2FA. Register the
publisher when a release is ready. The first successful publish must happen
within two days of registration. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
for the package settings and requirements.

## Getting Help

- Review inline TSDoc comments in `src/` for API documentation
- Check the [API Reference](https://effect-boxes.lloydrichards.dev/api/box) for module guides
- Review [AGENTS.md](./AGENTS.md) for detailed coding patterns (useful for AI
  assistants)
- Open an issue for bugs or feature requests
