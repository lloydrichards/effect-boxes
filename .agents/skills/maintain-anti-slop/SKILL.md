---
name: maintain-anti-slop
description: Import, update or debug an Effect Boxes Oxlint plugin, rule, or fixture. Use when changing rule behavior, source attribution or plugin registration.
---

# Maintain the custom lint rules

For changes to enforcement alone, use [ratchet-anti-slop-rule](../ratchet-anti-slop-rule/SKILL.md).

1. Read the [source history](../../../tools/oxlint/anti-slop/UPSTREAM.md) and the plugin registrations in [the root config](../../../.oxlintrc.json). Compare the recorded source revision, local changes, and proposed upstream changes. Identify renamed rules and differences in option schemas.
2. Import just the rule and its required helpers. Keep one implementation per rule. Preserve local fixes, the source revision, and license notices. Record any new runtime dependency. Keep repository-specific checks separate from third-party sources.
3. Test the smallest violation and the closest allowed form. Add both to [the fixture list](../../../tools/oxlint/test/cases.json). For a rule that matches an imported API, include a renamed import, a shadowed binding, and a type-only import. For a control flow rule, include a nested callback. If a false positive prompted the change, retain the exact counterexample.
4. Run `bun run lint:rules`. The suite loads every plugin and runs the installed Oxlint binary. A fixture must produce the intended rule ID. An unrelated parse failure cannot satisfy the check. See the [fixture runner](../../../tools/oxlint/test/run.mjs) for cross-file service key checks.
5. Register the rule in the repository config and choose its initial coverage. Run `bun run lint:audit --details` on the same source before and after the change. Inspect a real example in each affected area. Check that the rule reaches source files where you intend to enforce it.
6. Run `bun run lint`. Report the behavior change, remaining false positives, and any new dependencies or license terms.

Use the [vendor examples](../../../tools/oxlint/anti-slop/vendor/README.md) to choose between an AST visitor, a binding check, and file-level analysis.
