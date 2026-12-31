/** @internal */
import { Effect, Result, String } from "effect";
import type * as Terminal from "effect/Terminal";
import * as Box from "effect-boxes/Box";
import type {
  FrameEncoder,
  FrameEncodingError,
} from "effect-boxes/FrameEncoder";
import { type LayoutValidationError, Place, Stack } from "effect-boxes/Layout";
import * as Renderer from "effect-boxes/Renderer";
import type { Content, Snapshot } from "../Types.js";

// Match Renderer.resolve's allocation limit, including padding outside a Stack.
const maxCells = 1_000_000;

type Viewport = {
  readonly width: number;
  readonly height: number;
  readonly content: Content;
};

const isDimension = (value: number): boolean =>
  Number.isSafeInteger(value) && value >= 0 && value <= maxCells;

const viewport = (
  content: Content,
  size: Terminal.Size
): Result.Result<
  Viewport,
  Renderer.FrameResolutionError | LayoutValidationError
> => {
  const width = Math.max(0, size.columns - 1);
  const height = size.rows;

  if (
    !Number.isSafeInteger(size.columns) ||
    size.columns < 0 ||
    width > maxCells ||
    !isDimension(height) ||
    width * height > maxCells
  ) {
    return Result.fail(
      new Renderer.FrameResolutionError({
        message: "Invalid terminal dimensions or frame storage limit exceeded",
      })
    );
  }

  // A stack owns its clipping boundary even if the terminal is larger.
  const clipped: Result.Result<Content, LayoutValidationError> = Box.isBox(
    content
  )
    ? Place.makeResult(content, { width, height })
    : Stack.makeResult(content.layers, {
        width: Math.min(width, content.width),
        height: Math.min(height, content.height),
      });

  return Result.map(clipped, (content) => ({ width, height, content }));
};

const positionRows = (
  { lines, resolved }: Renderer.FrameOutput,
  { width, height }: Viewport
): string => {
  const right = String.repeat(" ", width - resolved.cols);
  const blank = String.repeat(" ", width);

  return Array.from({ length: height }, (_, row) => {
    const line = lines[row];
    // Erase the reserved column too. A shrink can leave an old glyph there.
    return `\x1b[${row + 1};1H${line === undefined ? blank : line + right}\x1b[K`;
  }).join("");
};

/** @internal */
export const encode = ({
  content,
  size,
}: Snapshot): Effect.Effect<
  string,
  FrameEncodingError | LayoutValidationError | Renderer.FrameResolutionError,
  FrameEncoder
> =>
  Effect.gen(function* () {
    const view = yield* Effect.fromResult(viewport(content, size));
    const frame = yield* Renderer.frame(view.content, {
      preserveWhitespace: true,
    });

    return positionRows(frame, view);
  });
