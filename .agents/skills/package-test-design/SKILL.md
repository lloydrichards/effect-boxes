---
name: package-test-design
description: Design, consolidate or review Vitest suites, compiler contracts, package checks, and runnable examples for Effect Boxes.
---

# Test what the caller observes

Use temporary tests freely while developing. Reproduce a bug before fixing it. Before opening or updating a PR, review each new test with the next contributor in mind.

- Keep the smallest example that teaches a public behavior, protects an important contract, or reproduces a specific regression. Name the action and the observable outcome. Make the example readable without opening the implementation.
- Look for an existing owner first. Extend a checked tutorial, a Storybook interaction, a compiler check or a package test when it already exercises the same behavior. Keep another case only when it exposes a different failure.
- Remove exploratory probes, tests of test helpers, and assertions about private bookkeeping. Keep exact bytes or timing constraints when the protocol requires them.
- Run the retained suite without filters. For a regression, verify that the example fails on the broken behavior. If retiring existing coverage, identify its replacement or explain which guarantee is being dropped. Test counts are not a target.

## Choose where to demonstrate the behavior

| Contract | Where to check it |
| --- | --- |
| Box composition | Use regular Vitest in the owning package's `tests/`. Check dimensions, alignment, visible cells, and annotations independently. |
| Effect rendering | Supply the renderer layer explicitly. Use `Effect.runSync` for synchronous programs or return `Effect.runPromise` to Vitest. Check output, error tags, and meaningful fields. |
| Inference | Put `expectTypeOf` checks in a file the package compiler includes. Pair each explained `@ts-expect-error` with the legal case. Confirm the error refers to the intended expression. |
| Package exports | Build the package. Compile an external consumer against the exported subpath. Exercise both declarations and runtime resolution. |
| Interactive demo | Let a deterministic story or checked example demonstrate the main journey. Use a focused test for a consequential failure the journey cannot reach. Keep live data out of required tests. |

For cancellation, block the child on a controlled dependency, wait for its readiness signal, then interrupt it. Inspect the exit and verify cleanup from the caller's perspective. Use timeouts to bound a failing test. Synchronize on observable events instead of elapsed time.

For layout properties, use bounded inputs and an independent expectation. Include empty rows, zero dimensions, trailing spaces, mixed annotations, and Unicode boundaries as appropriate. An encoder and decoder can share an error, so keep a literal expected result for representative inputs.

Run a focused file through its package script, for example `bun run --cwd packages/effect-boxes test tests/box.test.ts`. Run `bun run type-check` for compiler contracts. Finish with `bun run test` for shared changes. The package scripts invoke Vitest. Bun's native test runner uses a different environment.
