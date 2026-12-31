import type { Context, ESTree } from "@oxlint/plugins";

// The workspace ratchet handles rollout. No per-file count allowances.
export function reportViolations(
  context: Context,
  violations: readonly ESTree.Node[],
  messageId: string,
) {
  for (const node of violations) context.report({ node, messageId });
}
