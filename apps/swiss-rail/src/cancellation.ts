import { Array, Cause, Terminal } from "effect";

// Never hide a concurrent display or restoration failure.
export const isCancellation = <E>(cause: Cause.Cause<E>): boolean =>
  cause.reasons.length === 1 &&
  Array.some(
    cause.reasons,
    (reason) => Cause.isFailReason(reason) && Terminal.isQuitError(reason.error)
  );
