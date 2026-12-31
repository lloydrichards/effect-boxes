---
name: effect-development
description: Design or review pure Box operations, Effect services, renderer layers, and scoped terminal adapters in this repository.
---

# Develop against the local Effect contract

Start with [AGENTS.md](../../../AGENTS.md) and the nearest implementation, caller, and tests. Search `.reference/effect/` first. Verify the answer against the installed `effect` source and each package's peer range. If the local clone and installed package differ, use the API the package actually builds against.

## Keep Box operations pure

- Preserve dimensions, annotation data, and input values. Use existing constructors and combinators. Check terminal cell widths for combining characters and wide glyphs.
- Give public functions explicit return types. Use `self` for the main operand and `that` for the second box. Follow the existing `dual` overloads. Keep annotation type `A` on `self` and `B` on the other box. Test both call orders and a piped call.
- Use the existing absence and validation types. Validate external input at the edge. Avoid type assertions, disabled compiler checks, and public types that expose internal modules.
- Preserve `Pipeable`, `Equal`, and `Hash` behavior when a change affects the Box representation. Verify equality and hash consistency on independent values.

## Isolate effects

- Keep terminal, clock, file, and network access in adapters. Describe the services and errors in each operation's Effect type. Keep platform-specific runners at program entry points.
- Choose a unique literal key for each Context service. Expose its layer where callers compose dependencies. Inspect inferred declarations for accidental runtime or test dependencies.
- Keep expected failures typed. Preserve the original cause when translating errors. Check interruption and finalizer failures separately.
- Give each resource and child fiber an owner. Bound queues, retries, and concurrency. State which updates may coalesce. Test cancellation during acquisition and during a blocked operation.

Use [package-test-design](../package-test-design/SKILL.md) and [effect-boxes-jsdocs](../effect-boxes-jsdocs/SKILL.md) for verification and examples. Run `bun run type-check`, `bun run test`, and `bun run lint` before handing off a change that spans packages.
