import type { ViewInput } from "./Layout.ts";
import type { Journey, Leg } from "./Model.ts";

export function choices({
  pin,
  journeys,
}: Pick<ViewInput, "pin" | "journeys">): readonly Journey[] {
  return pin ? [pin, ...journeys.filter((j) => j.id !== pin.id)] : journeys;
}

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

export function canPin(selected: Journey, pin: Journey | null): boolean {
  return selected.id !== pin?.id;
}

export function boardingLeg(selected: Journey | null): Leg | undefined {
  return selected?.legs.find((leg) => leg.kind === "ride");
}

export function coachRetry({
  selected,
  mode,
  busy,
  error,
  formation,
}: Pick<ViewInput, "selected" | "mode" | "busy" | "error" | "formation">):
  | Leg
  | undefined {
  if (busy) return undefined;
  if (error || (mode === "Live" && formation?.status !== "available"))
    return boardingLeg(selected);
  return undefined;
}
