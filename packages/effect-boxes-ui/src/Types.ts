import type * as Terminal from "effect/Terminal";
import type * as Box from "effect-boxes/Box";
import type * as Layout from "effect-boxes/Layout";

/** A committed view is a single Box or a flat stack of layers. */
export type Content<A = unknown> = Box.Box<A> | Layout.Stack<A>;

/** Immutable input to a paint, including the terminal dimensions at commit time. */
export interface Snapshot<A = unknown> {
  readonly revision: number;
  readonly size: Terminal.Size;
  readonly content: Content<A>;
}
