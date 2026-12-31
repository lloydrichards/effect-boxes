---
name: package-test-design
description: Design, consolidate or review Vitest suites, compiler contracts, package checks, and runnable examples for Effect Boxes.
---

# Test what the caller observes

Identify the caller, the behavior it relies on, and the smallest action that can break it. For a bug, reproduce the failure before changing the implementation. Before removing a case, identify the check that still detects its regression.

| Contract | Where to check it |
| --- | --- |
| Box composition | Use regular Vitest in the owning package's `tests/`. Check dimensions, alignment, visible cells, and annotations independently. |
| Effect rendering | Supply the renderer layer explicitly. Use `Effect.runSync` for synchronous programs or return `Effect.runPromise` to Vitest. Check output, error tags, and meaningful fields. |
| Inference | Put `expectTypeOf` checks in a file the package compiler includes. Pair each explained `@ts-expect-error` with the legal case. Confirm the error refers to the intended expression. |
| Package exports | Build the package. Compile an external consumer against the exported subpath. Exercise both declarations and runtime resolution. |
| Interactive demo | Replay a deterministic user journey. Include a separate case for a cancellation or error that the journey cannot reach. Keep live data out of required tests. |

For cancellation, block the child on a controlled dependency, wait for its readiness signal, then interrupt it. Inspect the exit and verify cleanup from the caller's perspective. Use timeouts to bound a failing test. Synchronize on observable events instead of elapsed time.

For layout properties, use bounded inputs and an independent expectation. Include empty rows, zero dimensions, trailing spaces, mixed annotations, and Unicode boundaries as appropriate. An encoder and decoder can share an error, so keep a literal expected result for representative inputs.

Run a focused file through its package script, for example `bun run --cwd packages/effect-boxes test tests/box.test.ts`. Run `bun run type-check` for compiler contracts. Finish with `bun run test` for shared changes. The package scripts invoke Vitest. Bun's native test runner uses a different environment.
