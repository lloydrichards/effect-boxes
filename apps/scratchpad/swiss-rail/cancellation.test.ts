import { Cause, Terminal } from "effect";
import { expect, it } from "vitest";
import { isCancellation } from "./cancellation";

it("only suppresses cancellation when restoration succeeded", () => {
  const quit = Cause.fail(new Terminal.QuitError());
  expect(isCancellation(quit)).toBe(true);
  expect(isCancellation(Cause.combine(quit, Cause.fail("restore")))).toBe(
    false
  );
});
