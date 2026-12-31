# Oxlint plugin sources

Effect Boxes keeps one implementation per rule. All six plugins run on complete
files. The root lint command decides which findings block a change. The
[fixture suite](../test/run.mjs) runs the installed Oxlint binary against a
rejected example and a similar accepted example for every exported rule.

## Source history

- [Effect ATProto at 1bde90d](https://github.com/lloydrichards/effect-atproto/tree/1bde90d2d10b6413abe676fd5adb92740eef9f1c/tools/oxlint)
  supplies the [general](index.ts), [Effect](effect/index.ts), and third-party
  plugins and examples from `check-ratchet.mjs`. That fork derives from
  [Stack Effect at 8563589](https://github.com/lloydrichards/stack-effect/tree/8563589d0fab78dc49336c03bf0e231a8f6712f6/tools/oxlint).
- The underlying MIT plugins come from
  [dmmulroy/anti-slop at 63dbb09](https://github.com/dmmulroy/anti-slop/tree/63dbb09f73438e550a6991dc6d778f979ffbf183)
  and [K-Mistele/anti-slop at 82550e3](https://github.com/K-Mistele/anti-slop/tree/82550e3682368fc31b4490c3891f6c6c8e07436c/src).
  Keep the [MIT license](LICENSE) and the [Stylistic source and license](vendor/eslint-stylistic/UPSTREAM.md).
  The generator exception rule draws on
  [oxlint-plugin-effect at 3d2203a](https://github.com/mpsuesser/oxlint-plugin-effect/blob/3d2203ac73295da5a6242ec7c85c51856e87e861/src/rules/throw-in-effect-gen.ts).
- [Stack Effect at 38cbce9](https://github.com/lloydrichards/stack-effect/tree/38cbce948ec288f1d3b7c6491401f9979002b7cd/tools/oxlint)
  supplies examples and the `effect-method` and `tagged-values` helpers. Its
  rules check manual tag comparisons, network calls in transactions,
  `orDie` during service construction, static service forwarders, test imports,
  unbounded retries, and captured contexts. Keep its [MIT license](STACK-LICENSE).
- [Effect Virtual FS at 023b19f](https://github.com/lloydrichards/effect-virtual-fs/tree/023b19fa88b12609f0aee9533c38a60660631988/tools/oxlint)
  supplies the public Effect function and internal alias rules, their shared
  export resolver, and fixtures for both rules. Keep its [MIT license](VFS-LICENSE).

## Effect Boxes changes

The package import rule checks the nearest published manifest for runtime
imports. Test filenames and directories inside package source grant no
exemptions for development dependencies or test imports.
The project config lists exact renderer tags and execution sites
for the CLI and React terminal. The fixture suite covers each exception.

The port omits the XRPC bindings, XState and Martin Fowler plugins, Git diff
wrappers, and the advisory retry filter. Import resolution skips type-only
Effect bindings. Property selectors use the installed Oxlint AST union so
method properties work across plugin versions. The rule fixtures run with
one per-directory override per rule in a temporary directory.

The retry rule follows Effect 4.2.2's default of `Schedule.forever`, checks
infinite counts and durations (including timeouts), and leaves predicate-based
stops undecided.
The generator rule recognizes named `Effect.fn` generators with shared span
names. Enfect's promise rule uses the [Effect binding helper](effect/shared/effect-method.ts)
for member references and direct calls so aliases work and local names stay local.

[Service keys](service-keys.mjs) uses the TypeScript compiler API to inspect
module-level service and reference declarations across files. It checks
literal keys and duplicates, including namespace imports and immutable
aliases. It does not follow arbitrary factories or calls inside functions.

## Third-party plugins

| Local entry point                              | Package and source revision                                                                                                                              | License                                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [Landmines](vendor/landmines/index.ts)         | [@interfere/landmines 0.1.0 at 92084b1](https://github.com/interfere-inc/landmines/tree/92084b12872103b0f9245c0325ab571df00a574b/packages/landmines/src) | [MIT](vendor/landmines/LICENSE)                                                             |
| [AI Guard](vendor/ai-guard/index.ts)           | [eslint-plugin-ai-guard 1.4.8 at 02e3488](https://github.com/ai-guard-dev/eslint-plugin-ai-guard/tree/02e34888fe5385c1fd28480cdea4916a27a09bdd/src)      | [MIT](vendor/ai-guard/LICENSE)                                                              |
| [Effect Oxlint](vendor/effect-oxlint/index.ts) | [oxlint-plugin-effect 0.32.4 at c332613](https://github.com/cevr/effect-oxlint/tree/c3326134ce0151d845ea103aeac08c1461355939/src)                        | [MIT](vendor/effect-oxlint/LICENSE), [notices](vendor/effect-oxlint/THIRD_PARTY_NOTICES.md) |
| [Enfect](vendor/enfect/index.ts)               | [@enfect/oxlint 0.10.1 at 4e168a9](https://github.com/mpsuesser/enfect/tree/4e168a9f27a65b994cb9e5fb26178f73c200a85a/plugins/oxlint/src)                 | [MIT](vendor/enfect/LICENSE), [anti-slop notice](vendor/enfect/ANTI-SLOP-LICENSE)           |

The Effect and Enfect plugins share [AST helpers](vendor/effect-oxlint/runtime/index.ts).
Landmines omits the upstream per-file allowances. AI Guard uses Oxlint ESTree
and import resolution. The development environment check derives from
[AI Guard 1.4.7](https://github.com/ai-guard-dev/eslint-plugin-ai-guard).
The retry and large file rules adapt patterns from Effect Oxlint and Enfect.
The root workspace pins Oxlint and its plugin API. No additional plugin
package or external model runs during lint.
