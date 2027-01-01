# Keep new code clean

Run `bun run lint` from the repository root. It checks source files, tests, and
examples, including untracked TypeScript files. It rebuilds library declarations
and generates React Router types so a clean checkout works. The root command
runs outside Turbo because its result depends on Git history.

Swiss Rail enforces all configured rules for both source and tests, including
rules that only appear in the audit elsewhere. Run `bun run --cwd apps/swiss-rail lint`
to check this workspace with Effect tsgo and TypeScript after `bun install`.

| Command                        | Use it to                                                               |
| ------------------------------ | ----------------------------------------------------------------------- |
| `bun run lint:audit --details` | See the full Oxlint report, including advice and inherited findings.    |
| `bun run lint:rules`           | Check the custom plugins, expected diagnostics, boundaries, and policy. |
| `bun run lint:prune`           | Remove resolved findings after a fix. New findings block the write.     |

## Fix a failure

Read the file, location, rule, and message. Fix the code. If the same rule
fires on valid code, add a valid fixture and narrow the rule. Never add a new
baseline entry. On a rename, clear inherited findings in the moved file.
After a fix, commit the smaller baseline with the change.

The baseline records each inherited rule, path, and source span. Repeating
a line consumes another entry. Inserting unrelated lines leaves the match
intact. Changing a line requires fixing any finding on it. A deletion cannot
pay for a new violation elsewhere. The UI package has no inherited entries.

## Expand coverage

The [Oxlint configuration](../../.oxlintrc.json) defines the complete audit.
The [coverage file](coverage.json) lists only exceptions. A missing rule runs
everywhere. An array enforces a rule in the named areas. The value `audit`
keeps a check visible without blocking a PR. Remove the entry to enforce the
rule everywhere. Run the audit first and fix the affected code before expanding
coverage. Test policy changes against the immediate parent commit with
`LINT_BASE=<full SHA> bun run lint`.

Keep library source independent of terminal adapters and runtime packages.
Place environment access in the executable. A typed fixture may use
`@ts-expect-error` with a reason. Suppressions cannot replace normal validation.
The compiler owns the allowlist for experimental Effect APIs.

See [plugin sources](anti-slop/UPSTREAM.md) for licenses and local changes.
Plugin TypeScript has a dedicated strict compiler project and rule fixtures.
Stylelint checks CSS. Oxfmt handles code and Markdown formatting. The API
generator owns formatting for generated pages.

## Review the next rules

Prioritize Effect error handling and unsafe values at package boundaries.
Start with the global JSON and unknown error rules. Use
`bun run lint:audit --details` to find examples. Promote one clean area at a time, then remove
the exception when all areas are clean. For scoped rules, check the next
consumer first, for example Storybook for the async function rule. Keep
preferences about collection syntax advisory until they prevent a concrete bug.
Leave blank lines to formatting and review.

## How CI checks coverage

After the build, CI sets `WORKSPACE_PREBUILT=1` to reuse declarations.
Lint checks each source against its nearest TypeScript project. With
`LINT_BASE` set, it also scans temporary sibling files that deliberately
leave a promise unhandled. The docs probes also exercise the app path alias.
Missing probe diagnostics fail the run. Only real source diagnostics enter
the advisory totals and baseline. Run `bun run lint:audit --details` locally for
a per-rule breakdown.
