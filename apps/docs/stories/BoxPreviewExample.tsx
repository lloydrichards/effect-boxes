import { BoxPreview } from "@effect-boxes/storybook";
import * as Ansi from "effect-boxes/Ansi";
import * as Box from "effect-boxes/Box";
import type { ReactElement } from "react";

interface BoxPreviewExampleProps {
  /** Total width in terminal columns. */
  readonly columns: number;
  /** Text to fit within the available columns. */
  readonly message: string;
  /** Adds a border and one column of padding on each side. */
  readonly bordered: boolean;
}

/** Fits a message into a fixed-width terminal box. */
export function BoxPreviewExample({
  columns,
  message,
  bordered,
}: BoxPreviewExampleProps): ReactElement {
  const content = Box.text(message).pipe(
    Box.annotate(Ansi.combine(Ansi.bold, Ansi.green)),
    Box.alignHoriz(Box.left, bordered ? columns - 4 : columns)
  );

  return (
    <BoxPreview
      box={
        bordered ? content.pipe(Box.pad(0, 1), Box.border("rounded")) : content
      }
    />
  );
}

/** Shows ANSI colors, adjacent block glyphs, and an underlined wide glyph. */
export function AnsiCellsExample(): ReactElement {
  const foreground = Box.text("Black foreground").pipe(
    Box.annotate(Ansi.black)
  );
  const background = Box.text("Black background").pipe(
    Box.annotate(Ansi.combine(Ansi.colorHex("#f4f7fa"), Ansi.bgBlack))
  );
  const blocks = Box.hcat(
    [Ansi.red, Ansi.green, Ansi.red, Ansi.green].map((color) =>
      Box.char("█").pipe(Box.annotate(color))
    ),
    Box.top
  );

  const underlined = Box.char("界").pipe(Box.annotate(Ansi.underlined));

  return (
    <BoxPreview
      box={Box.vcat([foreground, background, blocks, underlined], Box.left)}
    />
  );
}
