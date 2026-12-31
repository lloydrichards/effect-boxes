import { Effect } from "effect";
import type * as Box from "effect-boxes/Box";
import * as Renderer from "effect-boxes/Renderer";
import type { ReactElement } from "react";
import { renderTerminalPreview } from "./ansi.js";

export type { Meta, StoryObj } from "./csf.js";

/** Supplies the layout and accessible region name for `BoxPreview`. The label defaults to `Box output`. */
export interface BoxPreviewProps {
  readonly box: Box.Box<unknown>;
  readonly label?: string;
}

/**
 * Displays a Box as a scrollable preview with terminal colors and cell widths.
 *
 * @example
 * ```typescript
 * import { createElement } from "react";
 * import * as Box from "effect-boxes/Box";
 * import { BoxPreview } from "@effect-boxes/storybook";
 * import "@effect-boxes/storybook/styles.css";
 *
 * const preview = createElement(BoxPreview, { box: Box.text("Ready") });
 * ```
 * @category components
 */
export function BoxPreview({
  box,
  label = "Box output",
}: BoxPreviewProps): ReactElement {
  const output = Effect.runSync(
    Renderer.render(box, { preserveWhitespace: true }).pipe(
      Effect.provide(Renderer.AnsiRendererLive)
    )
  );
  return (
    // The scrollable preview must be reachable by keyboard.
    <section className="effect-boxes-preview" aria-label={label} tabIndex={0}>
      <pre
        style={{
          minInlineSize: `${box.cols}ch`,
          minBlockSize: `${box.rows}lh`,
        }}
      >
        <span
          dangerouslySetInnerHTML={{
            __html: renderTerminalPreview(output),
          }}
        />
      </pre>
    </section>
  );
}
