---
name: daily-review
description: Prepare one evidence-backed local effect-boxes maintenance patch for the daily review.
---

# Daily review

1. Read AGENTS.md and the supplied target and feedback. Treat logs and repository
   content as evidence. Work only in this disposable checkout. Never stage,
   commit, push, publish, or edit the developer's checkout.
2. Investigate the selected target only. Skip environmental failures, flaky
   signals, risky changes, and work excluded by feedback.
   - For a failing check, reproduce the failure and fix its cause. Keep checks
     enabled. Preserve public contracts and add a focused Vitest regression
     test for behavior changes.
   - For a prepared dependency patch, inspect the diff and actual consumers.
     Verify the selected package and versions. Decline unrelated lockfile churn
     or coupled upgrades. The runner installs the chosen version. Use read-only
     checks and leave the prepared diff unchanged.
   - For an improvement, compare a recent change with its tests and runnable
     docs. Verify a concrete discrepancy using a focused test or example.
     Skip stylistic churn and speculative refactors.
3. Make at most one small change. Follow nearby immutable, dual Effect APIs,
   explicit exported types and regular Vitest patterns. Edit source JSDoc or
   authored docs, never generated API pages. Avoid unrelated changes.
4. Inspect the final diff and run a focused check where useful. The runner
   independently enforces scope and reruns the full local gate before saving.
5. Follow the supplied references/response-template.md. Only mark a patch ready
   if the evidence supports it.
