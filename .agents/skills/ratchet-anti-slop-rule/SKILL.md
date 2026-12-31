---
name: ratchet-anti-slop-rule
description: Measure existing Oxlint findings, fix one cause at a time and expand enforcement across Effect Boxes without granting new exceptions.
---

# Expand lint coverage

Read [the root lint config](../../../.oxlintrc.json), [coverage](../../../tools/oxlint/coverage.json), and [the workspace check](../../../tools/oxlint/check.mjs). Use [maintain-anti-slop](../maintain-anti-slop/SKILL.md) to change a rule.

## Measure

1. Name the rule, the failure it catches, and a legitimate case it must allow. Check which files and options the runner actually uses.
2. Run `bun run lint:audit --details`. Identify the cause of each finding in the selected area. Keep source, tests, compatibility fixtures, examples, docs, and tooling separate. Record file counts as well as findings.
3. Verify that the rule can fail. In a scratch copy, put a small violation in a representative file. Check the exact rule ID and location. Remove the probe before counting. A skipped file or a missing TypeScript project can produce a misleading zero.

## Fix and promote

- Start with a coherent group of findings. Preserve caller-visible types, error causes, cleanup, and rendering order. Use [test selection guidance](../package-test-design/SKILL.md) to preserve changed behavior with the smallest relevant example.
- For a false positive, supply paired fixtures and correct the matcher. Keep a subjective preference advisory until reviewers can state what it protects.
- Inspect [the baseline](../../../tools/oxlint/baseline.json) after `bun run lint:prune`. Keep only removals of fixed findings. Avoid new suppressions, broad ignore patterns, casts, or changes that move debt between files.
- In the coverage table, move a rule from advisory to the list of clean areas. Once all applicable areas are clean, remove the restriction for full enforcement. Verify that previously enforced areas remain covered.
- Run `bun run lint:rules`, `bun run lint`, and the affected package checks. Verify the CI comparison against the immediate PR parent. Report the before and after counts, the expanded coverage, and the remaining causes.
