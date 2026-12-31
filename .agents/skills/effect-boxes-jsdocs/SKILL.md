---
name: effect-boxes-jsdocs
description: Write or audit exported TypeScript JSDoc, generated API references, and executable documentation for Effect Boxes packages.
---

# Document the published contract

Read [the JSDoc standard](../../../.patterns/standard-jsdoc.md), the owning package's exports, and the public declaration. Compare a caller with the implementation and its tests. Keep checkout instructions for contributors. Address library users through the published entry points.

- Put the module overview before imports. Start each public function summary with an active verb. Explain defaults, edge cases, error types, and resource ownership where they affect callers.
- Include the required `@category` and a compiling `@example` for each public function. Preserve existing `@note Haskell:` entries. Document both forms of a dual operation together.
- Prefer an example that displays a result or checks one concrete outcome. Import through the npm package, include the required layers, and close scoped resources. Check annotation inference where it changes the result type.
- In guides, use the documented install snippet for the owning workspace. Keep package versions in the manifests or the site's shared install source. Verify any special peer requirements before advising an upgrade.
- Use `typescript check` on complete MDX programs. For an example that should match a static live preview, add `preview=<export> result=<identifier>`. Put interactive terminal programs in dedicated checks so documentation generation cannot wait for input.

Regenerate API pages from source with `bun run --cwd apps/docs scripts/generate-api-docs.ts`. Inspect the output for broken links, escaped text, overloads, and missing modules. Fix the declaration or the generator when a generated page is wrong.

Run `bun run docs:check` and `bun run type-check`. For an install or export change, exercise the packed package in an isolated consumer to catch workspace-only imports.
