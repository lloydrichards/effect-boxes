import type * as Box from "effect-boxes/Box";
import type { Stack } from "effect-boxes/Layout";
import { expectTypeOf, it } from "vitest";
import type { Snapshot } from "../src/index.js";

it("preserves a known annotation in an explicit snapshot", () => {
  type Route = { readonly route: string };
  type Frame = Snapshot<Route>;

  expectTypeOf<Frame["content"]>().toEqualTypeOf<Box.Box<Route> | Stack<Route>>();
  expectTypeOf<Frame>().toExtend<Snapshot>();
  expectTypeOf<Stack<number>>().not.toExtend<Frame["content"]>();
});
