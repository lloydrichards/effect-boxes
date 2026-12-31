---
name: ui-host-review
description: Review @effect-boxes/ui host changes to typed builders, reconciliation, keyboard focus, frame scheduling, terminal cleanup, and headless sessions.
---

# Review the terminal host

Read the [public API](../../../packages/effect-boxes-ui/src/index.ts), [testing entry point](../../../packages/effect-boxes-ui/src/testing.ts), and [package tests](../../../packages/effect-boxes-ui/tests). Compare the exact version of `effect/ui` installed here with its use by the host. Use the checks below as development probes. Apply [test selection guidance](../package-test-design/SKILL.md) before committing a probe. For example, a resize immediately followed by Enter teaches which control receives the key. A test that inspects sibling pointers during that resize can stay local.

## Verify the builder and renderer

- Compile a mixed layout with two annotation types. Check both legal decoration and an operation that would erase one child's type. Check chained children, service requirements, and the fallback for opaque inputs.
- Match the public builder declarations to runtime methods. Check whether the host supports each lifecycle hook callers can attach.
- Move keyed siblings, empty and refill a slot, and replace a focused child. Verify keyboard dispatch exactly once to the nearest current handler. Check an invalid projection before the next frame.
- Inspect mutable state at renderer callbacks. Keep synchronous operations there short. Check that a failed update cannot publish a partial layout or stale focus.

## Verify session ownership

- Block one display while producing multiple snapshots. Check that only the latest pending frame remains. Shrink the viewport and inspect wrapping, stale rows, and wide glyphs.
- Change focus between two keys. Try a resize that leaves props unchanged. A renderer may skip a flush when no write occurs. Avoid tests that depend on a guessed number of scheduler turns.
- Interrupt acquisition, close input, send Ctrl+C, and finish during a blocked display. Confirm the active write finishes before terminal restoration. Check cleanup when a write and a finalizer both fail.
- Exercise the testing API with a slow reader, a closed session, and an immediate stop. Verify what happens to unread frames and captured output. Check that teardown can complete without another consumer.

Run `bun run --cwd packages/effect-boxes-ui type-check` and `bun run --cwd packages/effect-boxes-ui test`. If the package has a `verify:package` script, build core and run the script to check the published entry points outside the workspace.
