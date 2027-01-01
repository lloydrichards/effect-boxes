# AGENTS.md

> **Note:** This file is the authoritative source for coding agent instructions.
> If in doubt, prefer AGENTS.md over README.md.

## 🚦 Quick Reference

- **Effect development baseline:** 4.2.3 across workspaces and platform packages.
- **Run Swiss Rail:** `bun run --cwd apps/swiss-rail dev` starts the CLI from workspace sources using `apps/swiss-rail/tsconfig.json`. No build is required.
- **Lint Swiss Rail:** `bun run --cwd apps/swiss-rail lint` runs Effect tsgo with type checking and the full Oxlint configuration. All configured rules are enforced for the app and its tests.
- **Test Swiss Rail:** `bun run test --filter=@repo/swiss-rail` runs the offline Vitest suite in `apps/swiss-rail/test/`.
- **Bundle Swiss Rail for Node:** `bun run --cwd apps/swiss-rail build` writes `apps/swiss-rail/dist/swiss-rail.mjs` with external npm imports.
- **Search current departures:** Press Enter in Swiss Rail or Storybook to fetch departures. Select From or To and press Enter to search for a station. Station lookup and departures require network access.
- **Check terminal restoration on Linux or macOS:** `bun apps/scratchpad/log-viewer-parity/pty.ts` after building core and UI.
- **Test the Effect UI host:** `bun run --cwd packages/effect-boxes-ui test`
- **Verify the packed UI with npm, Node and Bun:** `bun run --cwd packages/effect-boxes-ui verify:package`
- **Build the UI entry points:** `bun run --cwd packages/effect-boxes-ui build` after building core
- **Install dependencies:** `bun install`
- **Run all tests:** `bun run test`
- **Type check:** `bun run type-check`
- **Test custom rules:** `bun run lint:rules` checks the plugin types and fixtures.
- **Audit TypeScript:** `bun run lint:audit` reports Oxlint findings by rule.
- **Lint & format:** `bun run lint` / `bun run format`
- **Validate docs:** `bun run docs:check`
- **Validate docs pages and examples:** `bun run --cwd apps/docs docs:check`
- **Refresh npm commands from package manifests:** `bun run docs:sync-installs`
- **Check fresh npm projects after building packages and installing Chromium:** `bun run docs:verify-installs`
- **Run Storybook:** `bun run --cwd apps/docs storybook`
- **Run Storybook with local MCP:** `STORYBOOK_MCP=1 bun run --cwd apps/docs storybook`
- **Test Storybook stories:** `bun run --cwd apps/docs test-storybook`
- **Build Storybook:** `bun run --cwd apps/docs build-storybook`
- **Test the Storybook playback clock:** `bun run --cwd packages/effect-boxes-storybook test`
- **Build the Swiss Rail download:** `bun run --cwd apps/docs build:swiss-rail` (also runs before docs development and build). Keep npm imports external so the demo uses the reader’s installed packages.
- **Test mobile navigation after building the docs with Chromium installed:** `bun run --cwd apps/docs test:mobile`
- **Test the built terminal toolbar:** `bun run --cwd apps/docs test-storybook:playback`
- **Run scratchpad:** `bun run --cwd apps/scratchpad dev` or `bun dev` in `apps/scratchpad`. The `predev` hook builds workspace dependencies when running outside Turbo.
- **Test a single file:** `bun run --cwd packages/effect-boxes test tests/box.test.ts`
- **Search code:** `rg "pattern"`
- **Run one isolated local Codex review:** `bash scripts/daily-review/run.sh`
- **Install or refresh the optional 08:00 Zurich user timer:** `bash scripts/daily-review/install.sh`

Open `~/.local/state/effect-boxes-review/history.md` on home-lab for run
results and saved Codex sessions. See `scripts/daily-review/README.md` for
standalone measurements, feedback, optional Desktop alerts and review of
the single pending patch. Keep the alert thread ID in local state only.

---

This file provides comprehensive guidance for coding agents when working with
TypeScript and Effect.js in this Box layout library.

## Core Development Philosophy

### KISS (Keep It Simple, Stupid)

Simplicity should be a key goal in design. Choose straightforward solutions over
complex ones whenever possible. Simple solutions are easier to understand,
maintain, and debug.

### YAGNI (You Aren't Gonna Need It)

Avoid building functionality on speculation. Implement features only when they
are needed, not when you anticipate they might be useful in the future.

### Design Principles

- **Functional Composition**: Build complex behavior by composing simple, pure
  functions
- **Immutability**: All operations return new values, never mutating existing
  ones
- **Type Safety**: Leverage TypeScript's type system for compile-time
  correctness
- **Effect Integration**: Use Effect's utilities (`pipe`, `Equal`, `Hash`) for
  enhanced functionality
- **Single Responsibility**: Each function should have one clear purpose

## Lint and package skills

Use the local skills under `.agents/skills` for Effect development, test design,
benchmarks, JSDoc and Storybook. For rule maintenance, use `maintain-anti-slop`.
Use `ratchet-anti-slop-rule` when expanding coverage. See
[the lint guide](tools/oxlint/README.md) for the enforcement policy.
After a fix, run `bun run lint:prune` and commit only baseline removals.
Never add a new entry to the baseline.

## 🧱 Project Structure & Library Architecture

This is a **functional library** designed to be either published on NPM or
included in a monorepo. The architecture follows Effect.js patterns with pure
functional composition.

### Directory Structure

```txt
packages/effect-boxes-ui/ # Effect UI terminal host and headless testing
packages/effect-boxes/
├── src/           # Box, Annotation, Ansi, Cmd, Reactive, Renderer, Html, Layout
├── tests/         # Vitest suites
├── benchmarks/    # Vitest benchmarks
└── scripts/       # Documentation validation
apps/
├── docs/          # Documentation website
├── scratchpad/    # Runnable examples; 00-index.ts is the launcher
└── swiss-rail/    # Live Effect UI journey planner and headless tests
```

### Library Design Patterns

- **Pure Functions**: All Box operations are pure transformations
- **Functional Composition**: Use `pipe()` for chaining operations
- **Effect Integration**: Implement `Pipeable`, `Equal`, and `Hash` interfaces
- **Immutable Data**: Return new instances, never modify existing ones

## 🎯 Effect.js Patterns for Pure Functional Libraries

This library focuses on **pure functional composition** rather than effectful
operations. However, we leverage Effect's utilities for enhanced type safety and
composition.

### Core Effect Utilities Used

#### 1. Pipeable Interface

All Box types implement `Pipeable` for fluent composition:

```typescript
import { pipe } from "effect";
import * as Box from "effect-boxes/Box";

// Fluent composition with pipe
const layout = pipe(
  Box.text("Hello World"),
  Box.moveRight(5),
  Box.moveDown(2),
  Box.alignHoriz(Box.center1, 20)
);

// Alternative method chaining (when Pipeable is implemented)
const layout2 = Box.text("Hello World")
  .pipe(Box.moveRight(5))
  .pipe(Box.moveDown(2))
  .pipe(Box.alignHoriz(Box.center1, 20));
```

#### 2. Equal and Hash Interfaces

For structural equality and efficient comparisons:

```typescript
import { Equal, HashSet } from "effect";

// Boxes implement Equal for value-based comparison
const box1 = Box.text("hello");
const box2 = Box.text("hello");
console.log(Equal.equals(box1, box2)); // true

// Effect collections use Equal and Hash for structural equality.
const boxSet = HashSet.make(box1, box2);
console.log(HashSet.size(boxSet)); // 1
// Native Set and Map compare object references instead.
```

#### 3. Dual Functions

For flexible parameter ordering:

```typescript
import { dual } from "effect/Function"

// Supports both data-first and data-last usage
export const moveRight = dual<
  (n: number) => (self: Box) => Box,
  (self: Box, n: number) => Box
>(2, (self, n) => /* implementation */)

// Usage patterns:
Box.moveRight(box, 5)        // data-first
pipe(box, Box.moveRight(5))  // data-last
```

### Pure Function Composition Patterns

#### Function Organization

```typescript
// ✅ Prefer pure, composable functions
export const text = (content: string): Box => /* ... */
export const emptyBox = (rows: number, cols: number): Box => /* ... */
export const hcat = (boxes: Box[], alignment: Alignment): Box => /* ... */

// ✅ Use pipe for complex transformations
const createTable = (data: string[][]) =>
  pipe(
    data,
    Array.map(row => pipe(
      row,
      Array.map(Box.text),
      boxes => Box.hcat(boxes, Box.left)
    )),
    boxes => Box.vcat(boxes, Box.top)
  )
```

#### Error Handling in Pure Functions

```typescript
// ✅ Use Option for potentially missing values
import { Option } from "effect";

export const safeText = (content: string | null): Option.Option<Box> =>
  content === null ? Option.none() : Option.some(Box.text(content));

// ✅ Use Either for validation
import { Either } from "effect";

export const validateDimensions = (
  rows: number,
  cols: number
): Either.Either<Box, string> =>
  rows < 0 || cols < 0
    ? Either.left("Dimensions must be non-negative")
    : Either.right(Box.emptyBox(rows, cols));
```

## 🧪 Testing Strategy

Use temporary probes during development. Before review, keep the smallest
examples that teach public behavior, protect a contract or reproduce a specific
regression. Check for an existing example first. Follow
[package-test-design](.agents/skills/package-test-design/SKILL.md) when
deciding what belongs in the suite.

### Testing Framework Selection

#### Use Regular Vitest for Pure Functions

**MANDATORY**: Use regular `vitest` for pure TypeScript functions that don't
return Effect types:

```typescript
import { describe, expect, it } from "vitest";
import * as Box from "../src/Box";

describe("Box", () => {
  it("text trims trailing spaces per line", () => {
    const s = "abc   \nxy  ";
    expect(Box.render(Box.text(s))).toBe("abc\nxy\n");
  });

  it("implements Equal interface correctly", () => {
    const box1 = Box.text("hello");
    const box2 = Box.text("hello");
    const box3 = Box.text("world");

    expect(Equal.equals(box1, box2)).toBe(true);
    expect(Equal.equals(box1, box3)).toBe(false);
  });
});
```

#### Test Effect-based rendering with Vitest

The current renderer suites use regular `vitest` with `Effect.runSync` or
`Effect.runPromise`. Provide the renderer layer explicitly:

```typescript
import { describe, expect, it } from "vitest";
import { Effect } from "effect";
import * as Box from "../src/Box";
import * as Renderer from "../src/Renderer";

describe("Box rendering", () => {
  it("renders text with the plain renderer", () => {
    const output = Effect.runSync(
      Renderer.render(Box.text("Hello"), {}).pipe(
        Effect.provide(Renderer.PlainRendererLive)
      )
    );
    expect(output).toBe("Hello");
  });
});
```

If future tests need managed fibers, scopes, or a test clock, choose a compatible
Effect test runner and document its setup when adding it. `@effect/vitest` is
not currently a dependency.

Put Storybook examples under `apps/docs/stories/` in the section and guide
they belong to. Use one story file per guide with a `Section/Guide/Component`
title so its examples appear under one component in the sidebar.
Import the shared `apps/docs/.storybook/preview.ts` and use its CSF 4 factories.
Import checked code fences with `storybook=<key>:<binding>` metadata. The key identifies the fence within the page. The binding names the
value provided to the story. Match the import's `as` suffix to that value's
type. Use browser input events and single-step animation controls in `play`
tests to assert terminal frames. Return a Box, an Effect terminal program, or JSX directly from `render`.
Define configurable terminal programs with `Effect.fnUntraced(function* (args) { ... })`
and pass the function directly as `render`. Configure the program with `parameters.terminal`. Use `terminalFor` from
`@effect-boxes/storybook/test` for browser input and screen assertions. CI also runs the terminal toolbar test against
the static Storybook build. Set `WORKSPACE_PREBUILT=1` only after a full
workspace build to reuse the compiled packages for Storybook. CI runs the
advisory latest-version probe on dependency upgrade branches only.

### Testing Pure Functions

Focus on testing the mathematical properties and edge cases:

```typescript
describe("Box composition", () => {
  it("hcat preserves height", () => {
    const box1 = Box.text("A\nB");
    const box2 = Box.text("C\nD");
    const result = Box.hcat([box1, box2], Box.top);

    expect(result.rows).toBe(Math.max(box1.rows, box2.rows));
  });

  it("vcat preserves width", () => {
    const box1 = Box.text("ABC");
    const box2 = Box.text("DEF");
    const result = Box.vcat([box1, box2], Box.left);

    expect(result.cols).toBe(Math.max(box1.cols, box2.cols));
  });
});
```

### Property-Based Testing

Consider using property-based testing for mathematical invariants:

```typescript
import { fc } from "fast-check";

describe("Box properties", () => {
  it("composition is associative for hcat", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { minLength: 1, maxLength: 5 }),
        (texts) => {
          const boxes = texts.map(Box.text);
          if (boxes.length < 3) return true;

          const [a, b, c] = boxes;
          const left = Box.hcat([Box.hcat([a, b], Box.top), c], Box.top);
          const right = Box.hcat([a, Box.hcat([b, c], Box.top)], Box.top);

          return Equal.equals(left, right);
        }
      )
    );
  });
});
```

### Benchmarking

For performance-critical functions, consider adding benchmarks:

```typescript
import { bench } from "vitest";
import * as Box from "../src/Box";

bench(
  "hcat with 100 boxes",
  () => {
    const boxes = Array.from({ length: 100 }, (_, i) => Box.text(`Box ${i}`));
    Box.hcat(boxes, Box.top);
  },
  { time: 500 }
);
```

## 🛠️ Development Environment

### Development Commands

Run commands from the repository root unless stated otherwise. Tests use
Vitest through the package scripts; do not substitute Bun's native `bun test`.
This project uses **Bun** as the runtime and **Oxlint** for TypeScript lint.
Oxfmt formats the workspace and Stylelint checks CSS. The CI lint step sets
`WORKSPACE_PREBUILT=1` only after building the packages.

The package manager and CI use Bun 1.5.0. The library workspace resolves
`typescript` to the TypeScript 6 compatibility package for docgen's compiler API
and peer requirements; root and docs CLI tooling retain TypeScript 7. Custom
documentation scripts continue to import the explicit `typescript-6` alias.
The shared Effect plugin configuration allows specific unstable platform services
and runtime entry points used by Storybook, examples, tests and documentation
scripts. Swiss Rail uses the Node terminal and runtime entry points on Bun and
Node. Other unstable APIs still produce diagnostics. The UI host and its demos
use the experimental `effect/ui` modules with the workspace Effect pin.

```bash
# Install dependencies
bun install

# Run tests
bun run test        # Run all tests once
bun run --cwd packages/effect-boxes test --watch  # Watch mode for development
bun run --cwd packages/effect-boxes benchmark benchmarks/quick.bench.ts  # Run benchmarks

# Type checking
bun run type-check  # TypeScript compilation check

# Code quality
bun run lint        # Check for lint issues
bun run format      # Auto-format code
bun run docs:check  # Validate TSDoc/JSDoc syntax

# Development playground
bun run --cwd apps/scratchpad dev     # Run scratchpad examples
```

### Scratchpad Development Workflow

For efficient example development, use the `./apps/scratchpad/` directory:

```bash
# Create temporary development files
touch ./apps/scratchpad/test-example.ts

# Check scratchpad TypeScript compilation
bun run --cwd apps/scratchpad build

# Fix formatting using project rules
bun run format

# Test execution
bun run apps/scratchpad/test-example.ts
```

**Scratchpad Benefits:**

- ✅ Rapid prototyping of complex Box layouts
- ✅ Safe testing without affecting main codebase
- ✅ Live examples for documentation
- ✅ Type checking validation

**⚠️ Remember to Clean Up:**

```bash
# Clean up test files when done
rm apps/scratchpad/test-*.ts
rm apps/scratchpad/temp*.ts apps/scratchpad/example*.ts
```

## 📋 Style & Conventions

### Code Organization

- **Module Exports**: Use named exports for all public functions
- **Function Naming**: Use descriptive, verb-based names (`createBox`,
  `alignText`)
- **Type Definitions**: Co-locate types with their implementations
- **File Structure**: Group related functionality in single modules

### TypeScript Patterns

```typescript
// ✅ Use strict typing with branded types when needed
export type BoxId = string & { readonly _brand: "BoxId" };

// ✅ Prefer readonly for immutable data
export interface Box {
  readonly rows: number;
  readonly cols: number;
  readonly content: ReadonlyArray<string>;
}

// ✅ Use discriminated unions for variants
export type Alignment =
  "AlignFirst" | "AlignCenter1" | "AlignCenter2" | "AlignLast";
```

### Function Composition

```typescript
// ✅ Design for pipe compatibility
export const transformBox =
  (transform: (s: string) => string) =>
  (box: Box): Box => ({
    ...box,
    content: box.content.map(transform),
  });

// ✅ Use it with pipe
const result = pipe(
  Box.text("hello"),
  transformBox((s) => s.toUpperCase()),
  Box.alignHoriz(Box.center1, 20)
);
```

### API Consistency Standards

These rules ensure a predictable, learnable public API (see Issue #14):

1. **Primary parameter naming**: Always use `self` for the primary data
   parameter in all public functions. Never use `b`, `box`, or other names.

2. **Secondary parameter naming**: Use descriptive names for other parameters,
   not single-letter abbreviations. For binary box operations, use `that` for
   the second operand (not `l`, `t`, etc.).

3. **Return type annotations**: All public functions must have explicit return
   type annotations. Never rely on inference for exports.

4. **Generic naming conventions**:
   - `A` for the primary type parameter (the annotation type on `self`)
   - `B` for a secondary type parameter (e.g., the other box's annotation)
   - In data-first dual overloads, `self`'s type parameter should be `A`

5. **Parameter ordering in dual functions**:
   - Data-first: `(self: Box<A>, ...options)`
   - Data-last: `(...options) => (self: Box<A>) => Box<A>`

6. **Dual function template**:

```typescript
// ✅ Correct dual function pattern
export const functionName = dual<
  (param: Type) => <A>(self: Box<A>) => Box<A>,
  <A>(self: Box<A>, param: Type) => Box<A>
>(arity, (self, param) => /* implementation */)

// ✅ Binary box operation
export const append = dual<
  <B>(that: Box<B>) => <A>(self: Box<A>) => Box<A | B>,
  <A, B>(self: Box<A>, that: Box<B>) => Box<A | B>
>(2, (self, that) => /* implementation */)
```

## 🚨 Error Handling

### Pure Functions with Option/Either

Since this library focuses on pure functions, use Effect's Option and Either for
error handling:

```typescript
// ✅ Use Option for potentially missing values
export const safeGetChar = (
  box: Box,
  row: number,
  col: number
): Option.Option<string> =>
  row >= 0 && row < box.rows && col >= 0 && col < box.content[row]?.length
    ? Option.some(box.content[row][col])
    : Option.none();

// ✅ Use Either for validation
export const validateBox = (box: Box): Either.Either<Box, string> =>
  box.rows < 0 || box.cols < 0
    ? Either.left("Box dimensions cannot be negative")
    : Either.right(box);
```

### Input Validation

```typescript
// ✅ Validate inputs at public API boundaries
export const moveRight = dual<
  (n: number) => (self: Box) => Box,
  (self: Box, n: number) => Box
>(2, (self, n) => {
  if (n < 0) throw new Error("Move distance must be non-negative");
  return moveRightImpl(self, n);
});
```

## 🔄 Git Workflow

### Branch Strategy

- `main` - Production-ready code
- `feature/*` - New features
- `fix/*` - Bug fixes
- `docs/*` - Documentation updates
- `refactor/*` - Code refactoring
- `test/*` - Test additions or fixes

### Commit Message Format

Never include "coding agent" or "written by coding agent" in commit messages

```bash
<type>(<scope>): <subject>

<body>

<footer>
```

Types: feat, fix, docs, style, refactor, test, chore

Example:

```bash
feat(box): add horizontal alignment functions

- Implement alignHoriz with center1, center2 options
- Add comprehensive tests for alignment edge cases
- Update documentation with alignment examples

Closes #123
```

## 📝 Documentation Standards

> **Authority**: See `.patterns/standard-jsdoc.md` for complete guidelines. This
> section provides essential patterns for coding agents.

### Core Principles

- **All examples MUST compile** via `bun run type-check`
- **No `any` types, type assertions, or unsafe patterns**
- **Follow Effect.js ecosystem patterns** for consistency
- **Preserve existing Haskell references** using `@note Haskell:` format

### Documentation site validation

`bun run docs:check` checks public JSDoc examples and the documentation site.
Run it after installing dependencies. The site checker resolves the core
and UI packages from workspace source so it can run before a build.
The site check parses every TypeScript code fence, checks page titles against
the page registry, and compares selected runnable examples with live previews.
Use `typescript check` as the fence language and metadata for a complete
example that must pass strict type checking. For examples split across files,
add `file=<relative-path>` to each checked fence so imports resolve within
the page. Continuation snippets still need valid TypeScript syntax.

For a complete example beside a live preview, add metadata such as
`typescript check preview=outProgress result=output`. The check executes the
visible example and compares its `output` string with the page's exported
`outProgress` preview. Both metadata values must be identifiers. Keep interactive
runner calls out of preview examples; the complete Select prompt and Cmd programs
have dedicated checks for input, redraws, and terminal cleanup.
The ticket counter tutorial runs its checked `counter.ts` and `check.ts`
together. The Storybook test imports the same program from the tutorial.
The UI package check compiles downstream declarations and runs a headless
consumer against the packed host and core. The docs install check runs the
tutorial against the packed host before adding Storybook to the project.
Always install the candidate core alongside the hosts so an incompatible
peer range fails locally and in CI.

The UI and Storybook guides and package READMEs share shell fences marked
`install=ui`, `install=core`, `install=storybook` or `install=browser`.
Edit the manifests or `scripts/docs-installs.ts`, run `bun run docs:sync-installs`,
then commit the updated fences. Keep patch numbers out of the surrounding prose.
The release action runs `bun run version-packages` to refresh the lockfile and sync commands after
Changesets assigns versions. Use the sync command alone for docs edits.

`bun run docs:verify-installs` checks the packed hosts in temporary npm projects.
Use `--registry` after publication to try the published packages instead. The
separate `--latest` check probes newer dependencies and may fail on peer conflicts.

API pages come from JSDoc in `packages/effect-boxes`, `packages/effect-boxes-ui`
and `packages/effect-boxes-storybook`. Run
`bun run --cwd apps/docs scripts/generate-api-docs.ts` to regenerate all modules;
do not fix generated MDX by hand. Register new UI modules in `uiPages` in
`apps/docs/scripts/api-docs-generation.ts` and in `apps/docs/app/nav.config.ts`.
Storybook uses the TypeScript compiler to follow public re-exports and TSX
declarations. Register Storybook entry points in `storybookPages` in
`apps/docs/app/nav.config.ts`. Document public symbols at their declarations
and external bindings at their re-exports. The generator preserves all three
sets of pages when generation fails, a module is missing, or the MDX cannot parse.

### Required JSDoc Elements

All public functions must include:

- Clear description with action verbs and specific behavior
- `@category` tag (constructors, combinators, utilities, transformations)
- At least one `@example` with compiling code
- Existing `@note Haskell:` references (preserve mathematical context)

### Standard Template

````typescript
/**
 * Brief one-line description starting with action verb.
 *
 * **Example**
 *
 * ```typescript
 * import * as Box from "effect-boxes/Box"
 *
 * const result = Box.functionName(params)
 * console.log(Box.render(result))
 * // Expected output comment
 * ```
 *
 * @note Haskell: `functionName :: InputType -> OutputType`
 * @category constructors
 */
````

### Description Guidelines

- **Start with action verbs**: "Creates", "Combines", "Transforms"
- **Be specific about behavior**: Include edge cases and constraints
- **Use present tense**: "Calculates" not "Will calculate"
- **Preserve mathematical context**: Keep existing `@note Haskell:` patterns

### Categories for effect-boxes

- `@category constructors` - Box creation functions (text, emptyBox)
- `@category combinators` - Box combination functions (hcat, vcat)
- `@category transformations` - Box modification functions (align*, move*)
- `@category utilities` - Helper functions (rows, cols, render)

### Internal Functions

Use `/** @internal */` for implementation details not part of public API.

## ℹ️ Where to Find More Information

- For human contributors: see `README.md` for project overview and contribution
  guidelines.
- For coding agents: this `AGENTS.md` is your primary source for build, test,
  and style instructions.
- For API documentation and examples: see inline TSDoc comments in `packages/effect-boxes/src/`, and
  live usage in `apps/scratchpad/00-index.ts`.
- For troubleshooting or advanced usage, consult the official
  [Effect documentation](https://effect.website/) and
  [TypeScript Handbook](https://www.typescriptlang.org/docs/).

---

## 📝 How to Update AGENTS.md

**Keep this file current!** Update AGENTS.md whenever you add new scripts,
change test commands, or update code style rules. Treat it as living
documentation for all coding agents and future maintainers.

---

## ❓ FAQ for Coding Agents

- **What if instructions here conflict with README.md?**  
  AGENTS.md takes precedence for agent tasks.
- **How do I run a specific test?**  
  Use `bun run --cwd packages/effect-boxes test tests/<file>.test.ts`
- **Where do I add new test files?**  
  Place library tests in `packages/effect-boxes/tests/`, named `<module>.test.ts`.
- **How do I check formatting?**  
  Run `bun run lint` and `bun run format`
- **How do I validate JSDoc/TSDoc comments?**  
  Run `bun run docs:check`

---

## 📚 Useful Resources

### Essential Tools

- [Effect Documentation](https://effect.website/)
- [Bun Runtime](https://bun.sh/)
- [Oxfmt](https://oxc.rs/docs/guide/usage/formatter)
- [Stylelint](https://stylelint.io/)
- [Vitest Testing](https://vitest.dev/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)

## ⚠️ Important Notes

- **NEVER ASSUME OR GUESS** - When in doubt, ask for clarification
- **Always verify file paths and module names** before use
- **Keep AGENTS.md updated** when adding new patterns or dependencies
- **Verify your code** - Exercise each change and report what you checked
- **Focus on pure functions** - This library emphasizes functional composition
  over effectful operations

## 🔍 Search Command Requirements

**CRITICAL**: Always use `rg` (ripgrep) for search operations:

```bash
# ✅ Use rg for pattern searches
rg "pattern"

# ✅ Use rg for file filtering
rg --files -g "*.ts"
rg --files -g "*.test.ts"
```

## Local Source References

When answering questions about Effect, search these
cloned source repos first. When updating dependencies, pull the latest
commits in these repos to ensure the LLM references current code:

- `.reference/effect/`

If any of the folders are missing (they are git ignored), clone them into
`reference/`:

- `https://github.com/Effect-TS/effect-smol.git` -> `.reference/effect/`

---

_This document is a living guide. Update it as the project evolves and new
patterns emerge._

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
