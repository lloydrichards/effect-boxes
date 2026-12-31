import type { ViewInput } from "./Layout.ts";

// Stale results stay visible while the search controls own the keyboard.
export function searchState({
  error,
  busy,
  draft,
}: Pick<ViewInput, "error" | "busy" | "draft">):
  | "retry"
  | "busy"
  | "editing"
  | "ready" {
  if (error) return "retry";
  if (busy) return "busy";
  return draft === null ? "ready" : "editing";
}
