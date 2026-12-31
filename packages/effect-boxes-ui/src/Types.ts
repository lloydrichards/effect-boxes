/**
 * [Install `@effect-boxes/ui`](/guides/using-effect-ui#install-the-terminal-host)
 *
 * `import type { Content, Snapshot } from "@effect-boxes/ui"`
 *
 * The [terminal host](/api/boxeshost) commits a layout before it encodes the terminal output.
 * The annotation parameter `A` defaults to `unknown`. A typed value can carry a union
 * such as `Route | Platform`. The renderer still checks the data when it paints the frame.
 */

import type * as Terminal from "effect/Terminal";
import type * as Box from "effect-boxes/Box";
import type * as Layout from "effect-boxes/Layout";

/**
 * Represents one Box or a flat stack of layers with annotation type `A`.
 * @category models
 */
export type Content<A = unknown> = Box.Box<A> | Layout.Stack<A>;

/**
 * Records a committed layout and the terminal dimensions at commit time.
 * The host increments `revision` for each commit. The writer can skip revisions
 * when a newer frame replaces a pending one.
 * @category models
 */
export interface Snapshot<A = unknown> {
  readonly revision: number;
  readonly size: Terminal.Size;
  readonly content: Content<A>;
}
