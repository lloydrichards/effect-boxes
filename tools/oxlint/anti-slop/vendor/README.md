# Third-party Oxlint rules

These four ports run directly from TypeScript. The [plugin registry](../../../../.oxlintrc.json) and [coverage table](../../coverage.json) are the entry points for enforcement. Read [upstream revisions and local changes](../UPSTREAM.md#third-party-plugins) before updating a port. The separate `eslint-stylistic` directory supports the original anti-slop plugin.

## Examples for writing a rule

| Task                                       | Source to read                                                             | Pattern                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Match an imported method                      | [Enfect promise rule](enfect/rules/effect-promise-vs-trypromise.ts)        | Use the [Effect binding helper](../effect/shared/effect-method.ts) to check aliases and shadowing. |
| Resolve aliased imports and local bindings | [Eager acquisition](effect-oxlint/rules/no-eager-acquire.ts)               | Collect imported namespace names, then check visibility at each call.                         |
| Track context across nested visitors       | [Conditional assertions](enfect/rules/avoid-expect-in-if.ts)               | Track entry and exit with a per-file Ref.                                                     |
| Delay reporting until the file is complete | [Fixed sleeps](landmines/rules/no-fixed-sleep.ts)                          | Collect candidate sleeps and account for fake timers at program exit.                         |
| Follow test helpers                        | [Assertionless tests](ai-guard/rules/ai-patterns/no-assertionless-test.ts) | Resolve imports and examine helper calls before deciding whether the test asserts anything.   |

For a new workspace rule, keep the implementation outside the upstream ports. Use the smallest matching example, check aliases and shadowing when names matter, and include a valid counterexample. The [maintenance skill](../../../../.agents/skills/maintain-anti-slop/SKILL.md) covers registration and [the ratchet skill](../../../../.agents/skills/ratchet-anti-slop-rule/SKILL.md) covers rollout.

Run `bun run lint:rules` to type-check the plugins and run
[the fixtures](../../test/cases.json). Use `bun run lint:audit --details`
to inspect their findings on repository code.
